from pydantic import BaseModel, ConfigDict

from app.models.question import AnswerOption, Difficulty


class QuestionPublic(BaseModel):
    """Question shape shown to a student while a quiz is in progress (no answer/explanation)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    topic: str
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    difficulty: Difficulty


class QuestionWithAnswer(QuestionPublic):
    correct_answer: AnswerOption
    explanation: str
    source_document_id: int | None = None


class TopicSummary(BaseModel):
    topic: str
    question_count: int
    difficulties: list[Difficulty]


class WeekRef(BaseModel):
    id: int
    week_number: int
    title: str


class DifficultyCounts(BaseModel):
    easy: int = 0
    medium: int = 0
    hard: int = 0


class TopicOverview(BaseModel):
    """What one topic holds: how many questions, at which difficulties, in which weeks, and what they look like."""

    topic: str
    question_count: int
    by_difficulty: DifficultyCounts
    weeks: list[WeekRef]
    # Questions generated from an uploaded document (the rest came with the built-in bank).
    from_documents: int
    # The question text of a few questions (never their answers), so a student can see what is asked.
    samples: list[str]
