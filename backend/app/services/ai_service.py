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
from app.llm.client import LlmError
from app.models.user import User
from app.prompts.study_prompts import STUDY_SYSTEM_PROMPT, build_study_user_message
from app.rag import generation
from app.rag.retriever import RetrievedChunk
from app.repositories import llm_usage_repository
from app.schemas.ai import AiStatus

logger = logging.getLogger(__name__)

PROVIDER = "Anthropic"

# Tests put a fake transport here. None means the real network.
transport: httpx.BaseTransport | None = None

NOT_SET_UP = "AI answers are not set up on this server, so this is the closest passage from your material."
NOT_SWITCHED_ON = "AI answers are off for your account. You can turn them on in Settings."


@dataclass(frozen=True)
class Answer:
    text: str
    model: str
    used_llm: bool
    notice: str | None
    sent: list[RetrievedChunk]  # the passages that were (or would be) sent to the model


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


def _failure_notice(error: LlmError) -> str:
    if error.reason == LlmError.TIMEOUT:
        why = "The AI service took too long to answer."
    elif error.reason == LlmError.NETWORK:
        why = "The AI service could not be reached."
    elif error.reason == LlmError.REFUSED:
        why = "The AI service declined to answer this question."
    elif error.reason == LlmError.BAD_KEY or error.status in (401, 403):
        why = "The server's AI key was not accepted."
    elif error.status == 429:
        why = "The AI service is busy right now."
    else:
        why = "The AI service could not answer."
    return f"{why} This is the closest passage from your material instead."


def answer(db: Session, user_id: int, question: str, chunks: list[RetrievedChunk]) -> Answer:
    sent = passages_that_fit(chunks, settings.llm_max_context_chars)

    def closest(notice: str | None) -> Answer:
        return Answer(generation.extractive_answer(chunks), generation.NO_MODEL_NAME, False, notice, sent)

    if not chunks:  # nothing to ground an answer on, so nothing is sent anywhere
        return closest(None)
    if not server_available():
        return closest(NOT_SET_UP)
    user = db.get(User, user_id)
    if user is None or not user.ai_enabled:
        return closest(NOT_SWITCHED_ON)

    day = _today()
    limit = settings.llm_daily_limit_per_user
    allowed = llm_usage_repository.reserve(db, user_id, day, limit)
    db.commit()  # counted before the call, and no transaction stays open while it runs
    if not allowed:
        return closest(f"You have used today's {limit} AI answers. They come back tomorrow (UTC).")

    client = AnthropicClient(
        api_key=_api_key(),
        model=settings.llm_model,
        max_output_tokens=settings.llm_max_output_tokens,
        effort=settings.llm_effort,
        timeout_seconds=settings.llm_timeout_seconds,
        transport=transport,
    )
    try:
        result = client.complete(STUDY_SYSTEM_PROMPT, build_study_user_message(question, sent))
    except LlmError as error:
        logger.warning("The language model gave no answer: %s", error)
        llm_usage_repository.add_tokens(db, user_id, day, error.input_tokens, error.output_tokens)
        db.commit()
        return closest(_failure_notice(error))

    llm_usage_repository.add_tokens(db, user_id, day, result.input_tokens, result.output_tokens)
    db.commit()
    notes = []
    if len(sent) < len(chunks):
        notes.append(f"Only the {len(sent)} best of {len(chunks)} passages fit and were used.")
    if result.truncated:
        notes.append("The answer was cut off at the length limit.")
    return Answer(result.text, result.model, True, " ".join(notes) or None, sent)
