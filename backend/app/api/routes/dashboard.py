from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.models.quiz import QuizStatus
from app.schemas.dashboard import DashboardResponse, QuizHistoryResponse
from app.services import dashboard_service

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard(db: Session = Depends(get_db)):
    return dashboard_service.get_dashboard(db)


@router.get("/history", response_model=QuizHistoryResponse)
def get_history(
    status: QuizStatus | None = None,
    topic: str | None = None,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    return dashboard_service.list_history(db, status, topic, limit, offset)
