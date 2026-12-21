from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.result import ResultSummary, ReviewResponse
from app.services import result_service

router = APIRouter(prefix="/api/results", tags=["results"])


@router.get("/{quiz_id}", response_model=ResultSummary)
def get_result(quiz_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return result_service.get_result_summary(db, user.id, quiz_id)


@router.get("/{quiz_id}/review", response_model=ReviewResponse)
def get_review(quiz_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return result_service.get_review(db, user.id, quiz_id)
