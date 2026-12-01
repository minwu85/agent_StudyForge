from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.evaluation import EvaluationRun


def save(db: Session, run: EvaluationRun) -> EvaluationRun:
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def list_recent(db: Session, limit: int = 10) -> list[EvaluationRun]:
    return (
        db.execute(
            select(EvaluationRun)
            .options(joinedload(EvaluationRun.metrics))
            .order_by(EvaluationRun.created_at.desc(), EvaluationRun.id.desc())
            .limit(limit)
        )
        .unique()
        .scalars()
        .all()
    )
