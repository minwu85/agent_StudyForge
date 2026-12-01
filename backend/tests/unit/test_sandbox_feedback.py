from app.sandbox.feedback import build_feedback
from app.sandbox.judge import CaseResult, JudgeResult


def _case(index, ok, got=None, error=None, args=None, expected=None):
    return CaseResult(index, args or [index], expected if expected is not None else index, got, ok, error)


def _failed(cases, passed):
    return JudgeResult("failed", passed, len(cases), cases)


def test_all_passed():
    assert build_feedback(JudgeResult("passed", 4, 4), 2) == "All 4 tests passed."


def test_wrong_visible_answer_shows_input_expected_and_got():
    cases = [_case(0, True), _case(1, False, got=99, args=[7], expected=8)]
    text = build_feedback(_failed(cases, 1), visible_count=2)
    assert text == "1 of 2 tests passed. Test 2: for input [7] expected 8 but got 99."


def test_exception_in_a_visible_case_names_the_error():
    cases = [_case(0, False, error="ZeroDivisionError: division by zero", args=[0])]
    text = build_feedback(_failed(cases, 0), visible_count=2)
    assert "Test 1 raised ZeroDivisionError: division by zero for input [0]" in text


def test_hidden_failures_never_reveal_inputs_or_expected_values():
    cases = [_case(0, True), _case(1, True), _case(2, False, got="SECRET-GOT", args=["SECRET-ARGS"], expected="SECRET-EXPECTED")]
    text = build_feedback(_failed(cases, 2), visible_count=2)
    assert "hidden test failed" in text
    assert not any(word in text for word in ("SECRET-GOT", "SECRET-ARGS", "SECRET-EXPECTED"))


def test_long_values_are_shortened():
    cases = [_case(0, False, got="x" * 500, args=["a"], expected="b")]
    assert len(build_feedback(_failed(cases, 0), visible_count=1)) < 250


def test_timeout_says_where_it_got_stuck_and_the_limit():
    assert "5 seconds on a visible test" in build_feedback(JudgeResult("timeout", 0, 3, timeout_s=5.0, stuck_on=1), 2)
    assert "on a hidden test" in build_feedback(JudgeResult("timeout", 2, 3, timeout_s=5.0, stuck_on=2), 2)
    assert "more than 5 seconds and was stopped" in build_feedback(JudgeResult("timeout", 0, 3, timeout_s=5.0), 2)


def test_each_error_kind_has_its_own_message():
    def error(kind, message=None):
        return build_feedback(JudgeResult("error", 0, 3, error_kind=kind, message=message), 2)

    assert "syntax error (line 2: invalid syntax)" in error("syntax", "line 2: invalid syntax")
    assert "failed before any test ran: NameError: x" in error("load", "NameError: x")
    assert "far too much output" in error("output")
    assert "crashed before the tests finished: boom" in error("crash", "boom")
