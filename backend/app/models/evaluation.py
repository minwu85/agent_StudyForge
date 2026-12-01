from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.connection import Base

if TYPE_CHECKING:
    from app.models.course import Course


class EvaluationRun(Base):
    """One execution of the evaluation suite against a course's uploaded material."""

    __tablename__ = "evaluation_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), index=True)
    sample_size: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))

    course: Mapped["Course"] = relationship()
    metrics: Mapped[list["EvaluationMetric"]] = relationship(
        back_populates="run", cascade="all, delete-orphan", order_by="EvaluationMetric.id"
    )


class EvaluationMetric(Base):
    """One named number from a run, e.g. `retrieval.hit_at_5 = 0.9`."""

    __tablename__ = "evaluation_metrics"

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("evaluation_runs.id"), index=True)
    name: Mapped[str] = mapped_column(String(80), index=True)
    value: Mapped[float] = mapped_column(Float)
    detail: Mapped[str | None] = mapped_column(Text, nullable=True)

    run: Mapped["EvaluationRun"] = relationship(back_populates="metrics")
