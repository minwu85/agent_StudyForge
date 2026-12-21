from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.evaluation import runner
from app.models.evaluation import EvaluationMetric, EvaluationRun
from app.repositories import evaluation_repository
from app.schemas.evaluation import EvaluationRunRequest


def run_evaluation(db: Session, user_id: int, request: EvaluationRunRequest) -> EvaluationRun:
    try:
        rows = runner.run_evaluation(db, user_id, request.course_id, request.sample_size)
    except runner.NoMaterialError:
        raise HTTPException(status_code=404, detail="No processed documents found for this course")

    run = EvaluationRun(course_id=request.course_id, sample_size=request.sample_size)
    run.metrics = [EvaluationMetric(name=row.name, value=row.value, detail=row.detail) for row in rows]
    return evaluation_repository.save(db, run)


def list_runs(db: Session, limit: int = 10) -> list[EvaluationRun]:
    return evaluation_repository.list_recent(db, limit)
