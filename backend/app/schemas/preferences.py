from typing import Literal, get_args

from pydantic import BaseModel, Field, field_validator

# The widgets Home can show, in the standard order (frontend lib/widgets.ts names them).
WidgetId = Literal["numbers", "recent", "goal", "activity", "material", "jump"]
WIDGET_IDS: tuple[str, ...] = get_args(WidgetId)

NOTE_MAX = 280
GOAL_MIN, GOAL_MAX, GOAL_DEFAULT = 1, 10, 1  # frontend lib/dailyGoal.ts


class DailyGoal(BaseModel):
    daily_goal: int | None  # None: never chosen


class DailyGoalUpdate(BaseModel):
    daily_goal: int = Field(ge=GOAL_MIN, le=GOAL_MAX)


class WidgetSetting(BaseModel):
    id: WidgetId
    visible: bool


class DashboardPreferences(BaseModel):
    welcome_note: str | None
    widgets: list[WidgetSetting]


class DashboardPreferencesUpdate(BaseModel):
    """Both parts are required, so leaving one out cannot wipe it."""

    welcome_note: str | None
    widgets: list[WidgetSetting] = Field(max_length=len(WIDGET_IDS))

    @field_validator("welcome_note")
    @classmethod
    def _note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        note = value.replace("\r\n", "\n").strip()
        if len(note) > NOTE_MAX:
            raise ValueError(f"Keep the note to {NOTE_MAX} characters.")
        return note or None

    @field_validator("widgets")
    @classmethod
    def _once_each(cls, value: list[WidgetSetting]) -> list[WidgetSetting]:
        if len({widget.id for widget in value}) != len(value):
            raise ValueError("Each widget can appear once.")
        return value
