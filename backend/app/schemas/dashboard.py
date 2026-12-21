from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.models.quiz import QuizStatus


class QuizHistoryItem(BaseModel):
    id: int
    title: str | None
    display_title: str  # the title, else the topic, else "Mixed quiz"
    archived: bool
    topic: str | None
    difficulty: str | None
    week_ids: list[int] | None
    question_count: int
    time_limit_minutes: int | None
    status: QuizStatus
    correct_count: int | None
    score_percentage: float | None  # None until the quiz is submitted
    started_at: datetime
    completed_at: datetime | None
    time_taken_seconds: int | None


class QuizHistoryResponse(BaseModel):
    total: int
    items: list[QuizHistoryItem]


class DayActivity(BaseModel):
    date: date
    quizzes: int


class NextStep(BaseModel):
    kind: Literal["resume", "upload", "first_quiz", "practice_weak", "review_mistakes", "keep_going"]
    title: str
    description: str
    link: str


class DashboardResponse(BaseModel):
    total_quizzes: int
    average_score_percentage: float
    best_score_percentage: float | None
    streak_days: int
    quizzes_this_week: int
    questions_in_bank: int
    documents_ready: int
    open_mistakes: int
    in_progress: QuizHistoryItem | None
    recent_quizzes: list[QuizHistoryItem]
    activity: list[DayActivity]
    next_step: NextStep
