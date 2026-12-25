from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.api.limits import per_account
from app.models.user import User
from app.schemas.study import StudyChatRequest, StudyChatResponse
from app.services import study_service
from app.security.rate_limit import ASK

router = APIRouter(prefix="/api/study", tags=["study"])


@router.post("/chat", response_model=StudyChatResponse, dependencies=[Depends(per_account(ASK))])
def chat(request: StudyChatRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return study_service.ask(db, user.id, request)
