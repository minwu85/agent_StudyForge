from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class AgentChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    course_id: int


class AgentStepPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    step_order: int
    kind: str
    name: str
    ok: bool
    duration_ms: int
    detail: str | None


class AgentChatResponse(BaseModel):
    run_id: int
    intent: str
    agent: str
    status: str
    reply: str
    data: dict[str, Any]
    steps: list[AgentStepPublic]


class AgentRunPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    course_id: int
    message: str
    intent: str
    agent: str
    status: str
    reply: str
    duration_ms: int
    created_at: datetime
    steps: list[AgentStepPublic]


class ToolPublic(BaseModel):
    name: str
    description: str
