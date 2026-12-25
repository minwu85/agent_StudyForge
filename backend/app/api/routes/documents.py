from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.api.limits import per_account
from app.models.user import User
from app.schemas.document import ChunkSearchRequest, ChunkSearchResult, DocumentPublic
from app.security.rate_limit import ASK, UPLOAD
from app.services import document_service

router = APIRouter(prefix="/api/documents", tags=["documents"])


# A plain function, so it runs on a worker thread: reading and embedding a PDF must not stall other requests.
@router.post("/upload", response_model=DocumentPublic, dependencies=[Depends(per_account(UPLOAD))])
def upload_document(
    course_id: int = Form(...),
    week_id: int | None = Form(None),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return document_service.upload_document(db, user.id, course_id, week_id, file)


@router.get("", response_model=list[DocumentPublic])
def list_documents(course_id: int | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return document_service.list_documents(db, user.id, course_id=course_id)


@router.get("/{document_id}", response_model=DocumentPublic)
def get_document(document_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return document_service.get_document(db, user.id, document_id)


@router.delete("/{document_id}", status_code=204)
def delete_document(document_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document_service.delete_document(db, user.id, document_id)


@router.post("/search", response_model=list[ChunkSearchResult], dependencies=[Depends(per_account(ASK))])
def search_documents(request: ChunkSearchRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return document_service.search_chunks(db, user.id, request)
