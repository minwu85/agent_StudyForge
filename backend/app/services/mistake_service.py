"""The mistakes notebook: questions the student currently gets wrong, and a quiz built from them.

A question is an **open mistake** while the student's *most recent* answer to it was wrong. Answering it correctly
later closes it, and getting it wrong again re-opens it. This is derived from the stored quiz answers, so there is no
new table and nothing to keep in sync; it also means a skipped question counts as wrong (it was submitted unanswered),
while a question that was never submitted at all does not appear.
"""

import random
from collections import Counter
from dataclasses import dataclass
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.question import AnswerOption
from app.models.quiz import Quiz, QuizQuestion, QuizStatus
from app.repositories import mistake_repository, question_repository, quiz_repository
from app.schemas.mistakes import (
    OpenMistake,
    OpenMistakesResponse,
    PracticeMistakesRequest,
    TopicCount,
)


@dataclass
class Attempt:
    question_id: int
    is_correct: bool
    selected_answer: AnswerOption | None
    completed_at: datetime | None
    quiz_id: int


@dataclass
class MistakeState:
    question_id: int
    times_wrong: int
    last_selected_answer: AnswerOption | None
    last_wrong_at: datetime | None


def open_mistake_states(attempts: list[Attempt]) -> dict[int, MistakeState]:
    """Pure: which questions are open, from every graded attempt (any order)."""
    ordered = sorted(attempts, key=lambda a: (a.completed_at is None, a.completed_at or datetime.min, a.quiz_id))

    times_wrong: Counter[int] = Counter()
    latest: dict[int, Attempt] = {}
    last_wrong: dict[int, Attempt] = {}
    for attempt in ordered:
        latest[attempt.question_id] = attempt
        if not attempt.is_correct:
            times_wrong[attempt.question_id] += 1
            last_wrong[attempt.question_id] = attempt

    return {
        question_id: MistakeState(
            question_id=question_id,
            times_wrong=times_wrong[question_id],
            last_selected_answer=last_wrong[question_id].selected_answer,
            last_wrong_at=last_wrong[question_id].completed_at,
        )
        for question_id, attempt in latest.items()
        if not attempt.is_correct
    }


def _states(db: Session, user_id: int) -> dict[int, MistakeState]:
    rows = mistake_repository.graded_attempts(db, user_id)
    return open_mistake_states([Attempt(*row) for row in rows])


def count_open_mistakes(db: Session, user_id: int) -> int:
    return len(_states(db, user_id))


def list_open_mistakes(db: Session, user_id: int, topic: str | None = None) -> OpenMistakesResponse:
    states = _states(db, user_id)
    questions = {q.id: q for q in question_repository.get_many(db, user_id, list(states))}
    known = [s for s in states.values() if s.question_id in questions]  # a deleted question can't be shown

    by_topic = Counter(questions[s.question_id].topic for s in known)
    chosen = [s for s in known if not topic or questions[s.question_id].topic == topic]
    chosen.sort(key=lambda s: (s.last_wrong_at is not None, s.last_wrong_at or datetime.min, s.question_id), reverse=True)

    return OpenMistakesResponse(
        total=len(known),
        topics=[TopicCount(topic=t, count=c) for t, c in sorted(by_topic.items())],
        items=[
            OpenMistake(
                question=questions[s.question_id],
                times_wrong=s.times_wrong,
                last_selected_answer=s.last_selected_answer,
                last_wrong_at=s.last_wrong_at,
            )
            for s in chosen
        ],
    )


def create_practice_quiz(db: Session, user_id: int, request: PracticeMistakesRequest) -> Quiz:
    open_ids = list(_states(db, user_id))
    questions = [q for q in question_repository.get_many(db, user_id, open_ids) if not request.topic or q.topic == request.topic]
    if not questions:
        raise HTTPException(status_code=404, detail="No open mistakes to practise")

    picked = random.sample(questions, min(request.question_count, len(questions)))
    quiz = Quiz(
        user_id=user_id,
        topic=request.topic,
        difficulty=None,
        week_ids=None,
        question_count=len(picked),
        time_limit_minutes=request.time_limit_minutes,
        status=QuizStatus.IN_PROGRESS,
    )
    quiz.quiz_questions = [QuizQuestion(question_id=q.id, question_order=i) for i, q in enumerate(picked)]
    return quiz_repository.save(db, quiz)
