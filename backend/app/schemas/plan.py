import datetime
from typing import Literal

from pydantic import BaseModel

from app.models.question import Difficulty


class PlanTask(BaseModel):
    kind: Literal["resume", "mistakes", "review", "new", "upload"]
    title: str
    reason: str  # why it is on the list, in a sentence
    link: str
    topic: str | None = None
    level_name: str | None = None
    difficulty: Difficulty | None = None  # only when the topic has questions at it


class PlanDone(BaseModel):
    topic: str
    correct: int
    answered: int


class PlanUpcoming(BaseModel):
    topic: str
    due_in_days: int  # 0: due now, but today's list was full
    score_percentage: float  # on the last day it was practised
    level_name: str | None


class PlanResponse(BaseModel):
    date: datetime.date
    has_level: bool
    tasks: list[PlanTask]
    done_today: list[PlanDone]
    upcoming: list[PlanUpcoming]
