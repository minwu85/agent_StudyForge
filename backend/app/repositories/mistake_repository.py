from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.quiz import Quiz, QuizQuestion


def graded_attempts(db: Session, user_id: int) -> list[tuple]:
    """(question_id, is_correct, selected_answer, completed_at, quiz_id) for every graded answer.

    Answers are only graded when a quiz is submitted, so an unfinished quiz contributes nothing and needs no
    separate status check (a mutation check showed one would be redundant)."""
    return [
        tuple(row)
        for row in db.execute(
            select(
                QuizQuestion.question_id,
                QuizQuestion.is_correct,
                QuizQuestion.selected_answer,
                Quiz.completed_at,
                Quiz.id,
            )
            .join(Quiz, Quiz.id == QuizQuestion.quiz_id)
            .where(Quiz.user_id == user_id, QuizQuestion.is_correct.is_not(None))
        ).all()
    ]
