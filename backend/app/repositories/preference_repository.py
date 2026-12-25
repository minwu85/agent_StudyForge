from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.preferences import UserPreferences


def get(db: Session, user_id: int) -> UserPreferences | None:
    return db.scalar(select(UserPreferences).where(UserPreferences.user_id == user_id))


def get_or_create(db: Session, user_id: int) -> UserPreferences:
    row = get(db, user_id)
    if row is None:
        row = UserPreferences(user_id=user_id)
        db.add(row)
    return row
