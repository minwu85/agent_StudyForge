from dataclasses import dataclass

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.models.coding import CodeSubmission, CodingQuestion
from app.models.user import User, UserRole
from app.repositories import coding_repository
from app.sandbox.feedback import build_feedback
from app.sandbox.judge import judge
from app.sandbox.samples import VISIBLE_CASE_COUNT
from app.schemas.coding import (
    CaseResultPublic,
    CodeSubmissionPublic,
    CodingQuestionPublic,
    ExamplePublic,
)

DISABLED_MESSAGE = (
    "Code execution is switched off. Set CODE_EXECUTION_ENABLED=true in backend/.env and restart the "
    "backend to turn it on (read the warning in docs/backend.md first)."
)
OWNER_ONLY_MESSAGE = "Only an owner of this server can run code."


@dataclass
class Graded:
    status: str
    passed: int
    total: int
    feedback: str
    duration_ms: int
    cases: list[CaseResultPublic]
    stdout: str
    stderr: str
    timed_out: bool


def grade(function_name: str, test_cases: list[dict], code: str, timeout_s: float, max_output_bytes: int) -> Graded:
    """Judge the code and build the student-facing result. No database, so it can be tested alone."""
    result = judge(code, function_name, test_cases, timeout_s, max_output_bytes)

    cases = []
    for case in result.cases:
        visible = case.index < VISIBLE_CASE_COUNT
        if visible:
            cases.append(CaseResultPublic(index=case.index, visible=True, ok=case.ok, ran=case.ran, args=case.args,
                                          expected=case.expected, got=case.got, error=case.error))
        else:
            cases.append(CaseResultPublic(index=case.index, visible=False, ok=case.ok, ran=case.ran))

    return Graded(
        status=result.status,
        passed=result.passed,
        total=result.total,
        feedback=build_feedback(result, VISIBLE_CASE_COUNT),
        duration_ms=result.duration_ms,
        cases=cases,
        stdout=result.stdout,
        stderr=result.stderr,
        timed_out=result.timed_out,
    )


def is_enabled() -> bool:
    return settings.code_execution_enabled


def may_run(user: User) -> bool:
    """The code runs as the server's own user, so only an owner may run it, whoever has registered."""
    return user.role == UserRole.ADMIN


def to_public(question: CodingQuestion) -> CodingQuestionPublic:
    examples = [ExamplePublic(args=c["args"], expected=c["expected"]) for c in question.test_cases[:VISIBLE_CASE_COUNT]]
    return CodingQuestionPublic(
        id=question.id, title=question.title, difficulty=question.difficulty, function_name=question.function_name,
        prompt=question.prompt, starter_code=question.starter_code, examples=examples,
    )


def list_questions(db: Session) -> list[CodingQuestion]:
    return coding_repository.list_questions(db)


def get_question(db: Session, question_id: int) -> CodingQuestion:
    question = coding_repository.get_question(db, question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Coding question not found")
    return question


def submit(db: Session, user: User, question_id: int, code: str) -> CodeSubmissionPublic:
    if not is_enabled():
        raise HTTPException(status_code=403, detail=DISABLED_MESSAGE)
    if not may_run(user):
        raise HTTPException(status_code=403, detail=OWNER_ONLY_MESSAGE)
    user_id = user.id
    question = get_question(db, question_id)

    graded = grade(question.function_name, question.test_cases, code, settings.code_timeout_seconds, settings.code_max_output_bytes)
    saved = coding_repository.save_submission(
        db,
        CodeSubmission(
            user_id=user_id, coding_question_id=question.id, code=code, status=graded.status, passed=graded.passed,
            total=graded.total, feedback=graded.feedback, duration_ms=graded.duration_ms,
        ),
    )
    return CodeSubmissionPublic(
        id=saved.id, status=graded.status, passed=graded.passed, total=graded.total, feedback=graded.feedback,
        duration_ms=graded.duration_ms, cases=graded.cases, stdout=graded.stdout, stderr=graded.stderr,
        timed_out=graded.timed_out, created_at=saved.created_at,
    )


def list_submissions(db: Session, user_id: int, question_id: int, limit: int = 10) -> list[CodeSubmission]:
    get_question(db, question_id)
    return coding_repository.list_submissions(db, user_id, question_id, limit)
