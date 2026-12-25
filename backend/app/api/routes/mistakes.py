from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.mistakes import OpenMistakesResponse, PracticeMistakesRequest
from app.schemas.quiz import QuizPublic
from app.services import mistake_service

router = APIRouter(prefix="/api/mistakes", tags=["mistakes"])


@router.get("", response_model=OpenMistakesResponse)
def list_mistakes(topic: str | None = Query(None, max_length=120), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return mistake_service.list_open_mistakes(db, user.id, topic)


@router.post("/practice", response_model=QuizPublic)
def practice_mistakes(request: PracticeMistakesRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return mistake_service.create_practice_quiz(db, user.id, request)
