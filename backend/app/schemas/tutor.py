from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.question import AnswerOption, Difficulty
from app.models.tutor import TutorSessionStatus


class TutorSessionCreateRequest(BaseModel):
    course_id: int
    week_ids: list[int] | None = Field(default=None, max_length=100)
    topic: str | None = Field(default=None, max_length=120)


class TutorTurnPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    turn_order: int
    explanation: str
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    difficulty_at_time: Difficulty
    document_filename: str
    page_number: int | None
    student_answer: AnswerOption | None
    is_correct: bool | None
    hint_used: bool
    source_passage: str | None  # set when a model wrote `explanation`


class TutorSessionPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    course_id: int
    topic: str | None
    difficulty: Difficulty
    correct_streak: int
    incorrect_streak: int
    questions_asked: int
    questions_correct: int
    status: TutorSessionStatus
    created_at: datetime
    turns: list[TutorTurnPublic]
    notice: str | None = None  # why the newest turn was not written by the model, when it should have been


class TutorAnswerRequest(BaseModel):
    selected_answer: AnswerOption


class TutorAnswerResponse(BaseModel):
    is_correct: bool
    correct_answer: AnswerOption
    previous_difficulty: Difficulty
    new_difficulty: Difficulty
    difficulty_changed: bool
    session: TutorSessionPublic


class TutorHintResponse(BaseModel):
    hint: str
