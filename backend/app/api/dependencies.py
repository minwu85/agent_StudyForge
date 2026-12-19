from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.config import settings
from app.database.connection import get_db
from app.models.user import User, UserSession
from app.services import auth_service

__all__ = ["get_db", "get_current_user", "get_session_context"]


def get_session_context(request: Request, db: Session = Depends(get_db)) -> tuple[User, UserSession]:
    """The signed-in user and their session, from the cookie; 401 when there is no valid one."""
    found = auth_service.resolve_session(db, request.cookies.get(settings.session_cookie_name))
    if found is None:
        raise HTTPException(status_code=401, detail="Please sign in.")
    return found


def get_current_user(context: tuple[User, UserSession] = Depends(get_session_context)) -> User:
    """Put this on a route to make it private. Used by /api/auth from 0.19.0 and by every private route from 0.20.0."""
    return context[0]
