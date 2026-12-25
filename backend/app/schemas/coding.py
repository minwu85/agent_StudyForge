from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.models.question import Difficulty


class ExamplePublic(BaseModel):
    args: list[Any]
    expected: Any


class CodingQuestionSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    difficulty: Difficulty
    function_name: str


class CodingQuestionPublic(CodingQuestionSummary):
    prompt: str
    starter_code: str
    examples: list[ExamplePublic]  # the visible test cases only; hidden ones are never sent


class CodeSubmitRequest(BaseModel):
    code: str = Field(min_length=1, max_length=20_000)


class CaseResultPublic(BaseModel):
    index: int
    visible: bool
    ok: bool
    ran: bool = True  # False if the case never executed, so the page can say so instead of "returned null"
    # for hidden cases these stay None, so inputs and expected values are never revealed
    args: list[Any] | None = None
    expected: Any | None = None
    got: Any | None = None
    error: str | None = None


class CodeSubmissionPublic(BaseModel):
    id: int
    status: str
    passed: int
    total: int
    feedback: str
    duration_ms: int
    cases: list[CaseResultPublic]
    stdout: str
    stderr: str
    timed_out: bool
    created_at: datetime


class SubmissionHistoryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    passed: int
    total: int
    feedback: str
    duration_ms: int
    created_at: datetime


class CodingStatus(BaseModel):
    enabled: bool
    allowed: bool  # whether this account may run code: owners only
