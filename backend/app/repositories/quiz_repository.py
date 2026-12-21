from sqlalchemy.orm import Session, joinedload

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
