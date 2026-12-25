from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.document import DocumentStatus


class DocumentPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    course_id: int
    week_id: int | None
    filename: str
    file_type: str
    status: DocumentStatus
    page_count: int | None
    pages_needing_ocr: int
    chunk_count: int
    error_message: str | None
    created_at: datetime


class ChunkSearchResult(BaseModel):
    document_id: int
    document_filename: str
    page_number: int | None
    content: str
    similarity: float


class ChunkSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    course_id: int | None = None
    top_k: int = Field(default=5, ge=1, le=20)
