from datetime import datetime, timezone

from pydantic import BaseModel, ConfigDict, Field, field_validator


class MessagePublic(BaseModel):
    id: int
    kind: str
    title: str
    body: str
    link: str
    created_at: datetime
    read: bool

    @field_validator("created_at")
    @classmethod
    def _utc(cls, value: datetime) -> datetime:
        # Stored as UTC without saying so. Said here, or the browser would read it as its own local time.
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


class MessageList(BaseModel):
    unread: int
    items: list[MessagePublic]


class UnreadCount(BaseModel):
    unread: int


class ReadAllRequest(BaseModel):
    up_to: int = Field(ge=0)  # the newest message the page showed; anything later stays unread


class MessageSettings(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    goal: bool
    mistakes: bool
    level: bool


class MessageSettingsUpdate(BaseModel):
    """Only the switches that are sent change, so two quick changes cannot undo each other."""

    goal: bool | None = None
    mistakes: bool | None = None
    level: bool | None = None
