from datetime import datetime

from pydantic import BaseModel, Field

from app.models.question import AnswerOption
from app.schemas.question import QuestionPublic


class LevelInfo(BaseModel):
    level: int
    name: str
    from_rating: int


class TopicSkill(BaseModel):
    topic: str
    level: int
    level_name: str
    rating: int
    answers: int
    rated: bool  # false until there is an answer, a placement or a hand-chosen level for this topic
    source: str | None  # practice, placement or manual
    progress: float  # 0 to 1 through the current level's band
    suggested_level: int | None  # a lower level the person may accept; never applied by the app
    suggested_name: str | None


class OverallSkill(BaseModel):
    level: int | None
    name: str | None
    starting_level: int | None
    rated_topics: int


class PlacementStatus(BaseModel):
    status: str  # not_started, skipped, completed
    run_id: int | None  # an unfinished placement quiz the person can carry on with


class SkillEventPublic(BaseModel):
    id: int
    topic: str
    from_level: int
    to_level: int
    to_name: str
    created_at: datetime


class SkillsResponse(BaseModel):
    overall: OverallSkill
    placement: PlacementStatus
    topics: list[TopicSkill]
    events: list[SkillEventPublic]
    levels: list[LevelInfo]


class SetLevelRequest(BaseModel):
    level: int = Field(ge=1, le=5)


class SeenResponse(BaseModel):
    marked: int


class PlacementAnswerRequest(BaseModel):
    question_id: int
    selected_answer: AnswerOption


class PlacementTopicResult(BaseModel):
    topic: str
    answered: int
    correct: int


class PlacementResult(BaseModel):
    level: int
    level_name: str
    estimate: int
    answered: int
    correct: int
    topics: list[PlacementTopicResult]


class PlacementState(BaseModel):
    id: int
    status: str  # in_progress or completed
    answered: int
    total: int
    question: QuestionPublic | None  # the next question, without its answer; None once finished
    result: PlacementResult | None
