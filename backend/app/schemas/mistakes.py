from datetime import datetime

from pydantic import BaseModel, Field

from app.models.question import AnswerOption
from app.schemas.question import QuestionWithAnswer


class OpenMistake(BaseModel):
    """A question the student's most recent attempt got wrong."""

    question: QuestionWithAnswer
    times_wrong: int
    last_selected_answer: AnswerOption | None  # None means the question was left unanswered
    last_wrong_at: datetime | None


class TopicCount(BaseModel):
    topic: str
    count: int


class OpenMistakesResponse(BaseModel):
    total: int  # open mistakes across every topic, whatever the filter
    topics: list[TopicCount]  # counts per topic, also unaffected by the filter, so filter chips stay put
    items: list[OpenMistake]  # only the filtered ones, most recently missed first


class PracticeMistakesRequest(BaseModel):
    topic: str | None = Field(default=None, max_length=120)
    question_count: int = Field(default=10, ge=1, le=50)
    time_limit_minutes: int | None = Field(default=None, ge=1, le=300)
