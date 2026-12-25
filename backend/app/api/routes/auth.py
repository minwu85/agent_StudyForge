from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db, get_session_context
from app.api.limits import client_address, per_address
from app.config import settings
from app.models.user import User, UserSession
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    LogoutAllResponse,
    RegisterRequest,
    UpdateProfileRequest,
    UserPublic,
)
from app.security.rate_limit import REGISTER, SIGN_IN
from app.services import auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _set_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=settings.session_days * 24 * 3600,
        httponly=True,  # script on the page cannot read it
        samesite="lax",  # not sent with a form posted from another site
        secure=settings.session_cookie_secure,
        path="/",
    )


def _clear_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.session_cookie_name, path="/", httponly=True, samesite="lax", secure=settings.session_cookie_secure
    )


@router.post("/register", response_model=UserPublic, status_code=201, dependencies=[Depends(per_address(REGISTER))])
def register(request: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    user = auth_service.register(db, request)
    _set_cookie(response, auth_service.create_session(db, user))
    return user


@router.post("/login", response_model=UserPublic, dependencies=[Depends(per_address(SIGN_IN))])
def login(request: LoginRequest, http: Request, response: Response, db: Session = Depends(get_db)):
    user = auth_service.authenticate(db, request.email, request.password, client_address(http))
    _set_cookie(response, auth_service.create_session(db, user))
    return user


@router.post("/logout", status_code=204)
def logout(
    response: Response,
    context: tuple[User, UserSession] = Depends(get_session_context),
    db: Session = Depends(get_db),
):
    auth_service.end_session(db, context[1])
    _clear_cookie(response)


@router.post("/logout-all", response_model=LogoutAllResponse)
def logout_all(
    response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    ended = auth_service.end_all_sessions(db, user)
    _clear_cookie(response)
    return LogoutAllResponse(ended=ended)


@router.get("/me", response_model=UserPublic)
def me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserPublic)
def update_me(request: UpdateProfileRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return auth_service.update_profile(db, user, request)


@router.post("/change-password", status_code=204)
def change_password(
    request: ChangePasswordRequest,
    context: tuple[User, UserSession] = Depends(get_session_context),
    db: Session = Depends(get_db),
):
    auth_service.change_password(db, context[0], context[1], request.current_password, request.new_password)
