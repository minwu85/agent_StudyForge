from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.schemas.agent import AgentChatRequest
from app.services import agent_service
from app.tools.registry import Tool, ToolRegistry


def _progress_registry():
    registry = ToolRegistry()
    registry.register(
        Tool(
            "get_weak_topics",
            "x",
            lambda: SimpleNamespace(
                weak_topics=[SimpleNamespace(topic="Generics", accuracy_percentage=54.0)],
                strong_topics=[],
                recommendation="Focus on Generics first.",
            ),
        )
    )
    return registry


def test_chat_stores_one_run_with_ordered_steps_and_returns_the_trace(monkeypatch):
    saved = []

    def fake_save(db, run):
        run.id = 7
        saved.append(run)
        return run

    monkeypatch.setattr(agent_service, "build_default_registry", lambda db, user_id: _progress_registry())
    monkeypatch.setattr(agent_service.agent_repository, "save", fake_save)

    response = agent_service.chat(None, 1, AgentChatRequest(message="what are my weakest topics?", course_id=3))

    (run,) = saved
    assert (run.course_id, run.intent, run.agent, run.status) == (3, "progress", "memory_profile", "ok")
    assert [(s.step_order, s.kind, s.name) for s in run.steps] == [
        (1, "classify", "classify_intent"),
        (2, "route", "memory_profile"),
        (3, "tool", "get_weak_topics"),
    ]
    assert response.run_id == 7 and response.reply == "Focus on Generics first."
    assert [s.step_order for s in response.steps] == [1, 2, 3]
    assert response.data["weak_topics"][0]["topic"] == "Generics"


def test_a_failed_request_is_stored_with_status_failed(monkeypatch):
    saved = []
    empty = ToolRegistry()  # no tools registered, so the tutor route fails with an unknown tool
    monkeypatch.setattr(agent_service, "build_default_registry", lambda db, user_id: empty)
    monkeypatch.setattr(agent_service.agent_repository, "save", lambda db, run: saved.append(run) or setattr(run, "id", 1) or run)

    response = agent_service.chat(None, 1, AgentChatRequest(message="teach me about heaps", course_id=1))

    assert response.status == "failed" and saved[0].status == "failed"
    assert response.steps[-1].ok is False


def test_the_real_registry_exposes_the_five_documented_tools():
    names = [tool["name"] for tool in agent_service.list_tools()]
    assert names == ["search_knowledge", "compose_answer", "generate_questions", "start_tutor_session", "get_weak_topics"]


@pytest.mark.parametrize("message", ["", "x" * 1001])
def test_request_rejects_empty_or_oversized_messages(message):
    with pytest.raises(ValidationError):
        AgentChatRequest(message=message, course_id=1)
