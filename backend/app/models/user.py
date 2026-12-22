import enum
from datetime import datetime, timezone

from sqlalchemy import Boolean, Enum, ForeignKey, Integer, String, false, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.connection import Base


class UserRole(str, enum.Enum):
    USER = "user"
    ADMIN = "admin"


class User(Base):
    """A person with an account. The first account created is the admin (used from 1.1.0)."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)  # always stored trimmed and lower-case
    display_name: Mapped[str] = mapped_column(String(80))
    password_hash: Mapped[str] = mapped_column(String(255))  # "scrypt$N$r$p$salt$hash", never the password
    role: Mapped[UserRole] = mapped_column(Enum(UserRole), default=UserRole.USER)
    avatar_colour: Mapped[str] = mapped_column(String(20), default="leaf")
    # An owner can switch an account off: it cannot sign in and its sessions end (0.20.5).
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    # The person's own switch for AI answers (0.22.0): off until they turn it on, because it sends their document text away.
    ai_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    failed_login_attempts: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(nullable=True)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))
    last_login_at: Mapped[datetime | None] = mapped_column(nullable=True)

    sessions: Mapped[list["UserSession"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class UserSession(Base):
    """One signed-in browser. Only the SHA-256 of the token is stored, so a copy of the database cannot be used to sign in."""

    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))
    expires_at: Mapped[datetime]

    user: Mapped["User"] = relationship(back_populates="sessions")
