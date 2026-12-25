from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.skill import (
    PLACEMENT_NOT_STARTED,
    RUN_IN_PROGRESS,
    PlacementRun,
    SkillEvent,
    SkillLevel,
    SkillProfile,
)


def get_level(db: Session, user_id: int, topic: str) -> SkillLevel | None:
    return db.scalar(select(SkillLevel).where(SkillLevel.user_id == user_id, SkillLevel.topic == topic))


def list_levels(db: Session, user_id: int) -> list[SkillLevel]:
    return list(db.scalars(select(SkillLevel).where(SkillLevel.user_id == user_id).order_by(SkillLevel.topic)))


def add(db: Session, row):
    db.add(row)
    db.flush()  # autoflush is off: the id must exist, and a second answer on the same topic must find this row
    return row


def get_profile(db: Session, user_id: int) -> SkillProfile | None:
    return db.scalar(select(SkillProfile).where(SkillProfile.user_id == user_id))


def get_or_create_profile(db: Session, user_id: int) -> SkillProfile:
    profile = get_profile(db, user_id)
    if profile is None:
        profile = add(db, SkillProfile(user_id=user_id, starting_level=None, placement_status=PLACEMENT_NOT_STARTED))
    return profile


def list_unseen_events(db: Session, user_id: int) -> list[SkillEvent]:
    return list(
        db.scalars(
            select(SkillEvent)
            .where(SkillEvent.user_id == user_id, SkillEvent.seen_at.is_(None))
            .order_by(SkillEvent.created_at, SkillEvent.id)
        )
    )


def mark_events_seen(db: Session, user_id: int, now: datetime, ids: list[int] | None = None) -> int:
    """Every unseen level-up, or only the ones in `ids`."""
    query = update(SkillEvent).where(SkillEvent.user_id == user_id, SkillEvent.seen_at.is_(None))
    if ids is not None:
        query = query.where(SkillEvent.id.in_(ids))
    return db.execute(query.values(seen_at=now)).rowcount or 0


def get_run(db: Session, user_id: int, run_id: int) -> PlacementRun | None:
    return db.scalar(select(PlacementRun).where(PlacementRun.id == run_id, PlacementRun.user_id == user_id))


def get_active_run(db: Session, user_id: int) -> PlacementRun | None:
    return db.scalar(
        select(PlacementRun)
        .where(PlacementRun.user_id == user_id, PlacementRun.status == RUN_IN_PROGRESS)
        .order_by(PlacementRun.id.desc())
    )
