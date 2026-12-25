from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.api.limits import per_account
from app.models.user import User
from app.schemas.tutor import (
    TutorAnswerRequest,
    TutorAnswerResponse,
    TutorHintResponse,
    TutorSessionCreateRequest,
    TutorSessionPublic,
)
from app.services import tutor_service
from app.security.rate_limit import ASK

router = APIRouter(prefix="/api/tutor", tags=["tutor"])


@router.post("/sessions", response_model=TutorSessionPublic, dependencies=[Depends(per_account(ASK))])
def create_session(request: TutorSessionCreateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return tutor_service.create_session(db, user.id, request)


@router.get("/sessions/{session_id}", response_model=TutorSessionPublic)
def get_session(session_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return tutor_service.get_session(db, user.id, session_id)


@router.post("/sessions/{session_id}/answer", response_model=TutorAnswerResponse, dependencies=[Depends(per_account(ASK))])
def submit_answer(session_id: int, request: TutorAnswerRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return tutor_service.submit_answer(db, user.id, session_id, request)


@router.post("/sessions/{session_id}/hint", response_model=TutorHintResponse, dependencies=[Depends(per_account(ASK))])
def get_hint(session_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return TutorHintResponse(hint=tutor_service.get_hint(db, user.id, session_id))
