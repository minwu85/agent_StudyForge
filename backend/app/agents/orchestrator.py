"""Agent Orchestrator (roadmap section 22): decide what a request is for, route it to the right
agent through the tool registry, and leave a step-by-step trace.

Intent detection is rule-based (ordered keyword patterns), not an LLM: it is deterministic, free and
unit-testable. The price is that it only understands phrasings it has rules for; see
`tests/evaluation/test_intent_routing.py` for the labelled phrasings it is held to, and the known
limits listed in docs/backend.md.
"""

import re
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Any

from app.tools.registry import RunTrace, ToolError, ToolRegistry

DEFAULT_QUESTION_COUNT = 5
MAX_QUESTION_COUNT = 20


class Intent(str, Enum):
    STUDY = "study"
    QUIZ = "quiz"
    TUTOR = "tutor"
    PROGRESS = "progress"
    UNKNOWN = "unknown"


AGENT_FOR_INTENT = {
    Intent.STUDY: "study_agent",
    Intent.QUIZ: "quiz_agent",
    Intent.TUTOR: "tutor_agent",
    Intent.PROGRESS: "memory_profile",  # the roadmap's Analytics Agent is not built; memory answers this
    Intent.UNKNOWN: "none",
}

# Checked in this order; the first match wins.
_TUTOR = [r"\bteach me\b", r"\btutor(ing)?\b", r"\bwalk me through\b", r"\bguide me\b", r"\bcoach me\b"]
_QUIZ = [
    r"\bquiz me\b",
    r"\btest me\b",
    r"\bpractice questions?\b",
    r"\bmock exam\b",
    r"\b(generate|create|make|write|build|give me)\b.*\b(questions?|quiz)\b",
]
_PROGRESS = [
    r"\bprogress\b",
    r"\bweak(est)?\b",
    r"\bstrong(est)?\b",
    r"\bhow am i doing\b",
    r"\bmy (score|scores|accuracy|results?|mistakes)\b",
    r"\bwhat should i (practi[cs]e|study|focus|revise|work on)\b",
    r"\bperformance\b",
]
_STUDY_START = r"^(explain|what|why|how|when|where|who|which|define|describe|summari[sz]e|compare|tell me|show me)\b"


def _matches(patterns: list[str], text: str) -> bool:
    return any(re.search(pattern, text) for pattern in patterns)


def classify_intent(message: str) -> Intent:
    text = " ".join(message.lower().split())
    if not text:
        return Intent.UNKNOWN
    if _matches(_TUTOR, text):
        return Intent.TUTOR
    if _matches(_QUIZ, text):
        return Intent.QUIZ
    if _matches(_PROGRESS, text):
        return Intent.PROGRESS
    if text.endswith("?") or re.search(_STUDY_START, text):
        return Intent.STUDY
    return Intent.UNKNOWN


@dataclass
class QuizParams:
    count: int = DEFAULT_QUESTION_COUNT
    difficulty: str | None = None  # None: the difficulty that suits the person's level


def extract_quiz_params(message: str) -> QuizParams:
    text = message.lower()
    params = QuizParams()
    count = re.search(r"(\d+)\s+(?:[a-z]+\s+){0,2}?(?:questions?|mcqs?)", text)
    if count:
        params.count = max(1, min(MAX_QUESTION_COUNT, int(count.group(1))))
    difficulty = re.search(r"\b(easy|medium|hard)\b", text)
    if difficulty:
        params.difficulty = difficulty.group(1)
    return params


@dataclass
class OrchestratorResult:
    intent: Intent
    agent: str
    reply: str
    ok: bool = True
    data: dict[str, Any] = field(default_factory=dict)


HELP_EXAMPLES = [
    "Explain how a binary heap works",
    "Quiz me with 5 hard questions",
    "Teach me about hash tables",
    "What are my weakest topics?",
]


