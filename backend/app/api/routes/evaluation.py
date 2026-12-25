from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db, require_admin
from app.api.limits import per_account
from app.models.user import User
from app.schemas.evaluation import EvaluationRunPublic, EvaluationRunRequest
from app.security.rate_limit import GENERATE
from app.services import evaluation_service

router = APIRouter(prefix="/api/evaluation", tags=["evaluation"])


@router.post("/run", response_model=EvaluationRunPublic, dependencies=[Depends(per_account(GENERATE))])
def run_evaluation(request: EvaluationRunRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return evaluation_service.run_evaluation(db, user.id, request)


@router.get("/runs", response_model=list[EvaluationRunPublic])
def list_runs(limit: int = Query(default=10, ge=1, le=50), _: User = Depends(require_admin), db: Session = Depends(get_db)):
    return evaluation_service.list_runs(db, limit)
