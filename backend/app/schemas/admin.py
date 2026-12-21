"""What an owner may see and change about other accounts (0.20.5). Account facts only: never a person's quizzes,
documents or answers, and never the password hash, the failure count or the lock time."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.user import UserRole


class AdminUserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    display_name: str
    role: UserRole
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None


class AdminUserList(BaseModel):
    total: int
    items: list[AdminUserPublic]


class AdminUserUpdate(BaseModel):
    """A field left out (or null) is left alone, so the same body twice changes nothing the second time."""

    role: UserRole | None = None
    is_active: bool | None = None
