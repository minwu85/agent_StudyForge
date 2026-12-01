from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class EvaluationRunRequest(BaseModel):
    course_id: int
    sample_size: int = Field(default=20, ge=1, le=100)


class EvaluationMetricPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    value: float
    detail: str | None


class EvaluationRunPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    course_id: int
    sample_size: int
    created_at: datetime
    metrics: list[EvaluationMetricPublic]
