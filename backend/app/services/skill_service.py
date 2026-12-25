"""Skill levels (0.21.0): recording answers, the level rules, choosing a level by hand and the placement quiz.

Rules in one place (the numbers are in `skill_rating`):
- every answered quiz question moves that topic's rating; the level goes up one step at a time, only with enough answers;
- the app never lowers a level by itself, it only suggests one; a hand-chosen level can still rise, and that is reported;
- the placement quiz is adaptive, skippable, and cannot place anyone above Advanced.
"""

from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.question import AnswerOption, Difficulty
from app.models.quiz import Quiz
from app.models.skill import (
    PLACEMENT_COMPLETED,
    PLACEMENT_NOT_STARTED,
    PLACEMENT_SKIPPED,
    RUN_COMPLETED,
    RUN_IN_PROGRESS,
    SOURCE_MANUAL,
    SOURCE_PLACEMENT,
    SOURCE_PRACTICE,
    PlacementRun,
    SkillEvent,
    SkillLevel,
    SkillProfile,
)
from app.models.message import MESSAGE_LEVEL
from app.repositories import message_repository, question_repository, skill_repository
from app.schemas.skill import (
    LevelInfo,
    OverallSkill,
    PlacementAnswerRequest,
    PlacementResult,
    PlacementState,
    PlacementStatus,
    PlacementTopicResult,
    SeenResponse,
    SkillEventPublic,
    SkillsResponse,
    TopicSkill,
)
from app.services import skill_rating as rating


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _new_row(db: Session, user_id: int, topic: str, profile: SkillProfile | None, source: str) -> SkillLevel:
    """A topic with no history starts at the person's starting level if they have one, else at the baseline."""
    start = profile.starting_level if profile and profile.starting_level else None
    return skill_repository.add(
        db,
        SkillLevel(
            user_id=user_id,
            topic=topic,
            rating=rating.start_rating(start) if start else rating.BASELINE,
            answers=0,
            hard_correct=0,
            level=start or 1,
            answers_at_level=0,
            source=source,
        ),
    )


# --- practice: every answered quiz question ----------------------------------------------------------------------------


def record_answer(db: Session, user_id: int, topic: str, difficulty: Difficulty, correct: bool) -> SkillEvent | None:
    """Moves the rating. Returns the level-up, if this answer caused one."""
    row = skill_repository.get_level(db, user_id, topic)
    if row is None:
        row = _new_row(db, user_id, topic, skill_repository.get_profile(db, user_id), SOURCE_PRACTICE)

    row.rating = rating.update_rating(row.rating, rating.ITEM_RATING[difficulty], correct, rating.k_factor(row.answers))
    row.answers += 1
    row.answers_at_level += 1
    if correct and difficulty == Difficulty.HARD:
        row.hard_correct += 1

    new_level = rating.promoted_level(row.level, row.rating, row.answers_at_level, row.hard_correct)
    if new_level == row.level:
        return None
    event = SkillEvent(user_id=user_id, topic=topic, from_level=row.level, to_level=new_level)
    skill_repository.add(db, event)
    row.level = new_level
    row.answers_at_level = 0
    return event


def record_quiz(db: Session, quiz: Quiz) -> list[SkillEvent]:
    """Called from quiz_service.submit_quiz in the same transaction as the quiz itself. Returns the levels it raised."""
    events = []
    for quiz_question in quiz.quiz_questions:
        if quiz_question.is_correct is None:
            continue
        question = quiz_question.question
        event = record_answer(db, quiz.user_id, question.topic, question.difficulty, quiz_question.is_correct)
        if event:
            events.append(event)
    return events


# --- reading -----------------------------------------------------------------------------------------------------------


def _topic_skill(topic: str, row: SkillLevel | None, profile: SkillProfile | None) -> TopicSkill:
    start = profile.starting_level if profile and profile.starting_level else None
    if row is None:
        level = start or 1
        value = rating.start_rating(level) if start else rating.BASELINE
        return TopicSkill(
            topic=topic, level=level, level_name=rating.level_name(level), rating=round(value), answers=0, rated=False,
            source=None, progress=rating.progress_to_next(value, level), suggested_level=None, suggested_name=None,
        )
    suggestion = rating.suggested_level(row.level, row.rating, row.answers_at_level)
    return TopicSkill(
        topic=topic, level=row.level, level_name=rating.level_name(row.level), rating=round(row.rating), answers=row.answers,
        rated=True, source=row.source, progress=rating.progress_to_next(row.rating, row.level),
        suggested_level=suggestion, suggested_name=rating.level_name(suggestion) if suggestion else None,
    )


