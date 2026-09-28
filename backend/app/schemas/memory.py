from datetime import datetime

from pydantic import BaseModel

from app.models.question import AnswerOption, Difficulty


class TopicMemory(BaseModel):
    topic: str
    attempts: int
    accuracy_percentage: float
    recommended_difficulty: Difficulty


class MistakePublic(BaseModel):
    question_id: int
    question_text: str
    topic: str
    quiz_id: int
    selected_answer: AnswerOption | None
    correct_answer: AnswerOption
    created_at: datetime


class MemoryProfileResponse(BaseModel):
    weak_topics: list[TopicMemory]
    strong_topics: list[TopicMemory]
    recommendation: str | None
    recent_mistakes: list[MistakePublic]
