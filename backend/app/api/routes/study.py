from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.study import StudyChatRequest, StudyChatResponse
from app.services import study_service

router = APIRouter(prefix="/api/study", tags=["study"])


@router.post("/chat", response_model=StudyChatResponse)
def chat(request: StudyChatRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return study_service.ask(db, user.id, request)
