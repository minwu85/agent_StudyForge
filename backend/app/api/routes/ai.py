from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.ai import AiSettingsUpdate, AiStatus
from app.services import ai_service

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.get("", response_model=AiStatus)
def get_ai_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return ai_service.status(db, user)


@router.put("", response_model=AiStatus)
def set_ai_enabled(request: AiSettingsUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return ai_service.set_enabled(db, user, request.enabled)
