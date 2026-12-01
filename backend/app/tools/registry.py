"""Tool registry (roadmap section 20): agents reach shared capabilities through named tools instead of
importing everything directly. Every call is timed and recorded as a step on the run's trace, which is
what the agent run log (roadmap section 26) is built from.
"""

import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

MAX_DETAIL_CHARS = 200


class ToolError(Exception):
    """A tool failed or doesn't exist. `message` is safe to show to the student."""

    def __init__(self, tool: str, message: str):
        super().__init__(message)
        self.tool = tool
        self.message = message


@dataclass
class StepRecord:
    order: int
    kind: str  # "classify", "route", or "tool"
    name: str
    ok: bool
    duration_ms: int
    detail: str | None = None


@dataclass
class RunTrace:
    steps: list[StepRecord] = field(default_factory=list)

    def add(self, kind: str, name: str, ok: bool = True, duration_ms: int = 0, detail: str | None = None) -> StepRecord:
        step = StepRecord(len(self.steps) + 1, kind, name, ok, duration_ms, detail)
        self.steps.append(step)
        return step


@dataclass
class Tool:
    name: str
    description: str
    fn: Callable[..., Any]


def describe_args(kwargs: dict[str, Any]) -> str:
    """Short, log-safe summary of a call's arguments (never dumps whole chunk lists or long text)."""
    parts = []
    for key, value in kwargs.items():
        if isinstance(value, (list, tuple)):
            parts.append(f"{key}=[{len(value)} items]")
        elif isinstance(value, str) and len(value) > 60:
            parts.append(f"{key}={value[:57]!r}...")
        else:
            parts.append(f"{key}={value!r}")
    return ", ".join(parts)[:MAX_DETAIL_CHARS]


class ToolRegistry:
    def __init__(self) -> None:
        self._tools: dict[str, Tool] = {}

    def register(self, tool: Tool) -> None:
        if tool.name in self._tools:
            raise ValueError(f"tool already registered: {tool.name}")
        self._tools[tool.name] = tool

    def names(self) -> list[str]:
        return list(self._tools)

    def describe(self) -> list[dict[str, str]]:
        return [{"name": t.name, "description": t.description} for t in self._tools.values()]

    def call(self, name: str, trace: RunTrace, **kwargs: Any) -> Any:
        tool = self._tools.get(name)
        if tool is None:
            trace.add("tool", name, ok=False, detail="unknown tool")
            raise ToolError(name, f"unknown tool: {name}")

        started = time.perf_counter()
        try:
            result = tool.fn(**kwargs)
        except Exception as exc:  # any tool failure becomes a logged step and a ToolError
            message = str(getattr(exc, "detail", None) or exc) or exc.__class__.__name__
            trace.add("tool", name, ok=False, duration_ms=_elapsed_ms(started), detail=message[:MAX_DETAIL_CHARS])
            raise ToolError(name, message) from exc

        trace.add("tool", name, ok=True, duration_ms=_elapsed_ms(started), detail=describe_args(kwargs))
        return result


def _elapsed_ms(started: float) -> int:
    return int((time.perf_counter() - started) * 1000)
