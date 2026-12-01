from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.memory import LearningProfile, Mistake


def get_or_create_profile(db: Session, topic: str) -> LearningProfile:
    profile = db.execute(select(LearningProfile).where(LearningProfile.topic == topic)).scalar_one_or_none()
    if profile is None:
        profile = LearningProfile(topic=topic)
        db.add(profile)
        # Flush now. Autoflush is off, so otherwise (a) the column defaults (attempts=0, correct=0) wouldn't
        # exist yet when the caller does `profile.attempts += 1`, and (b) the next question on the same topic
        # in this quiz wouldn't find this row and would insert a duplicate (topic is unique).
        db.flush()
    return profile


def list_profiles(db: Session) -> list[LearningProfile]:
    return db.execute(select(LearningProfile).where(LearningProfile.attempts > 0)).scalars().all()


def add_mistake(db: Session, mistake: Mistake) -> None:
    db.add(mistake)


def list_recent_mistakes(db: Session, limit: int = 10) -> list[Mistake]:
    return (
        db.execute(
            select(Mistake).options(joinedload(Mistake.question)).order_by(Mistake.created_at.desc()).limit(limit)
        )
        .unique()
        .scalars()
        .all()
    )
