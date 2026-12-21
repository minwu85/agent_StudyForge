from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.models.memory import Mistake
from app.models.quiz import Quiz, QuizQuestion


def save(db: Session, quiz: Quiz) -> Quiz:
    db.add(quiz)
    db.commit()
    db.refresh(quiz)
    return quiz


def get_by_id(db: Session, quiz_id: int, user_id: int) -> Quiz | None:
    """The quiz only if it belongs to `user_id`; someone else's quiz is simply not found."""
    return (
        db.query(Quiz)
        .options(joinedload(Quiz.quiz_questions).joinedload(QuizQuestion.question))
        .filter(Quiz.id == quiz_id, Quiz.user_id == user_id)
        .first()
    )


def get_owned(db: Session, user_id: int, ids: list[int]) -> list[Quiz]:
    """The quizzes among `ids` that belong to `user_id`; the rest are simply absent."""
    return list(db.execute(select(Quiz).where(Quiz.user_id == user_id, Quiz.id.in_(ids))).scalars().all())


def delete_quizzes(db: Session, quizzes: list[Quiz]) -> None:
    """Remove quizzes with their answers (cascade) and the mistake-log rows that point at them. Does not commit.

    Topic memory (`learning_profiles`) is a running record of practice, not of one quiz, and is left as it is."""
    if not quizzes:
        return
    db.execute(delete(Mistake).where(Mistake.quiz_id.in_([quiz.id for quiz in quizzes])))
    for quiz in quizzes:
        db.delete(quiz)
