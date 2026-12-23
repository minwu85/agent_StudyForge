from pydantic import BaseModel, Field


class StudyChatRequest(BaseModel):
    # Bounded (0.22.0): the question and the passages can be sent to a paid model.
    question: str = Field(min_length=1, max_length=2000)
    course_id: int
    top_k: int = Field(default=4, ge=1, le=10)


class SourceExcerpt(BaseModel):
    document_id: int
    document_filename: str
    page_number: int | None
    similarity: float
    excerpt: str


class StudyChatResponse(BaseModel):
    question: str
    answer: str
    model: str
    used_llm: bool  # true only when a language model wrote `answer`
    notice: str | None  # one plain sentence about why it did not, or what was left out
    level_name: str | None  # the level a model was asked to write for, if it wrote and the person has one
    sources: list[SourceExcerpt]
    prompt: str
