from types import SimpleNamespace

import pytest
from sqlalchemy import func, select

from app.models.question import Question
from app.models.user import UserRole
from app.rag import retriever


def question_count(db):
    db.expire_all()
    return db.scalar(select(func.count()).select_from(Question))


def generate(client, course, **overrides):
    body = {"course_id": course.id, "topic": "Generated Topic", "difficulty": "hard", "question_count": 3, **overrides}
    return client.post("/api/quizzes/generate-questions", json=body)


def chat(client, course, message):
    return client.post("/api/agent/chat", json={"message": message, "course_id": course.id})


# ---- Quiz Agent -------------------------------------------------------------------------------


def test_generated_questions_are_stored_and_usable_in_a_normal_quiz(client, db, course, material):
    before = question_count(db)

    response = generate(client, course)

    assert response.status_code == 200, response.text
    body = response.json()
    assert (body["requested"], len(body["accepted"]), body["rejected"]) == (3, 3, [])
    assert question_count(db) == before + 3
    assert all(q["source_document_id"] == material.id and q["difficulty"] == "hard" for q in body["accepted"])
    assert all(q["correct_answer"] in "ABCD" for q in body["accepted"])

    quiz = client.post("/api/quizzes", json={"topic": "Generated Topic", "question_count": 10}).json()
    assert quiz["question_count"] == 3


def test_generating_with_no_processed_material_stores_nothing(client, db, course):
    before = question_count(db)
    body = generate(client, course).json()
    assert (len(body["accepted"]), body["rejected"]) == (0, [])
    assert question_count(db) == before


def test_generation_only_uses_documents_from_the_requested_weeks(client, db, course, material):
    other_week = course.weeks[3].id
    assert generate(client, course, week_ids=[other_week]).json()["accepted"] == []
    assert len(generate(client, course, week_ids=[course.weeks[0].id], question_count=1).json()["accepted"]) == 1


# ---- Orchestrator through the real API -------------------------------------------------------


def test_progress_request_with_no_history_is_answered_and_the_run_is_stored(client, course):
    response = chat(client, course, "What are my weakest topics?")

    assert response.status_code == 200, response.text
    body = response.json()
    assert (body["intent"], body["agent"], body["status"]) == ("progress", "memory_profile", "ok")
    assert body["reply"].startswith("No quiz history yet")
    assert [s["name"] for s in body["steps"]] == ["classify_intent", "memory_profile", "get_weak_topics"]

    (run,) = client.get("/api/agent/runs").json()
    assert (run["id"], run["message"], run["status"]) == (body["run_id"], "What are my weakest topics?", "ok")
    assert [s["step_order"] for s in run["steps"]] == [1, 2, 3]


def test_quiz_request_generates_and_stores_questions(client, db, course, material):
    before = question_count(db)

    body = chat(client, course, "Quiz me with 2 hard questions").json()

    assert (body["intent"], body["status"]) == ("quiz", "ok")
    assert (body["data"]["accepted"], body["data"]["difficulty"]) == (2, "hard")
    assert question_count(db) == before + 2
    assert "generate_questions" in [s["name"] for s in body["steps"]]


def test_tutor_request_starts_a_session_that_can_be_fetched(client, course, material):
    body = chat(client, course, "Teach me about heaps").json()

    assert (body["intent"], body["status"]) == ("tutor", "ok")
    session = client.get(f"/api/tutor/sessions/{body['data']['session_id']}")
    assert session.status_code == 200 and len(session.json()["turns"]) == 1


def test_tutor_request_without_material_fails_politely_and_is_logged_as_failed(client, course):
    response = chat(client, course, "Teach me about heaps")

    assert response.status_code == 200  # a friendly reply, not a server error
    body = response.json()
    assert body["status"] == "failed" and body["reply"].startswith("I couldn't complete that")
    assert body["steps"][-1]["name"] == "start_tutor_session" and body["steps"][-1]["ok"] is False
    assert client.get("/api/agent/runs").json()[0]["status"] == "failed"


def test_study_request_retrieves_and_answers(client, course, material, monkeypatch):
    chunk = SimpleNamespace(
        document_id=material.id, document_filename="notes.pdf", page_number=1, similarity=0.9,
        content="A binary heap stores the smallest element at the root.",
    )
    monkeypatch.setattr(retriever, "retrieve", lambda db, question, user_id, course_id=None, top_k=5: [chunk])

    body = chat(client, course, "Explain how a binary heap works").json()

    assert (body["intent"], body["status"]) == ("study", "ok")
    assert "binary heap stores the smallest element" in body["reply"]
    assert body["data"]["sources"][0]["document_filename"] == "notes.pdf"


def test_unknown_request_gets_help_and_no_tool_call(client, course):
    body = chat(client, course, "hello there").json()
    assert (body["intent"], body["agent"]) == ("unknown", "none")
    assert [s["kind"] for s in body["steps"]] == ["classify", "route"]


def test_runs_are_listed_newest_first(client, course):
    chat(client, course, "hello")
    chat(client, course, "How am I doing?")
    messages = [r["message"] for r in client.get("/api/agent/runs").json()]
    assert messages == ["How am I doing?", "hello"]


