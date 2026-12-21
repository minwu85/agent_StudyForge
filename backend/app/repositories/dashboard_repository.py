from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.document import Document, DocumentStatus
from app.models.question import Question
from app.models.quiz import Quiz, QuizStatus
from app.repositories import question_repository


def list_quizzes(
    db: Session, user_id: int, status: QuizStatus | None, topic: str | None, limit: int, offset: int
) -> tuple[int, list[Quiz]]:
    """Newest first. Returns (total matching, one page of them)."""
    query = select(Quiz).where(Quiz.user_id == user_id)
    if status is not None:
        query = query.where(Quiz.status == status)
    if topic:
        query = query.where(Quiz.topic == topic)

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    page = db.scalars(query.order_by(Quiz.started_at.desc(), Quiz.id.desc()).limit(limit).offset(offset)).all()
    return total, list(page)


def latest_in_progress(db: Session, user_id: int) -> Quiz | None:
    return db.scalars(
        select(Quiz)
        .where(Quiz.user_id == user_id, Quiz.status == QuizStatus.IN_PROGRESS)
        .order_by(Quiz.started_at.desc(), Quiz.id.desc())
        .limit(1)
    ).first()


def completion_times(db: Session, user_id: int) -> list:
    return list(db.scalars(select(Quiz.completed_at).where(Quiz.user_id == user_id, Quiz.status == QuizStatus.COMPLETED)).all())


def count_questions(db: Session, user_id: int) -> int:
    """Questions this user can take: the shared library plus their own."""
    return db.scalar(select(func.count()).select_from(Question).where(question_repository.visible_to(user_id))) or 0


def count_ready_documents(db: Session, user_id: int) -> int:
    return (
        db.scalar(
            select(func.count()).select_from(Document).where(Document.user_id == user_id, Document.status == DocumentStatus.READY)
        )
        or 0
    )
