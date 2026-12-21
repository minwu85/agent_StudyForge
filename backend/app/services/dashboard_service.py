"""The dashboard on the Home page and the quiz history list.

Everything here is plain counting over data that already exists; no LLM and no new tables. Days are UTC calendar
days (the timestamps are stored in UTC), so a quiz finished just after local midnight can count for the day
before or after in a far-off timezone. The functions that make decisions (`compute_streak`, `build_activity`,
`choose_next_step`) are pure so they can be tested without a database.
"""

from collections import Counter
from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote

from sqlalchemy.orm import Session

from app.models.quiz import Quiz, QuizStatus
from app.repositories import dashboard_repository
from app.schemas.dashboard import (
    DashboardResponse,
    DayActivity,
    NextStep,
    QuizHistoryItem,
    QuizHistoryResponse,
)
from app.services import memory_service, mistake_service, progress_service

ACTIVITY_DAYS = 14
RECENT_COUNT = 5


def compute_streak(days: set[date], today: date) -> int:
    """Consecutive days with at least one completed quiz.

    A streak is still alive if today has no quiz yet but yesterday did (the student hasn't had a chance today),
    so the count starts from yesterday in that case. It is 0 once a whole day has been missed.
    """
    cursor = today if today in days else today - timedelta(days=1)
    streak = 0
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def build_activity(days: Counter, today: date, length: int = ACTIVITY_DAYS) -> list[DayActivity]:
    """Oldest first, ending today, one entry per day including the empty ones."""
    start = today - timedelta(days=length - 1)
    return [DayActivity(date=start + timedelta(days=i), quizzes=days.get(start + timedelta(days=i), 0)) for i in range(length)]


def choose_next_step(
    in_progress: QuizHistoryItem | None,
    documents_ready: int,
    total_quizzes: int,
    weak_topic: str | None,
    weak_difficulty: str | None,
    open_mistakes: int = 0,
) -> NextStep:
    """One suggestion, by the first rule that applies."""
    if in_progress is not None:
        label = in_progress.topic or "mixed topics"
        return NextStep(
            kind="resume",
            title="Finish your quiz",
            description=f"You have an unfinished {in_progress.question_count}-question quiz on {label}.",
            link=f"/quiz/{in_progress.id}",
        )
    if documents_ready == 0:
        return NextStep(
            kind="upload",
            title="Upload your lecture notes",
            description="Add a PDF and the Study page, Tutor and Quiz Agent can work from your own material.",
            link="/documents",
        )
    if total_quizzes == 0:
        return NextStep(
            kind="first_quiz",
            title="Take your first quiz",
            description="A short quiz gives the platform something to learn your strengths and gaps from.",
            link="/quiz/setup",
        )
    if weak_topic is not None:
        link = f"/quiz/setup?topic={quote(weak_topic)}"
        if weak_difficulty:
            link += f"&difficulty={weak_difficulty}"
        return NextStep(
            kind="practice_weak",
            title=f"Practice {weak_topic}",
            description=f"{weak_topic} is your weakest topic so far, so a focused quiz there helps most.",
            link=link,
        )
    if open_mistakes > 0:
        plural = "question" if open_mistakes == 1 else "questions"
        return NextStep(
            kind="review_mistakes",
            title="Clear your mistakes",
            description=f"{open_mistakes} {plural} you last got wrong are waiting in your mistakes notebook.",
            link="/mistakes",
        )
    return NextStep(
        kind="keep_going",
        title="Keep the habit going",
        description="No weak topics right now. Try a harder quiz, or work through new material with the Tutor.",
        link="/tutor",
    )


def _history_item(quiz: Quiz) -> QuizHistoryItem:
    completed = quiz.status == QuizStatus.COMPLETED
    taken = None
    if completed and quiz.completed_at:
        taken = int((quiz.completed_at - quiz.started_at).total_seconds())
    return QuizHistoryItem(
        id=quiz.id,
        title=quiz.title,
        display_title=quiz.title or quiz.topic or "Mixed quiz",
        archived=quiz.archived_at is not None,
        topic=quiz.topic,
        difficulty=quiz.difficulty,
        week_ids=quiz.week_ids,
        question_count=quiz.question_count,
        time_limit_minutes=quiz.time_limit_minutes,
        status=quiz.status,
        correct_count=(quiz.score or 0) if completed else None,
        score_percentage=round(100 * (quiz.score or 0) / quiz.question_count, 1) if completed else None,
        started_at=quiz.started_at,
        completed_at=quiz.completed_at,
        time_taken_seconds=taken,
    )


def list_history(
    db: Session,
    user_id: int,
    status: QuizStatus | None = None,
    topic: str | None = None,
    limit: int = 20,
    offset: int = 0,
    search: str | None = None,
    archived: str = "exclude",
) -> QuizHistoryResponse:
    total, quizzes = dashboard_repository.list_quizzes(db, user_id, status, topic, limit, offset, search, archived)
    return QuizHistoryResponse(total=total, items=[_history_item(q) for q in quizzes])


def get_dashboard(db: Session, user_id: int, today: date | None = None) -> DashboardResponse:
    today = today or datetime.now(timezone.utc).date()

    progress = progress_service.get_progress(db, user_id)
    memory = memory_service.get_memory_profile(db, user_id)

    day_counts = Counter(t.date() for t in dashboard_repository.completion_times(db, user_id) if t is not None)
    week_start = today - timedelta(days=6)
    this_week = sum(count for day, count in day_counts.items() if week_start <= day <= today)

    in_progress_quiz = dashboard_repository.latest_in_progress(db, user_id)
    in_progress = _history_item(in_progress_quiz) if in_progress_quiz else None

    _, recent = dashboard_repository.list_quizzes(db, user_id, QuizStatus.COMPLETED, None, RECENT_COUNT, 0)
    documents_ready = dashboard_repository.count_ready_documents(db, user_id)
    weakest = memory.weak_topics[0] if memory.weak_topics else None
    open_mistakes = mistake_service.count_open_mistakes(db, user_id)

    return DashboardResponse(
        total_quizzes=progress.total_quizzes,
        average_score_percentage=progress.average_score_percentage,
        best_score_percentage=max((p.score_percentage for p in progress.score_trend), default=None),
        streak_days=compute_streak(set(day_counts), today),
        quizzes_this_week=this_week,
        questions_in_bank=dashboard_repository.count_questions(db, user_id),
        documents_ready=documents_ready,
        open_mistakes=open_mistakes,
        in_progress=in_progress,
        recent_quizzes=[_history_item(q) for q in recent],
        activity=build_activity(day_counts, today),
        next_step=choose_next_step(
            in_progress,
            documents_ready,
            progress.total_quizzes,
            weakest.topic if weakest else None,
            weakest.recommended_difficulty.value if weakest else None,
            open_mistakes,
        ),
    )
