"""Skill levels (0.21.0). Every table here is one person's data (the `Owned` mixin), and status-like columns are plain
strings rather than database enums so a later change needs no enum migration."""

from datetime import datetime, timezone

from sqlalchemy import JSON, Float, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.connection import Base
from app.models.ownership import Owned

# skill_levels.source
SOURCE_PRACTICE, SOURCE_PLACEMENT, SOURCE_MANUAL = "practice", "placement", "manual"
# skill_profiles.placement_status
PLACEMENT_NOT_STARTED, PLACEMENT_SKIPPED, PLACEMENT_COMPLETED = "not_started", "skipped", "completed"
# placement_runs.status
RUN_IN_PROGRESS, RUN_COMPLETED = "in_progress", "completed"


def _now() -> datetime:
    return datetime.now(timezone.utc)


class SkillLevel(Owned, Base):
    """One person's rating on one topic, and the level shown for it."""

    __tablename__ = "skill_levels"
    __table_args__ = (UniqueConstraint("user_id", "topic", name="uq_skill_levels_user_topic"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    topic: Mapped[str] = mapped_column(String(120), index=True)
    rating: Mapped[float] = mapped_column(Float)
    answers: Mapped[int] = mapped_column(Integer, default=0)
    hard_correct: Mapped[int] = mapped_column(Integer, default=0)
    level: Mapped[int] = mapped_column(Integer, default=1)
    answers_at_level: Mapped[int] = mapped_column(Integer, default=0)  # answers given since the level last changed
    source: Mapped[str] = mapped_column(String(12), default=SOURCE_PRACTICE)
    updated_at: Mapped[datetime] = mapped_column(default=_now, onupdate=_now)


class SkillProfile(Owned, Base):
    """One row per person: the overall starting level and what happened with the placement quiz."""

    __tablename__ = "skill_profiles"
    __table_args__ = (UniqueConstraint("user_id", name="uq_skill_profiles_user"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    starting_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    placement_status: Mapped[str] = mapped_column(String(12), default=PLACEMENT_NOT_STARTED)
    placement_completed_at: Mapped[datetime | None] = mapped_column(nullable=True)


class SkillEvent(Owned, Base):
    """A level that went up, kept until the person has seen it (the app shows it once)."""

    __tablename__ = "skill_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    topic: Mapped[str] = mapped_column(String(120))
    from_level: Mapped[int] = mapped_column(Integer)
    to_level: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(default=_now)
    seen_at: Mapped[datetime | None] = mapped_column(nullable=True)


class PlacementRun(Owned, Base):
    """One go at the placement quiz. The state is kept here so a refresh resumes it and finishing cannot happen twice."""

    __tablename__ = "placement_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    status: Mapped[str] = mapped_column(String(12), default=RUN_IN_PROGRESS)
    estimate: Mapped[float] = mapped_column(Float)
    total: Mapped[int] = mapped_column(Integer)
    current_question_id: Mapped[int | None] = mapped_column(Integer, nullable=True)  # the question on the person's screen
    answers: Mapped[list] = mapped_column(JSON, default=list)  # [{question_id, topic, difficulty, selected, correct}]
    created_at: Mapped[datetime] = mapped_column(default=_now)
    finished_at: Mapped[datetime | None] = mapped_column(nullable=True)
