import json
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.api.routes import coding as coding_routes
from app.models.coding import CodeSubmission, CodingQuestion
from app.models.question import Difficulty
from app.models.user import UserRole
from app.sandbox.samples import SAMPLE_CODING_QUESTIONS, VISIBLE_CASE_COUNT
from app.schemas.coding import CodeSubmitRequest, CodingQuestionSummary, SubmissionHistoryItem
from app.services import coding_service

SECRET_ARGS, SECRET_EXPECTED = 987654, 1975308  # SECRET_EXPECTED == 2 * SECRET_ARGS, so DOUBLE is correct
CASES = [
    {"args": [1], "expected": 2},
    {"args": [2], "expected": 4},
    {"args": [SECRET_ARGS], "expected": SECRET_EXPECTED},  # hidden
]
DOUBLE = "def double(n):\n    return n * 2\n"
NEVER_RIGHT = "def double(n):\n    return -1\n"


def grade(code):
    return coding_service.grade("double", CASES, code, 5.0, 10_000)


OWNER = SimpleNamespace(id=7, role=UserRole.ADMIN)  # only an owner may run code (0.27.0)


def test_visible_cases_show_their_values_and_hidden_ones_show_only_pass_or_fail():
    graded = grade(NEVER_RIGHT)

    visible, hidden = graded.cases[:VISIBLE_CASE_COUNT], graded.cases[VISIBLE_CASE_COUNT:]
    assert all(c.visible and c.args is not None and c.expected is not None for c in visible)
    assert visible[0].got == -1
    assert [(c.visible, c.ok, c.args, c.expected, c.got, c.error) for c in hidden] == [(False, False, None, None, None, None)]


def test_nothing_about_a_failing_hidden_case_reaches_the_response_or_the_feedback():
    code = "def double(n):\n    return n * 2 if n < 100 else -1\n"
    graded = grade(code)

    assert graded.status == "failed" and graded.passed == 2
    blob = json.dumps([c.model_dump() for c in graded.cases]) + graded.feedback
    assert str(SECRET_ARGS) not in blob and str(SECRET_EXPECTED) not in blob
    assert "hidden test failed" in graded.feedback


def test_a_visible_failure_is_explained_with_its_values():
    graded = grade(NEVER_RIGHT)
    assert "expected 2 but got -1" in graded.feedback


def test_a_correct_solution_passes_everything():
    graded = grade(DOUBLE)
    assert (graded.status, graded.passed, graded.total, graded.feedback) == ("passed", 3, 3, "All 3 tests passed.")


def test_submitting_while_disabled_is_refused_before_anything_runs(monkeypatch):
    monkeypatch.setattr(coding_service.settings, "code_execution_enabled", False)

    def explode(*args, **kwargs):
        raise AssertionError("the database or judge was touched while disabled")

    monkeypatch.setattr(coding_service.coding_repository, "get_question", explode)
    monkeypatch.setattr(coding_service, "judge", explode)

    with pytest.raises(HTTPException) as error:
        coding_service.submit(None, OWNER, 1, DOUBLE)

    assert error.value.status_code == 403 and "CODE_EXECUTION_ENABLED" in error.value.detail


def test_status_route_reports_the_setting(monkeypatch):
    monkeypatch.setattr(coding_service.settings, "code_execution_enabled", True)
    assert coding_routes.status(OWNER).enabled is True
    monkeypatch.setattr(coding_service.settings, "code_execution_enabled", False)
    assert coding_routes.status(OWNER).enabled is False


def test_an_enabled_submission_is_judged_for_real_and_stored(monkeypatch):
    monkeypatch.setattr(coding_service.settings, "code_execution_enabled", True)
    question = SimpleNamespace(id=4, function_name="double", test_cases=CASES)
    stored = []

    def save(db, submission):
        submission.id = 11
        submission.created_at = datetime.now(timezone.utc)
        stored.append(submission)
        return submission

    monkeypatch.setattr(coding_service.coding_repository, "get_question", lambda db, qid: question)
    monkeypatch.setattr(coding_service.coding_repository, "save_submission", save)

    response = coding_service.submit(None, OWNER, 4, DOUBLE)

    (row,) = stored
    assert (row.coding_question_id, row.status, row.passed, row.total, row.code) == (4, "passed", 3, 3, DOUBLE)
    assert (response.id, response.status, response.passed) == (11, "passed", 3)


def test_an_unknown_question_is_a_404(monkeypatch):
    monkeypatch.setattr(coding_service.settings, "code_execution_enabled", True)
    monkeypatch.setattr(coding_service.coding_repository, "get_question", lambda db, qid: None)
    with pytest.raises(HTTPException) as error:
        coding_service.submit(None, OWNER, 99, DOUBLE)
    assert error.value.status_code == 404


def test_the_public_question_exposes_only_the_visible_examples():
    question = CodingQuestion(
        id=1, course_id=1, week_id=None, title="Double", prompt="Write double(n).", function_name="double",
        starter_code="def double(n):\n    pass\n", difficulty=Difficulty.EASY, test_cases=CASES,
    )

    dumped = coding_service.to_public(question).model_dump(mode="json")

    assert [e["args"] for e in dumped["examples"]] == [[1], [2]]
    assert str(SECRET_ARGS) not in json.dumps(dumped) and "test_cases" not in dumped


@pytest.mark.parametrize("code", ["", "x" * 20_001])
def test_the_request_rejects_empty_or_oversized_code(code):
    with pytest.raises(ValidationError):
        CodeSubmitRequest(code=code)


def test_every_sample_problem_can_be_built_as_a_database_row():
    for data in SAMPLE_CODING_QUESTIONS:
        CodingQuestion(course_id=1, week_id=1, **data)  # a wrong key would raise TypeError, as seed.py would


def test_response_models_read_the_orm_objects():
    now = datetime.now(timezone.utc)
    question = CodingQuestion(id=1, course_id=1, title="T", prompt="p", function_name="f", starter_code="s", difficulty=Difficulty.HARD, test_cases=[])
    submission = CodeSubmission(id=2, coding_question_id=1, code="c", status="failed", passed=1, total=3, feedback="f", duration_ms=5, created_at=now)

    assert CodingQuestionSummary.model_validate(question).difficulty == Difficulty.HARD
    assert SubmissionHistoryItem.model_validate(submission).model_dump(mode="json")["passed"] == 1


def test_the_ran_flag_reaches_the_student_facing_result_for_visible_and_hidden_cases():
    graded = grade("def double(n)\n    return n\n")  # syntax error: nothing runs
    assert [(c.visible, c.ran) for c in graded.cases] == [(True, False), (True, False), (False, False)]
    assert all(c.ran for c in grade(DOUBLE).cases)
