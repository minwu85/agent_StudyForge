from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.agent import AgentRun


def save(db: Session, run: AgentRun) -> AgentRun:
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def list_recent(db: Session, limit: int = 10) -> list[AgentRun]:
    return (
        db.execute(
            select(AgentRun)
            .options(joinedload(AgentRun.steps))
            .order_by(AgentRun.created_at.desc(), AgentRun.id.desc())
            .limit(limit)
        )
        .unique()
        .scalars()
        .all()
    )
