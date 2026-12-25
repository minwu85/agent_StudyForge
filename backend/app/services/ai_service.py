"""When a language model may be used, what it is sent, and what happens when it cannot answer (0.22.0).

Two switches, both needed: the server owner's (`LLM_ENABLED` and `ANTHROPIC_API_KEY`) and the person's own, because it is
their document text that leaves the machine. Every way of not getting an answer ends in the same place: the closest passage
from the person's material and one plain sentence saying why. Never an error page, and nothing secret or private is logged.
"""

import logging
from dataclasses import dataclass
from datetime import date, datetime, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.llm.anthropic_client import AnthropicClient
from app.llm.client import LlmError, LlmResult
from app.models.user import User
from app.prompts.study_prompts import build_study_user_message, study_system_prompt
from app.rag import generation
from app.rag.retriever import RetrievedChunk
from app.repositories import llm_usage_repository
from app.schemas.ai import AiStatus
from app.services import skill_service

logger = logging.getLogger(__name__)

PROVIDER = "Anthropic"

# Tests put a fake transport here. None means the real network.
transport: httpx.BaseTransport | None = None

NOT_SET_UP = "AI answers are not set up on this server, so this is the closest passage from your material."
NOT_SWITCHED_ON = "AI answers are off for your account. You can turn them on in Settings."


class DailyLimitReached(Exception):
    def __init__(self, limit: int, everyone: bool = False):
        who = "The server has used today's AI requests for everyone" if everyone else f"You have used today's {limit} AI requests"
        super().__init__(f"{who}. They come back tomorrow (UTC).")


@dataclass(frozen=True)
class Answer:
    text: str
    model: str
    used_llm: bool
    notice: str | None
    sent: list[RetrievedChunk]  # the passages that were (or would be) sent to the model
    system: str  # the instructions that were (or would be) sent with them
    level: int | None  # the person's level those instructions were written for


def _today() -> date:
    return datetime.now(timezone.utc).date()


def _api_key() -> str:
    return settings.anthropic_api_key.get_secret_value().strip()


def server_available() -> bool:
    return settings.llm_enabled and bool(_api_key())


def status(db: Session, user: User) -> AiStatus:
    available = server_available()
    return AiStatus(
        available=available,
        enabled=user.ai_enabled,
        provider=PROVIDER,
        model=settings.llm_model if available else None,
        daily_limit=settings.llm_daily_limit_per_user,
        used_today=llm_usage_repository.used(db, user.id, _today()),
    )


def set_enabled(db: Session, user: User, enabled: bool) -> AiStatus:
    # Switching off is always allowed. Switching on needs something to switch on, so the person decides knowing it is real.
    if enabled and not server_available():
        raise HTTPException(status_code=409, detail="AI answers are not set up on this server.")
    user.ai_enabled = enabled
    db.commit()
    return status(db, user)


def passages_that_fit(chunks: list[RetrievedChunk], max_chars: int) -> list[RetrievedChunk]:
    """The best passages, whole, up to the limit. The first is always kept; none is ever cut in the middle."""
    fitted: list[RetrievedChunk] = []
    total = 0
    for chunk in chunks:
        total += len(chunk.content)
        if fitted and total > max_chars:
            break
        fitted.append(chunk)
    return fitted


def reason_for(error: LlmError | DailyLimitReached) -> str:
    """One plain sentence saying why the model gave nothing."""
    if isinstance(error, DailyLimitReached):
        return str(error)
    if error.reason == LlmError.TIMEOUT:
        return "The AI service took too long to answer."
    if error.reason == LlmError.NETWORK:
        return "The AI service could not be reached."
    if error.reason == LlmError.REFUSED:
        return "The AI service declined to answer."
    if error.reason == LlmError.BAD_KEY or error.status in (401, 403):
        return "The server's AI key was not accepted."
    if error.status == 429:
        return "The AI service is busy right now."
    return "The AI service could not answer."


def unavailable_reason(db: Session, user_id: int) -> str | None:
    """Why the model may not be used for this person at all, or None when it may."""
    if not server_available():  # asked first: when there is no model the database is not touched
        return NOT_SET_UP
    user = db.get(User, user_id)
    if user is None or not user.ai_enabled:
        return NOT_SWITCHED_ON
    return None


def call_model(db: Session, user_id: int, system: str, message: str, schema: dict | None = None) -> LlmResult:
    """The only way anything is sent to a model: checks both switches, counts the request, records the tokens.

    Raises DailyLimitReached or LlmError. Commits, so nothing unfinished should be pending in `db`.
    """
    if unavailable_reason(db, user_id):
        raise PermissionError("The language model is not switched on for this person.")

    day = _today()
    limit = settings.llm_daily_limit_per_user
    allowed = llm_usage_repository.reserve(db, user_id, day, limit, total=settings.llm_daily_limit_total)
    db.commit()  # counted before the call, and no transaction stays open while it runs
    if not allowed:
        raise DailyLimitReached(limit, everyone=llm_usage_repository.used(db, user_id, day) < limit)

    client = AnthropicClient(
        api_key=_api_key(),
        model=settings.llm_model,
        max_output_tokens=settings.llm_max_output_tokens,
        effort=settings.llm_effort,
        timeout_seconds=settings.llm_timeout_seconds,
        transport=transport,
    )
    try:
        result = client.complete(system, message, schema)
    except LlmError as error:
        logger.warning("The language model gave no answer: %s", error)
        llm_usage_repository.add_tokens(db, user_id, day, error.input_tokens, error.output_tokens)
        db.commit()
        raise

    llm_usage_repository.add_tokens(db, user_id, day, result.input_tokens, result.output_tokens)
    db.commit()
    return result


def answer(db: Session, user_id: int, question: str, chunks: list[RetrievedChunk]) -> Answer:
    sent = passages_that_fit(chunks, settings.llm_max_context_chars)
    level = skill_service.level_for(db, user_id) if chunks else None
    system = study_system_prompt(level)

    def closest(notice: str | None) -> Answer:
        return Answer(generation.extractive_answer(chunks), generation.NO_MODEL_NAME, False, notice, sent, system, level)

    if not chunks:  # nothing to ground an answer on, so nothing is sent anywhere
        return closest(None)
    unavailable = unavailable_reason(db, user_id)
    if unavailable:
        return closest(unavailable)

    try:
        result = call_model(db, user_id, system, build_study_user_message(question, sent))
    except DailyLimitReached as error:
        return closest(str(error))
    except LlmError as error:
        return closest(f"{reason_for(error)} This is the closest passage from your material instead.")

    notes = []
    if len(sent) < len(chunks):
        notes.append(f"Only the {len(sent)} best of {len(chunks)} passages fit and were used.")
    if result.truncated:
        notes.append("The answer was cut off at the length limit.")
    return Answer(result.text, result.model, True, " ".join(notes) or None, sent, system, level)
