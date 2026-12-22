from pydantic import BaseModel


class AiStatus(BaseModel):
    available: bool  # the server owner has set it up (switched on, with a key)
    enabled: bool  # this person has switched AI answers on for their own account
    provider: str
    model: str | None  # None while it is not available
    daily_limit: int
    used_today: int


class AiSettingsUpdate(BaseModel):
    enabled: bool
