import pytest

from app.tools.registry import RunTrace, Tool, ToolError, ToolRegistry, describe_args


def _registry():
    registry = ToolRegistry()
    registry.register(Tool("add", "Adds two numbers.", lambda a, b: a + b))
    return registry


def test_successful_call_returns_the_result_and_records_a_step():
    trace = RunTrace()

    assert _registry().call("add", trace, a=2, b=3) == 5

    (step,) = trace.steps
    assert (step.order, step.kind, step.name, step.ok) == (1, "tool", "add", True)
    assert step.detail == "a=2, b=3" and step.duration_ms >= 0


def test_steps_are_numbered_in_call_order():
    trace = RunTrace()
    registry = _registry()
    registry.call("add", trace, a=1, b=1)
    registry.call("add", trace, a=2, b=2)
    assert [s.order for s in trace.steps] == [1, 2]


def test_failing_tool_is_logged_and_raised_as_a_tool_error_with_the_http_detail():
    class FakeHttpError(Exception):
        detail = "No processed documents found"

    def boom():
        raise FakeHttpError()

    registry = ToolRegistry()
    registry.register(Tool("boom", "Always fails.", boom))
    trace = RunTrace()

    with pytest.raises(ToolError) as error:
        registry.call("boom", trace)

    assert error.value.tool == "boom" and error.value.message == "No processed documents found"
    assert [(s.name, s.ok, s.detail) for s in trace.steps] == [("boom", False, "No processed documents found")]


def test_failing_tool_without_a_detail_uses_the_exception_text():
    registry = ToolRegistry()
    registry.register(Tool("bad", "x", lambda: 1 / 0))
    with pytest.raises(ToolError) as error:
        registry.call("bad", RunTrace())
    assert "division by zero" in error.value.message


def test_unknown_tool_is_a_logged_tool_error():
    trace = RunTrace()
    with pytest.raises(ToolError):
        _registry().call("missing", trace)
    assert [(s.name, s.ok, s.detail) for s in trace.steps] == [("missing", False, "unknown tool")]


def test_registering_the_same_name_twice_is_an_error():
    with pytest.raises(ValueError):
        _registry().register(Tool("add", "dup", lambda: None))


def test_describe_lists_name_and_description():
    assert _registry().describe() == [{"name": "add", "description": "Adds two numbers."}]


def test_describe_args_never_dumps_lists_or_long_text():
    summary = describe_args({"chunks": [1, 2, 3], "question": "x" * 200, "course_id": 4})
    assert "chunks=[3 items]" in summary and "course_id=4" in summary
    assert "x" * 100 not in summary and len(summary) <= 200
