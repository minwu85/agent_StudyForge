from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.schemas.coding import (
    CodeSubmissionPublic,
    CodeSubmitRequest,
    CodingQuestionPublic,
    CodingQuestionSummary,
    CodingStatus,
    SubmissionHistoryItem,
)
from app.services import coding_service

router = APIRouter(prefix="/api/coding", tags=["coding"])


@router.get("/status", response_model=CodingStatus)
def status():
    return CodingStatus(enabled=coding_service.is_enabled())


@router.get("/questions", response_model=list[CodingQuestionSummary])
def list_questions(db: Session = Depends(get_db)):
    return coding_service.list_questions(db)


@router.get("/questions/{question_id}", response_model=CodingQuestionPublic)
def get_question(question_id: int, db: Session = Depends(get_db)):
    return coding_service.to_public(coding_service.get_question(db, question_id))


@router.post("/questions/{question_id}/submit", response_model=CodeSubmissionPublic)
def submit(question_id: int, request: CodeSubmitRequest, db: Session = Depends(get_db)):
    return coding_service.submit(db, question_id, request.code)


@router.get("/questions/{question_id}/submissions", response_model=list[SubmissionHistoryItem])
def list_submissions(question_id: int, limit: int = Query(default=10, ge=1, le=50), db: Session = Depends(get_db)):
    return coding_service.list_submissions(db, question_id, limit)
