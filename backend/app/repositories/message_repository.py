from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.message import Message


def list_recent(db: Session, user_id: int, limit: int) -> list[Message]:
    query = select(Message).where(Message.user_id == user_id).order_by(Message.id.desc()).limit(limit)
    return list(db.scalars(query))


def count_unread(db: Session, user_id: int) -> int:
    query = select(func.count()).select_from(Message).where(Message.user_id == user_id, Message.read_at.is_(None))
    return db.scalar(query) or 0


def get(db: Session, user_id: int, message_id: int) -> Message | None:
    return db.scalar(select(Message).where(Message.id == message_id, Message.user_id == user_id))


def get_by_key(db: Session, user_id: int, dedupe_key: str) -> Message | None:
    return db.scalar(select(Message).where(Message.user_id == user_id, Message.dedupe_key == dedupe_key))


def list_unread(db: Session, user_id: int, kind: str | None = None, up_to: int | None = None) -> list[Message]:
    query = select(Message).where(Message.user_id == user_id, Message.read_at.is_(None))
    if kind is not None:
        query = query.where(Message.kind == kind)
    if up_to is not None:
        query = query.where(Message.id <= up_to)
    return list(db.scalars(query))


def mark_read(messages: list[Message], now: datetime) -> None:
    for message in messages:
        message.read_at = now
