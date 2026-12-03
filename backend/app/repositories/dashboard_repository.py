from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.document import Document, DocumentStatus
from app.models.question import Question
from app.models.quiz import Quiz, QuizStatus


def list_quizzes(
    db: Session, status: QuizStatus | None, topic: str | None, limit: int, offset: int
) -> tuple[int, list[Quiz]]:
    """Newest first. Returns (total matching, one page of them)."""
    query = select(Quiz)
    if status is not None:
        query = query.where(Quiz.status == status)
    if topic:
        query = query.where(Quiz.topic == topic)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    page = db.scalars(query.order_by(Quiz.started_at.desc(), Quiz.id.desc()).limit(limit).offset(offset)).all()
    return total, list(page)


def latest_in_progress(db: Session) -> Quiz | None:
    return db.scalars(
        select(Quiz)
        .where(Quiz.status == QuizStatus.IN_PROGRESS)
        .order_by(Quiz.started_at.desc(), Quiz.id.desc())
        .limit(1)
    ).first()


def completion_times(db: Session) -> list:
    return list(db.scalars(select(Quiz.completed_at).where(Quiz.status == QuizStatus.COMPLETED)).all())


def count_questions(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(Question)) or 0


def count_ready_documents(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(Document).where(Document.status == DocumentStatus.READY)) or 0
