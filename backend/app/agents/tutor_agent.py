"""Tutor Agent (roadmap section 5.3): explain -> question -> evaluate -> hint -> next question,
adjusting difficulty from the student's recent accuracy (roadmap section 9, Adaptive Learning).

Reuses the Quiz Agent's chunk selection. With AI answers on (0.22.1) the language model explains the passage at the
person's level and writes the question and hint; the passage itself is kept beside it. Otherwise, and whenever the model
does not deliver, a turn is the passage as it stands followed by a fill-in-the-gap question. Marking an answer is a plain
equality check either way.
"""

from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.agents import question_writer
from app.agents.evaluation_agent import evaluate_generated_question
from app.agents.quiz_agent import _build_cloze_question, _candidate_terms, _select_chunks
from app.llm.client import LlmError
from app.models.question import Difficulty
from app.services import ai_service

_DIFFICULTY_ORDER = [Difficulty.EASY, Difficulty.MEDIUM, Difficulty.HARD]
STREAK_THRESHOLD = 2


@dataclass
class GeneratedTurn:
    explanation: str
    question_text: str
    options: list[str]
    correct_answer: str
    document_filename: str
    page_number: int | None
    chunk_id: int
    hint: str | None = None
    source_passage: str | None = None  # set when a model wrote the explanation: the passage it explained
    notice: str | None = None


def generate_turn(
    db: Session,
    user_id: int,
    course_id: int,
    week_ids: list[int] | None,
    exclude_chunk_ids: list[int],
    difficulty: Difficulty = Difficulty.MEDIUM,
    level: int | None = None,
) -> GeneratedTurn | None:
    """Picks the next unused chunk and builds an explanation + check question from it."""
    chunks = [c for c in _select_chunks(db, user_id, course_id, week_ids) if c.id not in exclude_chunk_ids]
    term_pool = list(dict.fromkeys(term for chunk in chunks for term in _candidate_terms(chunk.content)))

    notice = None
    if chunks and ai_service.unavailable_reason(db, user_id) is None:
        chunk = chunks[0]
        try:
            written = question_writer.write_turn(db, user_id, chunk.content, difficulty, level)
        except (LlmError, ai_service.DailyLimitReached) as error:
            notice = f"{ai_service.reason_for(error)} This question was made on this server instead."
        else:
            return GeneratedTurn(
                explanation=written.explanation,
                question_text=written.question,
                options=written.options,
                correct_answer=written.options[written.correct_index],
                document_filename=chunk.document.filename,
                page_number=chunk.page_number,
                chunk_id=chunk.id,
                hint=written.hint,
                source_passage=chunk.content,
            )

    for chunk in chunks:
        built = _build_cloze_question(chunk, term_pool, difficulty)
        if built is None:
            continue
        question_text, options, answer = built
        evaluation = evaluate_generated_question(question_text, options, answer)
        if not evaluation.is_valid:
            continue
        return GeneratedTurn(
            explanation=chunk.content,
            question_text=question_text,
            options=options,
            correct_answer=answer,
            document_filename=chunk.document.filename,
            page_number=chunk.page_number,
            chunk_id=chunk.id,
            notice=notice,
        )

    return None


def adapt_difficulty(current: Difficulty, correct_streak: int, incorrect_streak: int) -> Difficulty:
    """Roadmap section 9's adaptive rule: N-in-a-row correct steps difficulty up, N-in-a-row
    incorrect steps it down. Capped at the easy/hard ends of the scale."""
    index = _DIFFICULTY_ORDER.index(current)
    if correct_streak >= STREAK_THRESHOLD and index < len(_DIFFICULTY_ORDER) - 1:
        return _DIFFICULTY_ORDER[index + 1]
    if incorrect_streak >= STREAK_THRESHOLD and index > 0:
        return _DIFFICULTY_ORDER[index - 1]
    return current


def build_hint(answer: str) -> str:
    """Masks all but the first and last letter, e.g. "heap" -> "h__p"."""
    if len(answer) <= 2:
        return answer[0] + "_" * (len(answer) - 1)
    return answer[0] + "_" * (len(answer) - 2) + answer[-1]