def test_the_tool_list_and_request_validation(client, course):
    assert [t["name"] for t in client.get("/api/agent/tools").json()] == [
        "search_knowledge", "compose_answer", "generate_questions", "start_tutor_session", "get_weak_topics",
    ]
    assert client.post("/api/agent/chat", json={"message": "", "course_id": course.id}).status_code == 422


# ---- Automatic evaluation --------------------------------------------------------------------


def test_an_evaluation_run_stores_every_metric_and_can_be_listed(client, db, user, course, material, monkeypatch):
    chunks = [c for c in material.chunks]

    def perfect(db, query, user_id, course_id=None, top_k=5):  # stands in for the pgvector search only
        ranked = sorted(chunks, key=lambda c: query not in c.content)
        return [SimpleNamespace(content=c.content) for c in ranked[:top_k]]

    monkeypatch.setattr(retriever, "retrieve", perfect)

    response = client.post("/api/evaluation/run", json={"course_id": course.id, "sample_size": 3})

    assert response.status_code == 200, response.text
    metrics = {m["name"]: m["value"] for m in response.json()["metrics"]}
    assert len(metrics) == 9
    assert metrics["retrieval.hit_at_1"] == 1.0 and metrics["quiz.validity_rate"] == 1.0
    assert metrics["quiz.grounding_rate"] == 1.0 and metrics["tutor.chunk_coverage"] == 1.0

    user.role = UserRole.ADMIN  # the run history is for owners (0.20.5); starting a run above needed no such role
    db.commit()
    (stored,) = client.get("/api/evaluation/runs").json()
    assert stored["id"] == response.json()["id"] and len(stored["metrics"]) == 9


def test_an_evaluation_run_does_not_pollute_the_question_bank(client, db, course, material, monkeypatch):
    monkeypatch.setattr(retriever, "retrieve", lambda db, query, user_id, course_id=None, top_k=5: [])
    before = question_count(db)
    assert client.post("/api/evaluation/run", json={"course_id": course.id}).status_code == 200
    assert question_count(db) == before


def test_evaluating_a_course_with_no_material_is_a_404_and_the_size_is_validated(client, course):
    assert client.post("/api/evaluation/run", json={"course_id": course.id}).status_code == 404
    assert client.post("/api/evaluation/run", json={"course_id": course.id, "sample_size": 0}).status_code == 422


# ---- Coding sandbox ---------------------------------------------------------------------------

SUM_EVEN = "def sum_even(numbers):\n    return sum(n for n in numbers if n % 2 == 0)\n"


def test_coding_is_off_by_default_and_submitting_is_refused(client, course):
    assert client.get("/api/coding/status").json() == {"enabled": False, "allowed": False}
    first = client.get("/api/coding/questions").json()[0]
    response = client.post(f"/api/coding/questions/{first['id']}/submit", json={"code": SUM_EVEN})
    assert response.status_code == 403 and "CODE_EXECUTION_ENABLED" in response.json()["detail"]


def test_a_question_exposes_only_its_visible_examples(client, course):
    questions = client.get("/api/coding/questions").json()
    assert [q["function_name"] for q in questions] == ["sum_even", "is_palindrome", "fizzbuzz", "reverse_words"]

    detail = client.get(f"/api/coding/questions/{questions[0]['id']}").json()

    assert len(detail["examples"]) == 2 and "test_cases" not in detail
    assert detail["starter_code"].startswith("def sum_even")


@pytest.fixture
def coding_on(monkeypatch, db, user):
    from app.services import coding_service

    user.role = UserRole.ADMIN  # only an owner may run code (0.27.0)
    db.commit()

    monkeypatch.setattr(coding_service.settings, "code_execution_enabled", True)


def test_a_correct_submission_is_judged_stored_and_listed(client, course, coding_on):
    question_id = client.get("/api/coding/questions").json()[0]["id"]

    response = client.post(f"/api/coding/questions/{question_id}/submit", json={"code": SUM_EVEN})

    assert response.status_code == 200, response.text
    body = response.json()
    assert (body["status"], body["passed"], body["total"]) == ("passed", 5, 5)
    assert [c["visible"] for c in body["cases"]] == [True, True, False, False, False]

    (history,) = client.get(f"/api/coding/questions/{question_id}/submissions").json()
    assert (history["id"], history["status"], history["passed"]) == (body["id"], "passed", 5)


def test_a_wrong_submission_fails_with_feedback_and_hides_hidden_cases(client, course, coding_on):
    question_id = client.get("/api/coding/questions").json()[0]["id"]

    body = client.post(f"/api/coding/questions/{question_id}/submit", json={"code": "def sum_even(numbers):\n    return sum(numbers)\n"}).json()

    assert body["status"] == "failed" and "expected 6 but got 10" in body["feedback"]
    hidden = [c for c in body["cases"] if not c["visible"]]
    assert all(c["args"] is None and c["expected"] is None and c["got"] is None for c in hidden)


def test_coding_edge_cases_unknown_question_and_oversized_code(client, course, coding_on):
    assert client.post("/api/coding/questions/999/submit", json={"code": SUM_EVEN}).status_code == 404
    assert client.get("/api/coding/questions/999").status_code == 404
    question_id = client.get("/api/coding/questions").json()[0]["id"]
    assert client.post(f"/api/coding/questions/{question_id}/submit", json={"code": "x" * 20_001}).status_code == 422
