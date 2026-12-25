import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.user import UserRole

# One simple pattern; pydantic's EmailStr would need a new package (email-validator).
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# The colours the interface has an accent for (frontend components/ui/accents.ts); an avatar can wear any of them.
AVATAR_COLOURS = ("leaf", "sky", "violet", "rose", "amber", "teal", "stone")


def clean_name(value: str) -> str:
    name = " ".join(value.split())
    if not name:
        raise ValueError("Enter a name.")
    return name


def clean_email(value: str) -> str:
    email = value.strip().lower()
    if len(email) > 254 or not EMAIL_PATTERN.match(email):
        raise ValueError("Enter a valid email address.")
    return email


class RegisterRequest(BaseModel):
    email: str
    display_name: str = Field(min_length=1, max_length=80)
    password: str

    @field_validator("email")
    @classmethod
    def _email(cls, value: str) -> str:
        return clean_email(value)

    @field_validator("display_name")
    @classmethod
    def _name(cls, value: str) -> str:
        return clean_name(value)


class UpdateProfileRequest(BaseModel):
    """The only things a user may change about themselves here. Any other field in the body (role, email) is ignored."""

    display_name: str | None = Field(default=None, min_length=1, max_length=80)
    avatar_colour: str | None = None

    @field_validator("display_name")
    @classmethod
    def _name(cls, value: str | None) -> str | None:
        return None if value is None else clean_name(value)

    @field_validator("avatar_colour")
    @classmethod
    def _colour(cls, value: str | None) -> str | None:
        if value is not None and value not in AVATAR_COLOURS:
            raise ValueError(f"Pick one of: {', '.join(AVATAR_COLOURS)}.")
        return value


# Far above anything real; they stop a stranger making the server chew on megabytes. New passwords are held to 128.
MAX_EMAIL_IN = 320
MAX_PASSWORD_IN = 1024


class LoginRequest(BaseModel):
    email: str = Field(max_length=MAX_EMAIL_IN)
    password: str = Field(max_length=MAX_PASSWORD_IN)

    @field_validator("email")
    @classmethod
    def _email(cls, value: str) -> str:
        return value.strip().lower()  # a malformed email is simply "no such account", not a different error


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(max_length=MAX_PASSWORD_IN)
    new_password: str = Field(max_length=MAX_PASSWORD_IN)


class UserPublic(BaseModel):
    """What the app may know about a user. Never the hash, the failure count or the lock time."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    display_name: str
    role: UserRole
    avatar_colour: str
    created_at: datetime


class LogoutAllResponse(BaseModel):
    ended: int
