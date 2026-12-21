import time

from sqlalchemy.orm import Session

from app.agents import orchestrator
from app.models.agent import AgentRun, AgentStep
from app.repositories import agent_repository
from app.schemas.agent import AgentChatRequest, AgentChatResponse, AgentStepPublic
from app.tools.default_tools import build_default_registry
from app.tools.registry import RunTrace


def chat(db: Session, user_id: int, request: AgentChatRequest) -> AgentChatResponse:
    trace = RunTrace()
    registry = build_default_registry(db, user_id)

    started = time.perf_counter()
    result = orchestrator.handle(request.message, request.course_id, registry, trace)
    duration_ms = int((time.perf_counter() - started) * 1000)

    run = AgentRun(
        user_id=user_id,
        course_id=request.course_id,
        message=request.message,
        intent=result.intent.value,
        agent=result.agent,
        status="ok" if result.ok else "failed",
        reply=result.reply,
        duration_ms=duration_ms,
    )
    run.steps = [
        AgentStep(step_order=s.order, kind=s.kind, name=s.name, ok=s.ok, duration_ms=s.duration_ms, detail=s.detail)
        for s in trace.steps
    ]
    run = agent_repository.save(db, run)

    return AgentChatResponse(
        run_id=run.id,
        intent=run.intent,
        agent=run.agent,
        status=run.status,
        reply=run.reply,
        data=result.data,
        steps=[AgentStepPublic.model_validate(s) for s in run.steps],
    )


def list_runs(db: Session, user_id: int, limit: int = 10) -> list[AgentRun]:
    return agent_repository.list_recent(db, user_id, limit)


def list_tools() -> list[dict[str, str]]:
    return build_default_registry(None, 0).describe()
