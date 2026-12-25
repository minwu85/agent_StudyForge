"""Messages for one person: a goal reached, mistakes waiting, a level gone up (0.25.0).

`dedupe_key` names what a message is about ("level:7", "goal:2026-12-25"), and it is unique per person, so handing
something in twice, or from two tabs, cannot say it twice.
"""

from datetime import datetime, timezone

from sqlalchemy import String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.connection import Base
from app.models.ownership import Owned

# messages.kind: a plain string, so a new kind needs no enum migration
MESSAGE_GOAL, MESSAGE_MISTAKES, MESSAGE_LEVEL = "goal", "mistakes", "level"


class Message(Owned, Base):
    __tablename__ = "messages"
    __table_args__ = (UniqueConstraint("user_id", "dedupe_key", name="uq_messages_user_key"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(12))
    dedupe_key: Mapped[str] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(String(300))
    link: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))
    read_at: Mapped[datetime | None] = mapped_column(nullable=True)
