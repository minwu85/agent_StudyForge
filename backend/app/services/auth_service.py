"""Accounts: registering, signing in, sessions and changing a password (0.19.0).

Messages here are shown to the user, so they are plain words. Two choices to keep in mind:
- An unknown email and a wrong password give the same answer, and an unknown email still costs one hash, so neither the
  words nor the time say which accounts exist.
- A session token is random and only its SHA-256 is stored; the token itself exists only in the user's cookie."""

import hashlib
import math
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.models.user import User, UserRole, UserSession
from app.repositories import ownership_repository, user_repository
from app.schemas.auth import RegisterRequest, UpdateProfileRequest
from app.security import events
from app.security.rate_limit import PASSWORD_FAILED, SIGN_IN_FAILED, limiter, wait_message
from app.services import password_service

INVALID_LOGIN = "Incorrect email or password."
ACCOUNT_OFF = "This account has been turned off. Ask the owner to turn it back on."
REGISTRATION_OFF = "New accounts are turned off on this server. Ask the owner."
_dummy_hash: str | None = None


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(value: datetime) -> datetime:
    """SQLite hands datetimes back without a time zone; they were stored as UTC."""
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _spend_a_hash(password: str) -> None:
    """Does the work of one password check, for an email that has no account."""
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = password_service.hash_password(secrets.token_urlsafe(16))
    password_service.verify_password(password, _dummy_hash)


def _hold_back(rule, key: str, **who: object) -> None:
    """429 once `key` has failed as often as the rule allows."""
    wait = limiter.wait(rule, key)
    if wait:
        events.record("rate_limited", reason=rule.name, **who)
        raise HTTPException(
            status_code=429, detail=f"Too many failed attempts. {wait_message(wait)}", headers={"Retry-After": str(wait)}
        )


def register(db: Session, request: RegisterRequest) -> User:
    if not settings.allow_registration and user_repository.count_users(db) > 0:
        raise HTTPException(status_code=403, detail=REGISTRATION_OFF)
    try:
        password_service.check_new_password(request.password, request.email, request.display_name)
    except password_service.PasswordRejected as problem:
        raise HTTPException(status_code=422, detail=str(problem))
    if user_repository.get_by_email(db, request.email):
        raise HTTPException(status_code=409, detail="An account with that email already exists.")
    role = UserRole.ADMIN if user_repository.count_users(db) == 0 else UserRole.USER
    user = User(
        email=request.email,
        display_name=request.display_name,
        password_hash=password_service.hash_password(request.password),
        role=role,
        avatar_colour="leaf",
        last_login_at=utcnow(),  # registering signs the person in, so this is their first sign-in (the owner's list shows it)
    )
    user_repository.add_user(db, user)
    if role == UserRole.ADMIN:
        db.flush()  # the new account needs its id before it can adopt the rows that existed before accounts
        ownership_repository.claim_unowned(db, user.id)
    try:
        db.commit()
    except IntegrityError:  # two people registering the same email at the same moment
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with that email already exists.")
    events.record("registered", user=user.id, role=user.role.value)
    return user


def _note_failure(db: Session, user: User) -> None:
    user.failed_login_attempts += 1
    if user.failed_login_attempts >= settings.login_max_failures:
        user.locked_until = utcnow() + timedelta(minutes=settings.login_lock_minutes)
        user.failed_login_attempts = 0
        events.record("account_locked", user=user.id)
    db.commit()


def _refuse_if_locked(user: User) -> None:
    if user.locked_until is not None:
        remaining = (as_utc(user.locked_until) - utcnow()).total_seconds()
        if remaining > 0:
            minutes = math.ceil(remaining / 60)
            raise HTTPException(
                status_code=429,
                detail=f"Too many failed attempts. Try again in {minutes} minute{'' if minutes == 1 else 's'}.",
            )