def _overall(rows: list[SkillLevel], profile: SkillProfile | None) -> OverallSkill:
    starting = profile.starting_level if profile else None
    if rows:
        level = int(sum(r.level for r in rows) / len(rows) + 0.5)  # the mean of the levels shown, rounded half up
    else:
        level = starting
    return OverallSkill(level=level, name=rating.level_name(level) if level else None, starting_level=starting, rated_topics=len(rows))


def level_for(db: Session, user_id: int, topic: str | None = None) -> int | None:
    """The level to teach at: the topic's own if it is rated, else the overall level, else None."""
    if topic:
        row = skill_repository.get_level(db, user_id, topic)
        if row is not None:
            return row.level
    return _overall(skill_repository.list_levels(db, user_id), skill_repository.get_profile(db, user_id)).level


def topic_levels(db: Session, user_id: int) -> tuple[dict[str, int], int | None]:
    """The same rule as `level_for`, for every topic at once: the rated topics' levels and the overall one."""
    rows = skill_repository.list_levels(db, user_id)
    overall = _overall(rows, skill_repository.get_profile(db, user_id)).level
    return {row.topic: row.level for row in rows}, overall


def get_skills(db: Session, user_id: int) -> SkillsResponse:
    profile = skill_repository.get_profile(db, user_id)
    rows = {row.topic: row for row in skill_repository.list_levels(db, user_id)}
    topics = {topic for topic, _count, _difficulties in question_repository.list_topics(db, user_id)} | set(rows)
    active = skill_repository.get_active_run(db, user_id)
    return SkillsResponse(
        overall=_overall(list(rows.values()), profile),
        placement=PlacementStatus(status=profile.placement_status if profile else PLACEMENT_NOT_STARTED, run_id=active.id if active else None),
        topics=[_topic_skill(topic, rows.get(topic), profile) for topic in sorted(topics)],
        events=[
            SkillEventPublic(id=e.id, topic=e.topic, from_level=e.from_level, to_level=e.to_level, to_name=rating.level_name(e.to_level), created_at=e.created_at)
            for e in skill_repository.list_unseen_events(db, user_id)
        ],
        levels=[LevelInfo(level=n, name=rating.level_name(n), from_rating=round(rating.lower_edge(n))) for n in range(1, rating.LEVELS + 1)],
    )


def mark_events_seen(db: Session, user_id: int) -> SeenResponse:
    now = _now()
    marked = skill_repository.mark_events_seen(db, user_id, now)
    # "Got it" on Home also reads the messages that said so.
    message_repository.mark_read(message_repository.list_unread(db, user_id, MESSAGE_LEVEL), now)
    db.commit()
    return SeenResponse(marked=marked)


# --- choosing a level by hand ------------------------------------------------------------------------------------------


def set_topic_level(db: Session, user_id: int, topic: str, level: int) -> TopicSkill:
    known = {name for name, _count, _difficulties in question_repository.list_topics(db, user_id)}
    if topic not in known:  # a made-up name must not create a row
        raise HTTPException(status_code=404, detail="Topic not found.")
    profile = skill_repository.get_profile(db, user_id)
    row = skill_repository.get_level(db, user_id, topic) or _new_row(db, user_id, topic, profile, SOURCE_MANUAL)
    row.level = level
    row.rating = rating.start_rating(level)
    row.answers_at_level = 0
    row.source = SOURCE_MANUAL
    db.commit()
    return _topic_skill(topic, row, profile)


def set_overall_level(db: Session, user_id: int, level: int) -> OverallSkill:
    profile = skill_repository.get_or_create_profile(db, user_id)
    profile.starting_level = level
    db.commit()
    return _overall(skill_repository.list_levels(db, user_id), profile)


# --- the placement quiz ------------------------------------------------------------------------------------------------


def _next_question_id(db: Session, user_id: int, run: PlacementRun) -> int | None:
    """The question nearest to the current estimate that has not been asked; a topic not yet asked wins a tie, then the lowest id."""
    asked = {a["question_id"] for a in run.answers}
    asked_topics = {a["topic"] for a in run.answers}
    candidates = [c for c in question_repository.placement_pool(db, user_id) if c[0] not in asked]
    if not candidates:
        return None
    best = min(candidates, key=lambda c: (abs(rating.ITEM_RATING[c[2]] - run.estimate), c[1] in asked_topics, c[0]))
    return best[0]


def _result(run: PlacementRun) -> PlacementResult:
    topics: dict[str, list[int]] = {}
    for a in run.answers:
        entry = topics.setdefault(a["topic"], [0, 0])
        entry[0] += 1
        entry[1] += 1 if a["correct"] else 0
    level = rating.placement_level(run.estimate)
    return PlacementResult(
        level=level,
        level_name=rating.level_name(level),
        estimate=round(run.estimate),
        answered=len(run.answers),
        correct=sum(1 for a in run.answers if a["correct"]),
        topics=[PlacementTopicResult(topic=t, answered=v[0], correct=v[1]) for t, v in sorted(topics.items())],
    )


