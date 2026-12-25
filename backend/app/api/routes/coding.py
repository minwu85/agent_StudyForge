from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.api.limits import per_account
from app.models.user import User
from app.schemas.coding import (
    CodeSubmissionPublic,
    CodeSubmitRequest,
    CodingQuestionPublic,
    CodingQuestionSummary,
    CodingStatus,
    SubmissionHistoryItem,
)
from app.security.rate_limit import RUN_CODE
from app.services import coding_service

router = APIRouter(prefix="/api/coding", tags=["coding"])


@router.get("/status", response_model=CodingStatus)
def status(user: User = Depends(get_current_user)):
    return CodingStatus(enabled=coding_service.is_enabled(), allowed=coding_service.may_run(user))


@router.get("/questions", response_model=list[CodingQuestionSummary])
def list_questions(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return coding_service.list_questions(db)


@router.get("/questions/{question_id}", response_model=CodingQuestionPublic)
def get_question(question_id: int, _: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return coding_service.to_public(coding_service.get_question(db, question_id))


@router.post(
    "/questions/{question_id}/submit", response_model=CodeSubmissionPublic, dependencies=[Depends(per_account(RUN_CODE))]
)
def submit(question_id: int, request: CodeSubmitRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return coding_service.submit(db, user, question_id, request.code)


@router.get("/questions/{question_id}/submissions", response_model=list[SubmissionHistoryItem])
def list_submissions(question_id: int, limit: int = Query(default=10, ge=1, le=50), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return coding_service.list_submissions(db, user.id, question_id, limit)
