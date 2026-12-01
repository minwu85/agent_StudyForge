import pytest

from app.sandbox.judge import judge

CASES = [
    {"args": [2, 3], "expected": 5},
    {"args": [0, 0], "expected": 0},
    {"args": [-1, 1], "expected": 0},
]


def run(code, cases=CASES, timeout=5.0, cap=10_000, name="add"):
    return judge(code, name, cases, timeout, cap)


def test_a_correct_solution_passes_every_case():
    result = run("def add(a, b):\n    return a + b\n")
    assert (result.status, result.passed, result.total) == ("passed", 3, 3)
    assert all(case.ok for case in result.cases)


def test_a_wrong_solution_fails_and_reports_what_it_returned():
    result = run("def add(a, b):\n    return a - b\n")
    assert (result.status, result.passed) == ("failed", 1)  # only 0 - 0 == 0 matches
    first = result.cases[0]
    assert (first.ok, first.got, first.expected) == (False, -1, 5)


def test_an_exception_in_one_case_is_recorded_and_the_rest_still_run():
    code = "def add(a, b):\n    if a == 0:\n        raise ValueError('zero!')\n    return a + b\n"
    result = run(code)
    assert result.status == "failed" and result.passed == 2
    assert result.cases[1].error == "ValueError: zero!"
    assert result.cases[2].ok is True


def test_a_syntax_error_is_reported_with_its_line_without_running_anything():
    result = run("def add(a, b):\n    return a +\n")
    assert (result.status, result.error_kind, result.passed) == ("error", "syntax", 0)
    assert result.message.startswith("line 2")


def test_a_missing_function_is_a_load_error_naming_it():
    result = run("def other():\n    pass\n")
    assert (result.status, result.error_kind) == ("error", "load")
    assert "no function named 'add'" in result.message


def test_an_exception_at_import_time_is_a_load_error():
    result = run("raise RuntimeError('broken at import')\n")
    assert (result.status, result.error_kind) == ("error", "load")
    assert "RuntimeError: broken at import" in result.message


def test_an_infinite_loop_times_out_and_names_the_case_it_was_stuck_on():
    code = "def add(a, b):\n    if a == 0:\n        while True:\n            pass\n    return a + b\n"
    result = run(code, timeout=1.5)
    assert (result.status, result.timed_out, result.stuck_on) == ("timeout", True, 1)
    assert result.passed == 1  # case 0 finished before the hang


def test_printing_in_the_solution_does_not_corrupt_the_results():
    result = run("def add(a, b):\n    print('debugging', a, b)\n    return a + b\n")
    assert result.status == "passed" and "debugging" in result.stdout


def test_a_result_that_cannot_be_serialised_fails_that_case_with_a_reason():
    result = run("def add(a, b):\n    return {a, b}\n")
    assert result.cases[0].ok is False and "not JSON-serialisable" in result.cases[0].error


def test_tuples_compare_equal_to_json_lists():
    result = run("def pair(a, b):\n    return (a, b)\n", [{"args": [1, 2], "expected": [1, 2]}], name="pair")
    assert result.status == "passed"


def test_exiting_the_process_early_is_reported_as_a_crash():
    result = run("import os\nos._exit(3)\n")
    assert (result.status, result.error_kind) == ("error", "crash")


def test_runaway_output_is_an_output_error():
    result = run("def add(a, b):\n    while True:\n        print('x' * 1000)\n", cap=2_000, timeout=10.0)
    assert (result.status, result.error_kind) == ("error", "output")


@pytest.mark.parametrize("hostile", ["import os\nos.environ.clear()\ndef add(a, b):\n    return a + b\n"])
def test_clearing_the_environment_inside_the_child_does_not_break_the_judge(hostile):
    assert run(hostile).status == "passed"


def test_cases_report_whether_they_actually_ran():
    syntax = run("def add(a, b)\n    return a + b\n")
    assert [c.ran for c in syntax.cases] == [False, False, False]  # nothing executed

    hang = run("def add(a, b):\n    if a == 0:\n        while True:\n            pass\n    return a + b\n", timeout=1.5)
    assert [c.ran for c in hang.cases] == [True, False, False]  # case 1 hung; case 2 never started

    assert all(c.ran for c in run("def add(a, b):\n    return a + b\n").cases)
