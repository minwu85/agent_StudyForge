from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.models.user import User
from app.schemas.preferences import DailyGoal, DailyGoalUpdate, DashboardPreferences, DashboardPreferencesUpdate
from app.services import preference_service

router = APIRouter(prefix="/api/preferences", tags=["preferences"])


@router.get("/dashboard", response_model=DashboardPreferences)
def get_dashboard_preferences(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return preference_service.get_dashboard(db, user.id)


@router.put("/dashboard", response_model=DashboardPreferences)
def save_dashboard_preferences(
    request: DashboardPreferencesUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    return preference_service.save_dashboard(db, user.id, request)


@router.get("/goal", response_model=DailyGoal)
def get_daily_goal(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return preference_service.get_goal(db, user.id)


@router.put("/goal", response_model=DailyGoal)
def save_daily_goal(request: DailyGoalUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return preference_service.save_goal(db, user.id, request.daily_goal)
