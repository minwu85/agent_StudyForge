from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import JSON, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.connection import Base
from app.models.ownership import Owned
from app.models.question import Difficulty

if TYPE_CHECKING:
    from app.models.course import Course


class CodingQuestion(Base):
    """A programming problem: write `function_name`, judged against JSON test cases."""

    __tablename__ = "coding_questions"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    week_id: Mapped[int | None] = mapped_column(ForeignKey("weeks.id"), nullable=True)
    title: Mapped[str] = mapped_column(String(200))
    prompt: Mapped[str] = mapped_column(Text)
    function_name: Mapped[str] = mapped_column(String(60))
    starter_code: Mapped[str] = mapped_column(Text)
    difficulty: Mapped[Difficulty] = mapped_column(Enum(Difficulty))
    test_cases: Mapped[list[dict]] = mapped_column(JSON)  # [{"args": [...], "expected": ...}]

    course: Mapped["Course"] = relationship()


class CodeSubmission(Owned, Base):
    __tablename__ = "code_submissions"

    id: Mapped[int] = mapped_column(primary_key=True)
    coding_question_id: Mapped[int] = mapped_column(ForeignKey("coding_questions.id"), index=True)
    code: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10))  # passed | failed | error | timeout
    passed: Mapped[int] = mapped_column(Integer)
    total: Mapped[int] = mapped_column(Integer)
    feedback: Mapped[str] = mapped_column(Text)
    duration_ms: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))