def _study(message: str, course_id: int, registry: ToolRegistry, trace: RunTrace) -> OrchestratorResult:
    chunks = registry.call("search_knowledge", trace, question=message, course_id=course_id, top_k=4)
    composed = registry.call("compose_answer", trace, question=message, chunks=chunks)
    reply = f"{composed.text}\n\n({composed.notice})" if composed.notice else composed.text
    sources = [
        {"document_filename": c.document_filename, "page_number": c.page_number, "similarity": round(c.similarity, 3)}
        for c in chunks
    ]
    data = {"sources": sources, "model": composed.model, "used_llm": composed.used_llm}
    return OrchestratorResult(Intent.STUDY, AGENT_FOR_INTENT[Intent.STUDY], reply, data=data)


def _quiz(message: str, course_id: int, registry: ToolRegistry, trace: RunTrace) -> OrchestratorResult:
    params = extract_quiz_params(message)
    response = registry.call("generate_questions", trace, course_id=course_id, difficulty=params.difficulty, count=params.count)
    accepted = len(response.accepted)
    difficulty = response.difficulty.value
    reply = f"Generated {accepted} of {response.requested} {difficulty} question(s) from your material and added them to your question bank."
    if accepted == 0:
        reply += " Nothing was accepted: check that this course has processed documents."
    if response.notice:
        reply += f" ({response.notice})"
    data = {
        "requested": response.requested,
        "accepted": accepted,
        "difficulty": difficulty,
        "written_by": response.written_by,
        "questions": [q.question_text for q in response.accepted[:5]],
    }
    return OrchestratorResult(Intent.QUIZ, AGENT_FOR_INTENT[Intent.QUIZ], reply, data=data)


def _tutor(message: str, course_id: int, registry: ToolRegistry, trace: RunTrace) -> OrchestratorResult:
    session = registry.call("start_tutor_session", trace, course_id=course_id)
    reply = f"Started tutoring session #{session.id}. Open the Tutor page to work through it."
    if session.notice:
        reply += f" ({session.notice})"
    return OrchestratorResult(Intent.TUTOR, AGENT_FOR_INTENT[Intent.TUTOR], reply, data={"session_id": session.id})


def _progress(message: str, course_id: int, registry: ToolRegistry, trace: RunTrace) -> OrchestratorResult:
    profile = registry.call("get_weak_topics", trace)
    weak = [{"topic": t.topic, "accuracy_percentage": t.accuracy_percentage} for t in profile.weak_topics]
    strong = [{"topic": t.topic, "accuracy_percentage": t.accuracy_percentage} for t in profile.strong_topics]
    if not weak and not strong:
        reply = "No quiz history yet. Complete a quiz and I'll track your weak and strong topics."
    elif profile.recommendation:
        reply = profile.recommendation
    else:
        reply = "No weak topics right now: every topic you've practised is at 70% or better."
    data = {"weak_topics": weak, "strong_topics": strong, "recommendation": profile.recommendation}
    return OrchestratorResult(Intent.PROGRESS, AGENT_FOR_INTENT[Intent.PROGRESS], reply, data=data)


_HANDLERS = {Intent.STUDY: _study, Intent.QUIZ: _quiz, Intent.TUTOR: _tutor, Intent.PROGRESS: _progress}


def handle(message: str, course_id: int, registry: ToolRegistry, trace: RunTrace) -> OrchestratorResult:
    started = time.perf_counter()
    intent = classify_intent(message)
    trace.add("classify", "classify_intent", duration_ms=int((time.perf_counter() - started) * 1000), detail=f"intent={intent.value}")

    agent = AGENT_FOR_INTENT[intent]
    if intent is Intent.UNKNOWN:
        trace.add("route", agent, detail="no agent matched this request")
        reply = "I'm not sure what you'd like to do. Try one of these: " + "; ".join(f'"{e}"' for e in HELP_EXAMPLES) + "."
        return OrchestratorResult(intent, agent, reply, data={"examples": HELP_EXAMPLES})

    trace.add("route", agent, detail=f"routed to {agent}")
    try:
        return _HANDLERS[intent](message, course_id, registry, trace)
    except ToolError as error:
        return OrchestratorResult(intent, agent, f"I couldn't complete that: {error.message}", ok=False)
