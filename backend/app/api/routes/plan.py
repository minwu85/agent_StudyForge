from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.plan import PlanResponse
from app.services import study_plan_service

router = APIRouter(prefix="/api/plan", tags=["plan"])


@router.get("", response_model=PlanResponse)
def get_plan(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return study_plan_service.get_plan(db, user.id)
