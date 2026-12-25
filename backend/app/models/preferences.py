from datetime import datetime, timezone

from sqlalchemy import JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.connection import Base
from app.models.ownership import Owned


class UserPreferences(Owned, Base):
    """One row per person: how they arranged Home (0.24.0). No row means the defaults."""

    __tablename__ = "user_preferences"
    __table_args__ = (UniqueConstraint("user_id", name="uq_user_preferences_user"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    welcome_note: Mapped[str | None] = mapped_column(String(280), nullable=True)
    dashboard_widgets: Mapped[list | None] = mapped_column(JSON, nullable=True)  # [{"id": ..., "visible": ...}], in order
    updated_at: Mapped[datetime] = mapped_column(
        default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc)
    )
