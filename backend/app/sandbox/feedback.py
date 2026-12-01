"""Rule-based feedback for a judged submission (the roadmap's "AI feedback" step, with no LLM).

Same pattern as the rest of the project: the real pipeline is built, and the model-written explanation is a
labelled stand-in. Hidden test cases never have their inputs or expected values revealed here.
"""

from app.sandbox.judge import JudgeResult


def _show(value) -> str:
    text = repr(value)
    return text if len(text) <= 80 else text[:77] + "..."


def build_feedback(result: JudgeResult, visible_count: int) -> str:
    if result.status == "passed":
        return f"All {result.total} tests passed."

    if result.status == "timeout":
        where = ""
        if result.stuck_on is not None:
            where = " on a visible test" if result.stuck_on < visible_count else " on a hidden test"
        return (
            f"Your code ran for more than {result.timeout_s:g} seconds{where} and was stopped. "
            "Look for an infinite loop, or an approach that is too slow."
        )

    if result.status == "error":
        if result.error_kind == "syntax":
            return f"Your code has a syntax error ({result.message}). Fix it and run again."
        if result.error_kind == "load":
            return f"Your code failed before any test ran: {result.message}."
        if result.error_kind == "output":
            return "Your code printed far too much output and was stopped. Remove debugging prints from loops."
        return f"Your program crashed before the tests finished: {result.message}."

    failing = next(case for case in result.cases if not case.ok)
    summary = f"{result.passed} of {result.total} tests passed."
    if failing.index >= visible_count:
        return f"{summary} A hidden test failed (its inputs aren't shown); check edge cases such as empty input."
    if failing.error:
        return f"{summary} Test {failing.index + 1} raised {failing.error} for input {_show(failing.args)}."
    return (
        f"{summary} Test {failing.index + 1}: for input {_show(failing.args)} "
        f"expected {_show(failing.expected)} but got {_show(failing.got)}."
    )
