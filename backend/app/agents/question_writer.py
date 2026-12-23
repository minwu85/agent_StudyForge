"""Questions and tutor turns written by the language model (0.22.1), and the checks on what it sends back.

A schema asks for the right shape; nothing here assumes it got it. An item that fails a check is dropped, and a reply
with nothing usable is an error like any other, so the caller falls back to fill-in-the-gap questions.
"""

import json
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.agents.evaluation_agent import evaluate_written_question
from app.config import settings
from app.llm.client import LlmError
from app.models.question import Difficulty
from app.prompts import question_prompts as prompts
from app.services import ai_service


@dataclass
class WrittenQuestion:
    passage_index: int  # 0-based, into the passages that were sent
    question: str
    options: list[str]
    correct_index: int
    explanation: str


@dataclass
class WrittenBatch:
    questions: list[WrittenQuestion]
    model: str


@dataclass
class WrittenTurn:
    explanation: str
    question: str
    options: list[str]
    correct_index: int
    hint: str | None
    model: str


def _load(text: str) -> dict:
    try:
        data = json.loads(text)
    except ValueError:  # cut off at the output limit, or not JSON at all
        raise LlmError(LlmError.BAD_RESPONSE) from None
    if not isinstance(data, dict):
        raise LlmError(LlmError.BAD_RESPONSE)
    return data


def _choice(item: dict) -> tuple[str, list[str], int] | None:
    """The question, its four options and the right one, or None when they would not make a fair question."""
    question, options, index = item.get("question"), item.get("options"), item.get("correct_index")
    if not isinstance(question, str) or not isinstance(options, list) or not all(isinstance(o, str) for o in options):
        return None
    options = [o.strip() for o in options]
    if type(index) is not int or not 0 <= index < len(options):
        return None
    if not evaluate_written_question(question, options, options[index]).is_valid:
        return None
    return question.strip(), options, index


def parse_batch(text: str, passage_count: int, wanted: int) -> list[WrittenQuestion]:
    items = _load(text).get("questions")
    questions: list[WrittenQuestion] = []
    seen: set[str] = set()
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        passage, choice = item.get("passage"), _choice(item)
        if choice is None or type(passage) is not int or not 1 <= passage <= passage_count:
            continue
        question, options, index = choice
        if question.lower() in seen:
            continue
        seen.add(question.lower())
        explanation = item.get("explanation")
        questions.append(WrittenQuestion(passage - 1, question, options, index, explanation.strip() if isinstance(explanation, str) else ""))
    if not questions:
        raise LlmError(LlmError.BAD_RESPONSE)
    return questions[:wanted]


def parse_turn(text: str, model: str) -> WrittenTurn:
    data = _load(text)
    choice = _choice(data)
    explanation = data.get("explanation")
    if choice is None or not isinstance(explanation, str) or not explanation.strip():
        raise LlmError(LlmError.BAD_RESPONSE)
    question, options, index = choice
    hint = data.get("hint")
    hint = hint.strip() if isinstance(hint, str) else ""
    if options[index].lower() in hint.lower():  # it gives the answer away
        hint = ""
    return WrittenTurn(explanation.strip(), question, options, index, hint or None, model)


def write_questions(db: Session, user_id: int, passages: list, count: int, difficulty: Difficulty, level: int | None) -> WrittenBatch:
    """`passages` are anything with `.content`; only those that fit the context limit are sent."""
    sent = ai_service.passages_that_fit(passages, settings.llm_max_context_chars)
    message = prompts.build_question_message([p.content for p in sent], count, difficulty, level)
    result = ai_service.call_model(db, user_id, prompts.QUESTION_SYSTEM_PROMPT, message, prompts.QUESTION_SCHEMA)
    return WrittenBatch(parse_batch(result.text, len(sent), count), result.model)


def write_turn(db: Session, user_id: int, passage: str, difficulty: Difficulty, level: int | None) -> WrittenTurn:
    message = prompts.build_tutor_message(passage, difficulty, level)
    result = ai_service.call_model(db, user_id, prompts.TUTOR_SYSTEM_PROMPT, message, prompts.TUTOR_SCHEMA)
    return parse_turn(result.text, result.model)
