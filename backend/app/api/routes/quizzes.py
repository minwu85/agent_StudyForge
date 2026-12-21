from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.quiz import QuestionGenerationRequest, QuestionGenerationResponse, QuizCreateRequest, QuizPublic, QuizSubmitRequest
from app.services import quiz_service

router = APIRouter(prefix="/api/quizzes", tags=["quizzes"])


@router.post("", response_model=QuizPublic)
def create_quiz(request: QuizCreateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.create_quiz(db, user.id, request)


@router.post("/generate-questions", response_model=QuestionGenerationResponse)
def generate_questions(request: QuestionGenerationRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.generate_questions(db, user.id, request)


@router.get("/{quiz_id}", response_model=QuizPublic)
def get_quiz(quiz_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.get_quiz(db, user.id, quiz_id)


@router.post("/{quiz_id}/submit", response_model=QuizPublic)
def submit_quiz(quiz_id: int, request: QuizSubmitRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.submit_quiz(db, user.id, quiz_id, request)
