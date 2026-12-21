from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import Enum, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.connection import Base
from app.models.ownership import Owned
from app.models.question import AnswerOption, Difficulty

if TYPE_CHECKING:
    from app.models.question import Question


class LearningProfile(Owned, Base):
    """Structured learning memory (roadmap section 8): one row per topic, tracking how a student
    has done on it across every completed quiz, and what difficulty they should see next."""

    __tablename__ = "learning_profiles"
    __table_args__ = (UniqueConstraint("user_id", "topic", name="uq_learning_profiles_user_topic"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    topic: Mapped[str] = mapped_column(String(120), index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    correct: Mapped[int] = mapped_column(Integer, default=0)
    recommended_difficulty: Mapped[Difficulty] = mapped_column(Enum(Difficulty), default=Difficulty.MEDIUM)
    updated_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class Mistake(Owned, Base):
    """One incorrectly-answered quiz question (roadmap's "Previous Mistakes"), kept for review."""

    __tablename__ = "mistakes"

    id: Mapped[int] = mapped_column(primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), index=True)
    quiz_id: Mapped[int] = mapped_column(ForeignKey("quizzes.id"), index=True)
    topic: Mapped[str] = mapped_column(String(120), index=True)
    selected_answer: Mapped[AnswerOption | None] = mapped_column(Enum(AnswerOption), nullable=True)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))

    question: Mapped["Question"] = relationship()
