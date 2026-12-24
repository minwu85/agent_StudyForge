from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.question import Question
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


def topic_answers(db: Session, user_id: int) -> list[tuple]:
    """(topic, is_correct, completed_at) for every graded answer, for the study plan's review boxes."""
    return [
        tuple(row)
        for row in db.execute(
            select(Question.topic, QuizQuestion.is_correct, Quiz.completed_at)
            .join(QuizQuestion, QuizQuestion.question_id == Question.id)
            .join(Quiz, Quiz.id == QuizQuestion.quiz_id)
            .where(Quiz.user_id == user_id, QuizQuestion.is_correct.is_not(None), Quiz.completed_at.is_not(None))
        ).all()
    ]
