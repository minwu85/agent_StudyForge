from types import SimpleNamespace

import pytest

from app.agents import orchestrator
from app.agents.orchestrator import Intent
from app.tools.registry import RunTrace, Tool, ToolRegistry


def _chunk(similarity=0.83123):
    return SimpleNamespace(document_filename="notes.pdf", page_number=2, similarity=similarity, content="heap text")


def _registry(calls=None, weak=None, strong=None, recommendation=None, fail=None):
    calls = calls if calls is not None else []
    registry = ToolRegistry()

    def tool(name, fn):
        def wrapped(**kwargs):
            calls.append((name, kwargs))
            if fail == name:
                raise RuntimeError("no processed documents")
            return fn(**kwargs)

        registry.register(Tool(name, name, wrapped))

    tool("search_knowledge", lambda question, course_id, top_k: [_chunk()])
    tool("compose_answer", lambda question, chunks: SimpleNamespace(text="the answer", notice=None, model="m", used_llm=False))
    tool(
        "generate_questions",
        lambda course_id, difficulty, count: SimpleNamespace(
            requested=count, accepted=[SimpleNamespace(question_text="Q1 _____"), SimpleNamespace(question_text="Q2 _____")],
            difficulty=SimpleNamespace(value=difficulty or "easy"), notice=None, written_by=None,
        ),
    )
    tool("start_tutor_session", lambda course_id: SimpleNamespace(id=12, notice=None))
    tool(
        "get_weak_topics",
        lambda: SimpleNamespace(weak_topics=weak or [], strong_topics=strong or [], recommendation=recommendation),
    )
    return registry


def _topic(name, accuracy):
    return SimpleNamespace(topic=name, accuracy_percentage=accuracy)


def test_study_request_routes_to_the_study_agent_and_logs_every_step():
    trace = RunTrace()

    result = orchestrator.handle("Explain how a heap works", 1, _registry(), trace)

    assert (result.intent, result.agent, result.ok, result.reply) == (Intent.STUDY, "study_agent", True, "the answer")
    assert result.data["sources"] == [{"document_filename": "notes.pdf", "page_number": 2, "similarity": 0.831}]
    assert [(s.kind, s.name) for s in trace.steps] == [
        ("classify", "classify_intent"),
        ("route", "study_agent"),
        ("tool", "search_knowledge"),
        ("tool", "compose_answer"),
    ]
    assert [s.order for s in trace.steps] == [1, 2, 3, 4]


def test_quiz_request_passes_parsed_count_and_difficulty_to_the_tool():
    calls: list = []

    result = orchestrator.handle("Quiz me with 3 hard questions", 7, _registry(calls), RunTrace())

    assert ("generate_questions", {"course_id": 7, "difficulty": "hard", "count": 3}) in calls
    assert (result.intent, result.agent) == (Intent.QUIZ, "quiz_agent")
    assert result.reply.startswith("Generated 2 of 3 hard question(s)")
    assert result.data["questions"] == ["Q1 _____", "Q2 _____"]


def test_quiz_request_with_nothing_accepted_says_so():
    empty = ToolRegistry()
    nothing = lambda course_id, difficulty, count: SimpleNamespace(
        requested=count, accepted=[], difficulty=SimpleNamespace(value="medium"), notice=None, written_by=None
    )
    empty.register(Tool("generate_questions", "x", nothing))

    result = orchestrator.handle("Generate 4 questions", 1, empty, RunTrace())

    assert result.data["accepted"] == 0 and "Nothing was accepted" in result.reply


def test_tutor_request_starts_a_session():
    result = orchestrator.handle("Teach me about hash tables", 1, _registry(), RunTrace())
    assert (result.intent, result.agent, result.data) == (Intent.TUTOR, "tutor_agent", {"session_id": 12})
    assert "#12" in result.reply


def test_progress_request_returns_the_recommendation_and_topics():
    registry = _registry(weak=[_topic("Generics", 54.0)], strong=[_topic("Databases", 90.0)], recommendation="Focus on Generics first.")

    result = orchestrator.handle("What are my weakest topics?", 1, registry, RunTrace())

    assert (result.intent, result.agent, result.reply) == (Intent.PROGRESS, "memory_profile", "Focus on Generics first.")
    assert result.data["weak_topics"] == [{"topic": "Generics", "accuracy_percentage": 54.0}]
    assert result.data["strong_topics"] == [{"topic": "Databases", "accuracy_percentage": 90.0}]


def test_progress_with_no_history_explains_why_it_is_empty():
    result = orchestrator.handle("How am I doing?", 1, _registry(), RunTrace())
    assert result.reply.startswith("No quiz history yet")


def test_progress_with_only_strong_topics_says_there_is_nothing_weak():
    result = orchestrator.handle("Show my progress", 1, _registry(strong=[_topic("Databases", 90.0)]), RunTrace())
    assert result.reply.startswith("No weak topics right now")


def test_unrecognised_request_uses_no_tool_and_offers_examples():
    trace = RunTrace()

    result = orchestrator.handle("hello there", 1, _registry(), trace)

    assert (result.intent, result.agent, result.ok) == (Intent.UNKNOWN, "none", True)
    assert [s.kind for s in trace.steps] == ["classify", "route"]
    assert result.data["examples"] == orchestrator.HELP_EXAMPLES
    assert "Quiz me" in result.reply


def test_a_failing_tool_gives_a_friendly_failed_result_and_a_failed_step():
    trace = RunTrace()

    result = orchestrator.handle("Teach me about heaps", 1, _registry(fail="start_tutor_session"), trace)

    assert result.ok is False and result.intent is Intent.TUTOR
    assert result.reply == "I couldn't complete that: no processed documents"
    assert trace.steps[-1].name == "start_tutor_session" and trace.steps[-1].ok is False


@pytest.mark.parametrize(
    "message, count, difficulty",
    [
        ("generate questions", 5, None),
        ("quiz me with 10 questions", 10, None),
        ("Give me 3 hard questions", 3, "hard"),
        ("make 7 easy mcqs", 7, "easy"),
        ("create 500 questions", 20, None),  # capped
        ("create 0 questions", 1, None),  # floored
    ],
)
def test_quiz_parameter_extraction(message, count, difficulty):
    params = orchestrator.extract_quiz_params(message)
    assert (params.count, params.difficulty) == (count, difficulty)
