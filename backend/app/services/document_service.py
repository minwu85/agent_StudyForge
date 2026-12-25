import logging
import os
import uuid

from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.config import settings
from app.models.course import Week
from app.models.document import Document, DocumentStatus
from app.rag.extractor import PdfProblem
from app.rag.pipeline import process_document
from app.rag.retriever import retrieve
from app.repositories import course_repository, document_repository
from app.schemas.document import ChunkSearchRequest, ChunkSearchResult

ALLOWED_EXTENSIONS = {".pdf"}
MAX_FILENAME = 255  # what the database column holds
NOT_PROCESSED = "The document could not be processed. Check that it opens as a normal PDF, then upload it again."

logger = logging.getLogger(__name__)


def clean_filename(name: str) -> str:
    """The name shown in the app: no folders, no control characters, short enough to store. Never used as a path."""
    name = name.replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(c for c in name if c.isprintable()).strip()
    if len(name) > MAX_FILENAME:
        stem, extension = os.path.splitext(name)
        name = stem[: MAX_FILENAME - len(extension)] + extension
    return name


def _read_pdf(file: UploadFile) -> bytes:
    limit = settings.max_upload_bytes
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status_code=413, detail=f"The file is larger than {limit // (1024 * 1024)} MB.")
    if b"%PDF-" not in data[:1024]:  # where a PDF must say what it is; the name alone proves nothing
        raise HTTPException(status_code=400, detail="That file is not a PDF.")
    return data


def upload_document(db: Session, user_id: int, course_id: int, week_id: int | None, file: UploadFile) -> Document:
    filename = clean_filename(file.filename or "")
    extension = os.path.splitext(filename)[1].lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Only PDF files can be uploaded.")
    if course_repository.get_by_id(db, course_id) is None:
        raise HTTPException(status_code=404, detail="Course not found")
    if week_id is not None:
        week = db.get(Week, week_id)
        if week is None or week.course_id != course_id:
            raise HTTPException(status_code=404, detail="Week not found in this course")
    most = settings.max_documents_per_user
    if document_repository.count(db, user_id) >= most:
        raise HTTPException(
            status_code=409, detail=f"You have {most} documents, the most an account can hold. Delete one first."
        )
    data = _read_pdf(file)

    os.makedirs(settings.storage_dir, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{extension}"
    storage_path = os.path.join(settings.storage_dir, stored_name)
    with open(storage_path, "wb") as out:
        out.write(data)

    document = Document(
        user_id=user_id,
        course_id=course_id,
        week_id=week_id,
        filename=filename,
        file_type=extension.lstrip("."),
        storage_path=storage_path,
        status=DocumentStatus.PENDING,
    )
    db.add(document)
    db.flush()  # assigns document.id

    try:
        process_document(db, document)
        db.commit()
    except Exception as problem:
        db.rollback()
        document.status = DocumentStatus.FAILED
        if isinstance(problem, PdfProblem):
            document.error_message = str(problem)
        else:  # the details can name server paths and libraries: they go to the log, not to the browser
            logger.exception("Could not process the stored file %s", stored_name)
            document.error_message = NOT_PROCESSED
        db.add(document)
        db.commit()

    db.refresh(document)
    return document


def list_documents(db: Session, user_id: int, course_id: int | None = None) -> list[Document]:
    return document_repository.list_documents(db, user_id, course_id=course_id)


def get_document(db: Session, user_id: int, document_id: int) -> Document:
    document = document_repository.get_by_id(db, document_id, user_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    return document


def delete_document(db: Session, user_id: int, document_id: int) -> None:
    document = get_document(db, user_id, document_id)
    storage_path = document.storage_path
    document_repository.delete(db, document)
    if os.path.exists(storage_path):
        os.remove(storage_path)


def search_chunks(db: Session, user_id: int, request: ChunkSearchRequest) -> list[ChunkSearchResult]:
    chunks = retrieve(db, request.query, user_id=user_id, course_id=request.course_id, top_k=request.top_k)
    return [
        ChunkSearchResult(
            document_id=c.document_id,
            document_filename=c.document_filename,
            page_number=c.page_number,
            content=c.content,
            similarity=c.similarity,
        )
        for c in chunks
    ]
