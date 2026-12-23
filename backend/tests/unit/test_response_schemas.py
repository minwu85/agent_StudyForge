"""API response contracts for stages whose endpoints have never run against a database.

FastAPI validates each response against its `response_model`. A mismatch (an ORM object that can't be
read, a field a model doesn't have) only appears when the endpoint is called, so these tests build the
same objects the services build, with no database, and push them through the same schemas.
"""

from datetime import datetime, timezone

from app.agents.quiz_agent import RejectedCandidate
from app.models.agent import AgentRun, AgentStep
from app.models.evaluation import EvaluationMetric, EvaluationRun
from app.models.question import AnswerOption, Difficulty, Question
from app.models.tutor import TutorSession, TutorSessionStatus, TutorTurn
from app.schemas.agent import AgentRunPublic
from app.schemas.evaluation import EvaluationRunPublic
from app.schemas.quiz import QuestionGenerationResponse
from app.schemas.tutor import TutorAnswerResponse, TutorSessionPublic

NOW = datetime.now(timezone.utc)


def _question():
    return Question(
        id=1, course_id=1, week_id=2, topic="Generated", question_text="A _____ stores data.",
        option_a="heap", option_b="stack", option_c="queue", option_d="tree",
        correct_answer=AnswerOption.A, explanation='Generated from "notes.pdf", page 1.',
        difficulty=Difficulty.MEDIUM, source_document_id=10,
    )


def _tutor_session():
    turn = TutorTurn(
        id=1, turn_order=0, explanation="passage", question_text="A _____ stores data.",
        option_a="heap", option_b="stack", option_c="queue", option_d="tree",
        correct_answer=AnswerOption.A, difficulty_at_time=Difficulty.MEDIUM, document_filename="notes.pdf",
        page_number=1, chunk_id=5, student_answer=None, is_correct=None, hint_used=False,
    )
    session = TutorSession(
        id=1, course_id=1, topic=None, difficulty=Difficulty.MEDIUM, correct_streak=0, incorrect_streak=0,
        questions_asked=0, questions_correct=0, used_chunk_ids=[5], status=TutorSessionStatus.ACTIVE, created_at=NOW,
    )
    session.turns = [turn]
    return session


def test_quiz_agent_response_accepts_orm_questions_and_dataclass_rejections():
    # exactly how quiz_service.generate_questions builds it
    response = QuestionGenerationResponse(
        requested=3, accepted=[_question()], rejected=[RejectedCandidate("notes.pdf", 2, "Duplicate options")],
        difficulty=Difficulty.MEDIUM, written_by=None, model_count=0, notice=None,
    )

    dumped = response.model_dump(mode="json")

    assert dumped["accepted"][0]["correct_answer"] == "A"
    assert dumped["accepted"][0]["source_document_id"] == 10
    assert dumped["rejected"] == [{"document_filename": "notes.pdf", "page_number": 2, "reason": "Duplicate options"}]


def test_tutor_session_response_reads_the_orm_object_and_never_exposes_the_answer():
    dumped = TutorSessionPublic.model_validate(_tutor_session()).model_dump(mode="json")

    assert dumped["status"] == "active" and len(dumped["turns"]) == 1
    assert "correct_answer" not in dumped["turns"][0]  # hidden while the question is unanswered


def test_tutor_answer_response_accepts_the_orm_session_inside_it():
    # exactly how tutor_service.submit_answer builds it
    response = TutorAnswerResponse(
        is_correct=True, correct_answer=AnswerOption.A, previous_difficulty=Difficulty.MEDIUM,
        new_difficulty=Difficulty.HARD, difficulty_changed=True, session=_tutor_session(),
    )

    dumped = response.model_dump(mode="json")

    assert dumped["difficulty_changed"] is True and dumped["new_difficulty"] == "hard"
    assert dumped["session"]["turns"][0]["question_text"] == "A _____ stores data."


def test_evaluation_run_response_reads_the_orm_object():
    run = EvaluationRun(id=1, course_id=1, sample_size=20, created_at=NOW)
    run.metrics = [EvaluationMetric(id=1, run_id=1, name="retrieval.mrr", value=0.9, detail="d")]

    dumped = EvaluationRunPublic.model_validate(run).model_dump(mode="json")

    assert dumped["metrics"] == [{"name": "retrieval.mrr", "value": 0.9, "detail": "d"}]


def test_agent_run_response_reads_the_orm_object_with_its_steps():
    run = AgentRun(id=1, course_id=1, message="hi", intent="unknown", agent="none", status="ok", reply="r", duration_ms=3, created_at=NOW)
    run.steps = [AgentStep(id=1, run_id=1, step_order=1, kind="classify", name="classify_intent", ok=True, duration_ms=0, detail=None)]

    dumped = AgentRunPublic.model_validate(run).model_dump(mode="json")

    assert dumped["steps"][0]["step_order"] == 1 and dumped["intent"] == "unknown"
