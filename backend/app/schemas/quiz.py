from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.question import AnswerOption, Difficulty
from app.models.quiz import QuizStatus
from app.schemas.question import QuestionPublic, QuestionWithAnswer


MAX_TITLE = 120


def clean_title(value: str | None) -> str | None:
    """Spaces collapsed; blank means "no title" (the list then falls back to the topic)."""
    if value is None:
        return None
    title = " ".join(value.split())
    return title or None


class QuizCreateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=MAX_TITLE)
    topic: str | None = Field(default=None, max_length=120)
    difficulty: Difficulty | None = None
    week_ids: list[int] | None = Field(default=None, max_length=100)
    question_count: int = Field(default=10, ge=1, le=200)
    time_limit_minutes: int | None = Field(default=None, ge=1, le=600)

    @field_validator("title")
    @classmethod
    def _title(cls, value: str | None) -> str | None:
        return clean_title(value)


class QuestionGenerationRequest(BaseModel):
    course_id: int
    week_ids: list[int] | None = None
    topic: str | None = Field(default=None, max_length=120)
    difficulty: Difficulty | None = None  # None: the difficulty that suits the person's level
    question_count: int = Field(default=5, ge=1, le=20)


class RejectedCandidatePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    document_filename: str
    page_number: int | None
    reason: str


class QuestionGenerationResponse(BaseModel):
    requested: int
    accepted: list[QuestionWithAnswer]
    rejected: list[RejectedCandidatePublic]
    difficulty: Difficulty  # what was used
    written_by: str | None  # the model, if it wrote any of them
    model_count: int
    notice: str | None


class QuizQuestionPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    question_order: int
    selected_answer: AnswerOption | None
    flagged: bool
    question: QuestionPublic


class QuizPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str | None
    topic: str | None
    difficulty: str | None
    week_ids: list[int] | None
    question_count: int
    time_limit_minutes: int | None
    status: QuizStatus
    started_at: datetime
    quiz_questions: list[QuizQuestionPublic]


class AnswerSubmission(BaseModel):
    question_id: int
    selected_answer: AnswerOption | None = None
    flagged: bool = False


class QuizSubmitRequest(BaseModel):
    answers: list[AnswerSubmission] = Field(max_length=1000)


class QuizUpdateRequest(BaseModel):
    """Only what the owner may change about a quiz. Leave a field out to leave it alone; `title: null` clears the title."""

    title: str | None = Field(default=None, max_length=MAX_TITLE)
    archived: bool | None = None

    @field_validator("title")
    @classmethod
    def _title(cls, value: str | None) -> str | None:
        return clean_title(value)


class BulkQuizRequest(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=200)
    action: Literal["archive", "restore", "delete"]


class BulkQuizResult(BaseModel):
    affected: int
    skipped: int  # not found, or not yours: the two are not told apart