def _ensure_current(db: Session, user_id: int, run: PlacementRun) -> int | None:
    """The question on the person's screen. It is chosen once and remembered, so questions added or removed meanwhile cannot
    turn the one they are looking at into "not the current question"; a remembered question that has gone is replaced."""
    current = run.current_question_id
    asked = {a["question_id"] for a in run.answers}
    if current is not None and current not in asked and question_repository.get_visible(db, user_id, current) is not None:
        return current
    run.current_question_id = _next_question_id(db, user_id, run)
    return run.current_question_id


def _state(db: Session, user_id: int, run: PlacementRun) -> PlacementState:
    if run.status == RUN_COMPLETED:
        return PlacementState(id=run.id, status=run.status, answered=len(run.answers), total=run.total, question=None, result=_result(run))
    question_id = _ensure_current(db, user_id, run)
    question = question_repository.get_visible(db, user_id, question_id) if question_id else None
    return PlacementState(id=run.id, status=run.status, answered=len(run.answers), total=run.total, question=question, result=None)


def _finish(db: Session, user_id: int, run: PlacementRun) -> None:
    level = rating.placement_level(run.estimate)
    profile = skill_repository.get_or_create_profile(db, user_id)
    profile.starting_level = level
    profile.placement_status = PLACEMENT_COMPLETED
    profile.placement_completed_at = _now()
    run.status = RUN_COMPLETED
    run.finished_at = _now()

    # Topics with no rating yet get one from what was seen; ratings earned by practice are left alone.
    seen: dict[str, list[int]] = {}
    for a in run.answers:
        entry = seen.setdefault(a["topic"], [0, 0])
        entry[0] += 1
        entry[1] += 1 if a["correct"] and a["difficulty"] == Difficulty.HARD.value else 0
    for topic, (answered, hard_correct) in seen.items():
        if skill_repository.get_level(db, user_id, topic) is None:
            row = _new_row(db, user_id, topic, profile, SOURCE_PLACEMENT)
            row.answers = answered
            row.hard_correct = hard_correct


def start_placement(db: Session, user_id: int) -> PlacementState:
    run = skill_repository.get_active_run(db, user_id)
    if run is None:
        available = len(question_repository.placement_pool(db, user_id))
        if available == 0:
            raise HTTPException(status_code=404, detail="There are no questions to build a placement quiz from.")
        run = skill_repository.add(
            db,
            PlacementRun(user_id=user_id, status=RUN_IN_PROGRESS, estimate=rating.PLACEMENT_START, total=min(rating.PLACEMENT_QUESTIONS, available), answers=[]),
        )
    state = _state(db, user_id, run)
    db.commit()  # the question chosen for the screen is remembered
    return state


def answer_placement(db: Session, user_id: int, run_id: int, request: PlacementAnswerRequest) -> PlacementState:
    run = skill_repository.get_run(db, user_id, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Placement quiz not found.")
    if run.status == RUN_COMPLETED:
        raise HTTPException(status_code=409, detail="This placement quiz is already finished.")

    expected = _ensure_current(db, user_id, run)
    if expected is None or request.question_id != expected:
        raise HTTPException(status_code=409, detail="That is not the current question.")
    question = question_repository.get_visible(db, user_id, expected)
    if question is None:
        raise HTTPException(status_code=409, detail="That is not the current question.")

    correct = request.selected_answer == question.correct_answer
    index = min(len(run.answers), len(rating.PLACEMENT_K) - 1)
    run.estimate = rating.update_rating(run.estimate, rating.ITEM_RATING[question.difficulty], correct, rating.PLACEMENT_K[index])
    run.answers = [  # a new list, so the change to the JSON column is noticed
        *run.answers,
        {
            "question_id": question.id,
            "topic": question.topic,
            "difficulty": question.difficulty.value,
            "selected": request.selected_answer.value,
            "correct": correct,
        },
    ]
    run.current_question_id = None
    if len(run.answers) >= run.total or _ensure_current(db, user_id, run) is None:
        _finish(db, user_id, run)
    state = _state(db, user_id, run)
    db.commit()
    return state


def skip_placement(db: Session, user_id: int) -> PlacementStatus:
    """Remembers that the person chose not to take it, so the app stops asking. A finished placement stays finished."""
    profile = skill_repository.get_or_create_profile(db, user_id)
    if profile.placement_status == PLACEMENT_NOT_STARTED:
        profile.placement_status = PLACEMENT_SKIPPED
    db.commit()
    active = skill_repository.get_active_run(db, user_id)
    return PlacementStatus(status=profile.placement_status, run_id=active.id if active else None)
