from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.api.limits import per_account
from app.models.user import User
from app.schemas.quiz import (
    BulkQuizRequest,
    BulkQuizResult,
    QuestionGenerationRequest,
    QuestionGenerationResponse,
    QuizCreateRequest,
    QuizPublic,
    QuizSubmitRequest,
    QuizUpdateRequest,
)
from app.services import quiz_service
from app.security.rate_limit import GENERATE

router = APIRouter(prefix="/api/quizzes", tags=["quizzes"])


@router.post("", response_model=QuizPublic)
def create_quiz(request: QuizCreateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.create_quiz(db, user.id, request)


@router.post("/generate-questions", response_model=QuestionGenerationResponse, dependencies=[Depends(per_account(GENERATE))])
def generate_questions(request: QuestionGenerationRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.generate_questions(db, user.id, request)


@router.get("/{quiz_id}", response_model=QuizPublic)
def get_quiz(quiz_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.get_quiz(db, user.id, quiz_id)


@router.post("/{quiz_id}/submit", response_model=QuizPublic)
def submit_quiz(quiz_id: int, request: QuizSubmitRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.submit_quiz(db, user.id, quiz_id, request)


@router.patch("/{quiz_id}", response_model=QuizPublic)
def update_quiz(quiz_id: int, request: QuizUpdateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.update_quiz(db, user.id, quiz_id, request)


@router.delete("/{quiz_id}", status_code=204)
def delete_quiz(quiz_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    quiz_service.delete_quiz(db, user.id, quiz_id)


@router.post("/{quiz_id}/retake", response_model=QuizPublic)
def retake_quiz(quiz_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.retake_quiz(db, user.id, quiz_id)


@router.post("/bulk", response_model=BulkQuizResult)
def bulk_quizzes(request: BulkQuizRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return quiz_service.bulk(db, user.id, request)
