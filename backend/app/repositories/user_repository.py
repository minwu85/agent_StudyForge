from datetime import datetime

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models.user import User, UserRole, UserSession


def count_users(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User)) or 0


def list_users(db: Session, limit: int, offset: int) -> list[User]:
    return list(db.scalars(select(User).order_by(User.id).limit(limit).offset(offset)))


def count_active_owners(db: Session) -> int:
    statement = select(func.count()).select_from(User).where(User.role == UserRole.ADMIN, User.is_active.is_(True))
    return db.scalar(statement) or 0


def get_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email))


def get_by_id(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def add_user(db: Session, user: User) -> User:
    db.add(user)
    db.flush()  # autoflush is off, so the id and the defaults only exist after this
    return user


def add_session(db: Session, session: UserSession) -> UserSession:
    db.add(session)
    db.flush()
    return session


def get_session(db: Session, token_hash: str) -> UserSession | None:
    return db.scalar(select(UserSession).where(UserSession.token_hash == token_hash))


def delete_session(db: Session, session: UserSession) -> None:
    db.delete(session)


def delete_sessions_of(db: Session, user_id: int, keep_token_hash: str | None = None) -> int:
    """Ends every session of a user, except the one whose hash is given. Returns how many were ended."""
    statement = delete(UserSession).where(UserSession.user_id == user_id)
    if keep_token_hash is not None:
        statement = statement.where(UserSession.token_hash != keep_token_hash)
    return db.execute(statement).rowcount or 0


def keep_newest_sessions(db: Session, user_id: int, keep: int) -> None:
    """Ends the oldest sessions of a user beyond `keep`."""
    older = select(UserSession.id).where(UserSession.user_id == user_id).order_by(UserSession.id.desc()).offset(keep)
    ids = list(db.scalars(older))
    if ids:
        db.execute(delete(UserSession).where(UserSession.id.in_(ids)))


def delete_expired_sessions(db: Session, now: datetime) -> int:
    return db.execute(delete(UserSession).where(UserSession.expires_at < now)).rowcount or 0
