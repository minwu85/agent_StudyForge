"""What to study today (0.22.2), worked out from submitted quizzes, levels and mistakes each time it is asked for.

Nothing is stored and no model is involved. Each topic sits in a review box: a UTC day counts as passed when at least
`WEAK_THRESHOLD` of that day's answers on the topic were right, the box is the number of passed days in a row ending at
the latest, and the box says how many days later the topic comes back. `review_history` and `build_plan` are pure.
"""

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote

from sqlalchemy.orm import Session

from app.models.question import Difficulty
from app.repositories import dashboard_repository, mistake_repository, question_repository
from app.schemas.plan import PlanDone, PlanResponse, PlanTask, PlanUpcoming
from app.services import mistake_service, skill_service
from app.services import skill_rating as rating
from app.services.memory_service import WEAK_THRESHOLD

INTERVALS = (1, 2, 4, 7, 14)  # days until a topic comes back, by box
MAX_TASKS = 4


@dataclass(frozen=True)
class TopicHistory:
    topic: str
    box: int
    last_day: date
    correct: int  # on the last day
    answered: int  # on the last day

    @property
    def score(self) -> float:
        return self.correct / self.answered

    @property
    def passed(self) -> bool:
        return self.score >= WEAK_THRESHOLD

    @property
    def due(self) -> date:
        return self.last_day + timedelta(days=INTERVALS[min(self.box, len(INTERVALS) - 1)])


@dataclass(frozen=True)
class TopicInfo:
    level: int | None
    difficulties: frozenset[Difficulty]  # the difficulties this person has questions at


@dataclass(frozen=True)
class Unfinished:
    quiz_id: int
    topic: str | None
    question_count: int


def review_history(answers: list[tuple[str, bool, date]]) -> dict[str, TopicHistory]:
    """(topic, was it right, day) for every graded answer, in any order."""
    days: dict[str, dict[date, list[int]]] = {}
    for topic, correct, day in answers:
        tally = days.setdefault(topic, {}).setdefault(day, [0, 0])
        tally[0] += int(correct)
        tally[1] += 1

    history = {}
    for topic, by_day in days.items():
        box = 0
        for day in sorted(by_day, reverse=True):
            right, answered = by_day[day]
            if right / answered < WEAK_THRESHOLD:
                break
            box += 1
        last = max(by_day)
        history[topic] = TopicHistory(topic, box, last, by_day[last][0], by_day[last][1])
    return history


def _ago(day: date, today: date) -> str:
    days = (today - day).days
    return "today" if days <= 0 else "yesterday" if days == 1 else f"{days} days ago"


def _plural(count: int, word: str) -> str:
    return f"{count} {word}" if count == 1 else f"{count} {word}s"


def _topic_task(kind: str, title: str, reason: str, topic: str, info: TopicInfo) -> PlanTask:
    difficulty = rating.difficulty_for(info.level) if info.level is not None else None
    if difficulty not in info.difficulties:
        difficulty = None  # asking for it would make an empty quiz
    link = f"/quiz/setup?topic={quote(topic, safe='')}"
    if difficulty:
        link += f"&difficulty={difficulty.value}"
    level_name = rating.level_name(info.level) if info.level is not None else None
    return PlanTask(kind=kind, title=title, reason=reason, link=link, topic=topic, level_name=level_name, difficulty=difficulty)


def build_plan(
    history: dict[str, TopicHistory],
    topics: dict[str, TopicInfo],
    today: date,
    unfinished: Unfinished | None,
    mistakes: dict[str, int],
    documents_ready: int,
    has_level: bool,
) -> PlanResponse:
    """`topics` holds every topic that has questions; a topic without any cannot be practised, so it is never listed."""
    tasks: list[PlanTask] = []
    taken: set[str] = set()

    if unfinished is not None:
        label = unfinished.topic or "mixed topics"
        tasks.append(PlanTask(
            kind="resume", title="Finish your quiz", link=f"/quiz/{unfinished.quiz_id}",
            reason=f"Your {unfinished.question_count}-question quiz on {label} is still open.",
        ))
        if unfinished.topic:
            taken.add(unfinished.topic)

    open_mistakes = sum(mistakes.values())
    if open_mistakes:
        tasks.append(PlanTask(
            kind="mistakes", title="Fix your mistakes", link="/mistakes",
            reason=f"{_plural(open_mistakes, 'question')} you last got wrong.",
        ))

    due = sorted(
        (h for t, h in history.items() if t in topics and t not in taken and h.due <= today),
        key=lambda h: (h.score, h.due, h.topic),  # lowest first, so the failed ones lead
    )
    for h in due:
        when = _ago(h.last_day, today)
        if h.passed:
            reason = f"Passed {_plural(h.box, 'day')} in a row, last {when}. Time to check it stuck."
        else:
            reason = f"You got {h.correct} of {h.answered} right {when}, so it comes back soon."
        tasks.append(_topic_task("review", f"Review {h.topic}", reason, h.topic, topics[h.topic]))

    fresh = sorted(
        (t for t in topics if t not in history and t not in taken),
        key=lambda t: (topics[t].level is None, topics[t].level or 0, t),
    )
    if fresh:
        tasks.append(_topic_task("new", f"Start {fresh[0]}", "You have not practised this yet.", fresh[0], topics[fresh[0]]))

    if documents_ready == 0:
        tasks.append(PlanTask(
            kind="upload", title="Upload your notes", link="/documents",
            reason="With a PDF, practice can come from your own material.",
        ))

    # A full list keeps the last place for the new topic, so reviews cannot push new material out for ever.
    if len(tasks) > MAX_TASKS:
        new = [t for t in tasks if t.kind == "new"]
        tasks = [t for t in tasks if t.kind not in ("new", "upload")][: MAX_TASKS - len(new)] + new

    listed = {t.topic for t in tasks if t.topic}
    upcoming = sorted(
        (h for t, h in history.items() if t in topics and t not in listed),
        key=lambda h: (h.due, h.topic),
    )
    return PlanResponse(
        date=today,
        has_level=has_level,
        tasks=tasks,
        done_today=[PlanDone(topic=h.topic, correct=h.correct, answered=h.answered)
                    for _, h in sorted(history.items()) if h.last_day == today],
        upcoming=[
            PlanUpcoming(
                topic=h.topic, due_in_days=max(0, (h.due - today).days), score_percentage=round(100 * h.score, 1),
                level_name=rating.level_name(topics[h.topic].level) if topics[h.topic].level is not None else None,
            )
            for h in upcoming
        ],
    )


def get_plan(db: Session, user_id: int, today: date | None = None) -> PlanResponse:
    today = today or datetime.now(timezone.utc).date()

    answers = [(topic, correct, when.date()) for topic, correct, when in mistake_repository.topic_answers(db, user_id)]
    levels, overall = skill_service.topic_levels(db, user_id)
    topics = {
        topic: TopicInfo(levels.get(topic, overall), frozenset(difficulties))
        for topic, _count, difficulties in question_repository.list_topics(db, user_id)
    }
    quiz = dashboard_repository.latest_in_progress(db, user_id)

    return build_plan(
        review_history(answers),
        topics,
        today,
        Unfinished(quiz.id, quiz.topic, quiz.question_count) if quiz else None,
        {t.topic: t.count for t in mistake_service.list_open_mistakes(db, user_id).topics},
        dashboard_repository.count_ready_documents(db, user_id),
        overall is not None,
    )
