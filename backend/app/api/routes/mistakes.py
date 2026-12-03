from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.schemas.mistakes import OpenMistakesResponse, PracticeMistakesRequest
from app.schemas.quiz import QuizPublic
from app.services import mistake_service

router = APIRouter(prefix="/api/mistakes", tags=["mistakes"])


@router.get("", response_model=OpenMistakesResponse)
def list_mistakes(topic: str | None = None, db: Session = Depends(get_db)):
    return mistake_service.list_open_mistakes(db, topic)


@router.post("/practice", response_model=QuizPublic)
def practice_mistakes(request: PracticeMistakesRequest, db: Session = Depends(get_db)):
    return mistake_service.create_practice_quiz(db, request)