def authenticate(db: Session, email: str, password: str, address: str) -> User:
    # Held per address and email, known or not, so this cannot be used to find out which accounts exist.
    attempts = f"{address} {email}"
    _hold_back(SIGN_IN_FAILED, attempts, ip=address)
    user = user_repository.get_by_email(db, email)
    if user is None:
        _spend_a_hash(password)
        limiter.add(SIGN_IN_FAILED, attempts)
        events.record("sign_in_failed", user="unknown", ip=address)
        raise HTTPException(status_code=401, detail=INVALID_LOGIN)
    _refuse_if_locked(user)  # while locked even the right password is not checked
    if not password_service.verify_password(password, user.password_hash):
        limiter.add(SIGN_IN_FAILED, attempts)
        events.record("sign_in_failed", user=user.id, ip=address)
        _note_failure(db, user)
        raise HTTPException(status_code=401, detail=INVALID_LOGIN)
    limiter.forget(SIGN_IN_FAILED, attempts)
    if password_service.needs_rehash(user.password_hash):
        user.password_hash = password_service.hash_password(password)
    if not user.is_active:
        # Said only after the right password, so a stranger cannot use this to find out which accounts exist.
        raise HTTPException(status_code=403, detail=ACCOUNT_OFF)
    user.failed_login_attempts = 0
    user.locked_until = None
    user.last_login_at = utcnow()
    db.commit()
    return user


def create_session(db: Session, user: User) -> str:
    """Starts a session and returns the token for the cookie (the only place the token ever exists)."""
    now = utcnow()
    user_repository.delete_expired_sessions(db, now)
    token = secrets.token_urlsafe(32)
    user_repository.add_session(
        db,
        UserSession(user_id=user.id, token_hash=hash_token(token), expires_at=now + timedelta(days=settings.session_days)),
    )
    user_repository.keep_newest_sessions(db, user.id, settings.max_sessions_per_user)
    db.commit()
    return token


def resolve_session(db: Session, token: str | None) -> tuple[User, UserSession] | None:
    """The user and session a cookie token belongs to, or None when it is unknown or has expired."""
    if not token:
        return None
    session = user_repository.get_session(db, hash_token(token))
    if session is None:
        return None
    if as_utc(session.expires_at) <= utcnow():
        user_repository.delete_session(db, session)
        db.commit()
        return None
    if not session.user.is_active:  # a switched-off account's sessions end when it is switched off; this is the second lock
        return None
    return session.user, session


def end_session(db: Session, session: UserSession) -> None:
    user_repository.delete_session(db, session)
    db.commit()


def end_all_sessions(db: Session, user: User) -> int:
    ended = user_repository.delete_sessions_of(db, user.id)
    db.commit()
    events.record("signed_out_everywhere", user=user.id, sessions=ended)
    return ended


def update_profile(db: Session, user: User, request: UpdateProfileRequest) -> User:
    if request.display_name is not None:
        user.display_name = request.display_name
    if request.avatar_colour is not None:
        user.avatar_colour = request.avatar_colour
    db.commit()
    return user


def change_password(db: Session, user: User, session: UserSession, current: str, new: str) -> None:
    _hold_back(PASSWORD_FAILED, str(user.id), user=user.id)  # a taken-over session must not guess the password
    _refuse_if_locked(user)
    if not password_service.verify_password(current, user.password_hash):
        limiter.add(PASSWORD_FAILED, str(user.id))
        _note_failure(db, user)
        raise HTTPException(status_code=400, detail="Your current password is incorrect.")
    try:
        password_service.check_new_password(new, user.email, user.display_name)
    except password_service.PasswordRejected as problem:
        raise HTTPException(status_code=422, detail=str(problem))
    if new == current:
        raise HTTPException(status_code=422, detail="Choose a password different from the current one.")
    user.password_hash = password_service.hash_password(new)
    user.failed_login_attempts = 0
    user.locked_until = None
    user_repository.delete_sessions_of(db, user.id, keep_token_hash=session.token_hash)
    db.commit()
    events.record("password_changed", user=user.id)
