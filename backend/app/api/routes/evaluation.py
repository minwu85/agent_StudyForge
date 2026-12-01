from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.schemas.evaluation import EvaluationRunPublic, EvaluationRunRequest
from app.services import evaluation_service

router = APIRouter(prefix="/api/evaluation", tags=["evaluation"])


@router.post("/run", response_model=EvaluationRunPublic)
def run_evaluation(request: EvaluationRunRequest, db: Session = Depends(get_db)):
    return evaluation_service.run_evaluation(db, request)


@router.get("/runs", response_model=list[EvaluationRunPublic])
def list_runs(limit: int = Query(default=10, ge=1, le=50), db: Session = Depends(get_db)):
    return evaluation_service.list_runs(db, limit)
