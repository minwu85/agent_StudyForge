"""The message centre (0.25.0).

Messages are written when a quiz is handed in, because that is the only thing that changes levels, the day's quiz count
or the mistakes notebook. They are written after the quiz is saved, each on its own, so a message that cannot be written
is logged and never costs anyone their hand-in. A kind the person switched off is not written at all.
"""

import logging
from datetime import date, datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.message import MESSAGE_GOAL, MESSAGE_LEVEL, MESSAGE_MISTAKES, Message
from app.models.quiz import Quiz
from app.models.skill import SkillEvent
from app.repositories import dashboard_repository, message_repository, preference_repository, skill_repository
from app.schemas.message import MessageList, MessagePublic, MessageSettings, MessageSettingsUpdate, UnreadCount
from app.services import mistake_service, preference_service, skill_rating as rating

log = logging.getLogger(__name__)

LIST_LIMIT = 50
KINDS = (MESSAGE_GOAL, MESSAGE_MISTAKES, MESSAGE_LEVEL)


def _now() -> datetime:
    return datetime.now(timezone.utc)


# --- writing -----------------------------------------------------------------------------------------------------------


def settings_for(db: Session, user_id: int) -> MessageSettings:
    row = preference_repository.get(db, user_id)
    return MessageSettings(**{kind: row is None or getattr(row, f"notify_{kind}") for kind in KINDS})


def _add(db: Session, user_id: int, kind: str, key: str, title: str, body: str, link: str) -> None:
    db.add(Message(user_id=user_id, kind=kind, dedupe_key=key, title=title[:200], body=body, link=link))


def _level_ups(db: Session, user_id: int, day: date, quiz: Quiz, events: list[SkillEvent]) -> None:
    if not settings_for(db, user_id).level:
        return
    for event in events:
        key = f"level:{event.id}"
        if message_repository.get_by_key(db, user_id, key) is None:
            body = f"You are now {rating.level_name(event.to_level)}."
            _add(db, user_id, MESSAGE_LEVEL, key, f"Level up: {event.topic}", body, "/skills")


def _goal(db: Session, user_id: int, day: date, quiz: Quiz, events: list[SkillEvent]) -> None:
    if not settings_for(db, user_id).goal:
        return
    goal = preference_service.daily_goal_for(db, user_id)
    done = sum(1 for at in dashboard_repository.completion_times(db, user_id) if at is not None and at.date() == day)
    key = f"goal:{day.isoformat()}"
    if done >= goal and message_repository.get_by_key(db, user_id, key) is None:
        quizzes = "quiz" if done == 1 else "quizzes"
        body = f"You finished {done} {quizzes} today, and your goal is {goal}."
        _add(db, user_id, MESSAGE_GOAL, key, "Daily goal reached", body, "/")


def _mistakes(db: Session, user_id: int, day: date, quiz: Quiz, events: list[SkillEvent]) -> None:
    unread = message_repository.list_unread(db, user_id, MESSAGE_MISTAKES)
    waiting = mistake_service.count_open_mistakes(db, user_id)
    if waiting == 0:
        message_repository.mark_read(unread, _now())  # nothing is waiting any more, so nothing should say it is
        return

    body = (
        "1 question you last got wrong is in your mistakes notebook."
        if waiting == 1
        else f"{waiting} questions you last got wrong are in your mistakes notebook."
    )
    for message in unread:
        message.body = body

    got_one_wrong = any(item.is_correct is False for item in quiz.quiz_questions)
    key = f"mistakes:{day.isoformat()}"
    if got_one_wrong and settings_for(db, user_id).mistakes and message_repository.get_by_key(db, user_id, key) is None:
        message_repository.mark_read(unread, _now())  # today's replaces any older one
        _add(db, user_id, MESSAGE_MISTAKES, key, "Mistakes waiting", body, "/mistakes")


def after_quiz(db: Session, quiz: Quiz, events: list[SkillEvent]) -> None:
    """Call once the quiz is committed. `events` are the levels it raised."""
    user_id, day = quiz.user_id, quiz.completed_at.date()
    for write in (_level_ups, _goal, _mistakes):
        try:
            write(db, user_id, day, quiz, events)
            db.commit()
        except Exception:  # a message is never worth failing a hand-in that has already been saved
            db.rollback()
            log.exception("could not write a message after quiz %s", quiz.id)


# --- reading -----------------------------------------------------------------------------------------------------------


def _public(message: Message) -> MessagePublic:
    return MessagePublic(
        id=message.id,
        kind=message.kind,
        title=message.title,
        body=message.body,
        link=message.link,
        created_at=message.created_at,
        read=message.read_at is not None,
    )


def list_messages(db: Session, user_id: int) -> MessageList:
    items = message_repository.list_recent(db, user_id, LIST_LIMIT)
    return MessageList(unread=message_repository.count_unread(db, user_id), items=[_public(m) for m in items])


def unread_count(db: Session, user_id: int) -> UnreadCount:
    return UnreadCount(unread=message_repository.count_unread(db, user_id))


def _read(db: Session, user_id: int, messages: list[Message]) -> UnreadCount:
    now = _now()
    message_repository.mark_read(messages, now)
    # Reading "you moved up" is the same as pressing "Got it" on Home.
    events = [int(m.dedupe_key.split(":", 1)[1]) for m in messages if m.kind == MESSAGE_LEVEL]
    if events:
        skill_repository.mark_events_seen(db, user_id, now, events)
    db.commit()
    return unread_count(db, user_id)


def mark_read(db: Session, user_id: int, message_id: int) -> UnreadCount:
    message = message_repository.get(db, user_id, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="Message not found")
    return _read(db, user_id, [message] if message.read_at is None else [])


def mark_all_read(db: Session, user_id: int, up_to: int) -> UnreadCount:
    return _read(db, user_id, message_repository.list_unread(db, user_id, up_to=up_to))


# --- settings ----------------------------------------------------------------------------------------------------------


def update_settings(db: Session, user_id: int, request: MessageSettingsUpdate) -> MessageSettings:
    row = preference_repository.get_or_create(db, user_id)
    for kind, wanted in request.model_dump(exclude_none=True).items():
        setattr(row, f"notify_{kind}", wanted)
    db.commit()
    return settings_for(db, user_id)
