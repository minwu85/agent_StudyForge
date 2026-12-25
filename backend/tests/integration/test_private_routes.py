"""Every private route requires a user, and one user can never reach another's data (0.20.2).

Two layers. The route inventory walks the real application, so a route added later without protection fails here with
its own name. The two-user tests then use real rows: Ana (the shared `client`) and Bo (a second browser) each own
data, and every route that takes an id or lists things is checked from Bo's side. Someone else's row answers 404, not
403, so its existence is not revealed.
"""

import re

import pytest
from fastapi.routing import iter_route_contexts
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models.document import Document
from app.models.question import Question
from app.models.user import UserRole
from app.rag import retriever, vector_store
from app.rag.vector_store import owned_chunks
from tests.integration.conftest import make_user, sign_in
from tests.integration.test_quiz_flow import correct_answers, create_quiz, submit

# The only routes an anonymous visitor may call. Anything else must answer 401.
PUBLIC = {
    ("GET", "/api/health"),
    ("POST", "/api/auth/register"),
    ("POST", "/api/auth/login"),
}


def all_routes():
    # FastAPI keeps an included router as one entry of app.routes; this walks into them (found at 0.27.0).
    for route in iter_route_contexts(app.routes):
        if route.path.startswith("/api/"):
            for method in sorted(route.methods - {"HEAD", "OPTIONS"}):
                yield method, route.path.replace(":path}", "}")  # the schema writes {topic:path} as {topic}


def test_the_inventory_sees_the_whole_application():
    """If the walk above stops finding routes, the test below would pass by checking nothing."""
    found = set(all_routes())
    assert len(found) >= 70
    assert found == {(method.upper(), path) for path, operations in app.openapi()["paths"].items() for method in operations}


@pytest.mark.parametrize("method, path", sorted(all_routes()))
def test_every_route_is_private_unless_it_is_on_the_public_list(bare_client, method, path):
    url = re.sub(r"\{[^}]+\}", "1", path)
    response = bare_client.request(method, url, json={})
    if (method, path) in PUBLIC:
        assert response.status_code != 401, f"{method} {path} is on the public list but answers 401"
    else:
        assert response.status_code == 401, f"{method} {path} answered {response.status_code} to a visitor: it is not protected"


def test_the_public_list_only_names_routes_that_exist():
    assert PUBLIC <= set(all_routes())


@pytest.fixture
def bo(db, bare_client, user):
    """A second signed-in browser, for a different person than `client`."""
    other = make_user(db, email="bo@example.com", name="Bo")
    return sign_in(db, TestClient(app), other)


# --- quizzes, results, memory ------------------------------------------------------------------------------------------


def test_another_user_cannot_open_submit_or_review_a_quiz(client, bo, db, course):
    quiz = create_quiz(client, question_count=3)
    correct = correct_answers(db)
    assert submit(client, quiz, correct, ["right", "wrong", "right"]).status_code == 200

    for method, url in [
        ("get", f"/api/quizzes/{quiz['id']}"),
        ("post", f"/api/quizzes/{quiz['id']}/submit"),
        ("get", f"/api/results/{quiz['id']}"),
        ("get", f"/api/results/{quiz['id']}/review"),
    ]:
        response = getattr(bo, method)(url, **({"json": {"answers": []}} if method == "post" else {}))
        assert response.status_code == 404, url
    assert client.get(f"/api/results/{quiz['id']}").status_code == 200  # still Ana's


def test_a_quiz_cannot_be_submitted_by_someone_else_even_before_it_is_finished(client, bo, course):
    quiz = create_quiz(client, question_count=2)
    assert bo.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": []}).status_code == 404
    assert client.get(f"/api/quizzes/{quiz['id']}").json()["status"] == "in_progress"  # untouched


def test_each_user_has_their_own_history_dashboard_progress_mistakes_and_memory(client, bo, db, course):
    quiz = create_quiz(client, question_count=4)
    submit(client, quiz, correct_answers(db), ["wrong"] * 4)

    assert client.get("/api/history").json()["total"] == 1
    assert client.get("/api/dashboard").json()["total_quizzes"] == 1
    assert client.get("/api/progress").json()["total_quizzes"] == 1
    assert client.get("/api/mistakes").json()["total"] == 4
    assert client.get("/api/memory/profile").json()["weak_topics"]

    assert bo.get("/api/history").json() == {"total": 0, "items": []}
    dashboard = bo.get("/api/dashboard").json()
    assert (dashboard["total_quizzes"], dashboard["open_mistakes"], dashboard["recent_quizzes"]) == (0, 0, [])
    assert bo.get("/api/progress").json()["total_quizzes"] == 0
    assert bo.get("/api/mistakes").json()["total"] == 0
    memory = bo.get("/api/memory/profile").json()
    assert memory["weak_topics"] == memory["strong_topics"] == memory["recent_mistakes"] == []


def test_two_users_practising_the_same_topic_keep_separate_memory(client, bo, db, course):
    topic = db.scalars(select(Question.topic)).first()
    for browser, plan in ((client, ["right"]), (bo, ["wrong"])):
        quiz = create_quiz(browser, question_count=1, topic=topic)
        submit(browser, quiz, correct_answers(db), plan)

    ana = client.get("/api/memory/profile").json()
    bos = bo.get("/api/memory/profile").json()
    assert [t["topic"] for t in ana["strong_topics"]] == [topic] and ana["weak_topics"] == []
    assert [t["topic"] for t in bos["weak_topics"]] == [topic] and bos["strong_topics"] == []


def test_another_user_cannot_start_a_practice_quiz_from_my_mistakes(client, bo, db, course):
    quiz = create_quiz(client, question_count=3)
    submit(client, quiz, correct_answers(db), ["wrong"] * 3)
    assert client.post("/api/mistakes/practice", json={"question_count": 3}).status_code == 200
    assert bo.post("/api/mistakes/practice", json={"question_count": 3}).status_code == 404


# --- documents and retrieval -------------------------------------------------------------------------------------------


def test_documents_belong_to_their_owner(client, bo, db, course, material):
    assert [d["id"] for d in client.get("/api/documents").json()] == [material.id]
    assert bo.get("/api/documents").json() == []
    assert bo.get(f"/api/documents/{material.id}").status_code == 404
    assert bo.delete(f"/api/documents/{material.id}").status_code == 404
    assert db.get(Document, material.id) is not None  # Bo's delete did not touch it
    assert client.get(f"/api/documents/{material.id}").status_code == 200


def test_the_chunk_query_only_returns_the_callers_own_passages(client, bo, db, course, material):
    bos_id = db.scalars(select(Document.user_id).where(Document.id == material.id)).one() + 1
    # Ana's material has chunks; asked for as Bo, the filter returns none, asked for as Ana it returns all three.
    assert len(db.execute(owned_chunks(material.user_id)).unique().scalars().all()) == 3
    assert db.execute(owned_chunks(bos_id)).unique().scalars().all() == []
    assert db.execute(owned_chunks(bos_id, course_id=course.id)).unique().scalars().all() == []


@pytest.fixture
def fake_search(monkeypatch):
    """pgvector's `<=>` does not exist in SQLite. Everything else stays real, including the owner filter in `owned_chunks`."""
    monkeypatch.setattr(retriever, "embed_query", lambda text: [0.0] * 384)
    monkeypatch.setattr(
        vector_store,
        "search_chunks",
        lambda db, embedding, user_id, course_id=None, top_k=5: [
            (chunk, 0.1) for chunk in db.execute(owned_chunks(user_id, course_id)).unique().scalars().all()[:top_k]
        ],
    )


def test_study_chat_and_search_never_return_another_users_passages(client, bo, course, material, fake_search):
    body = {"question": "what is a heap?", "course_id": course.id}
    assert client.post("/api/study/chat", json=body).json()["sources"]
    assert bo.post("/api/study/chat", json=body).json()["sources"] == []
    assert client.post("/api/documents/search", json={"query": "heap", "course_id": course.id}).json()
    assert bo.post("/api/documents/search", json={"query": "heap", "course_id": course.id}).json() == []


def test_the_agents_chat_and_runs_are_private_and_cannot_read_other_users_material(client, bo, course, material, fake_search):
    reply = client.post("/api/agent/chat", json={"message": "what is a binary heap?", "course_id": course.id}).json()
    assert reply["status"] == "ok" and reply["data"]["sources"]
    bos = bo.post("/api/agent/chat", json={"message": "what is a binary heap?", "course_id": course.id}).json()
    assert not bos["data"].get("sources")
    assert [r["id"] for r in client.get("/api/agent/runs").json()] == [reply["run_id"]]
    assert [r["id"] for r in bo.get("/api/agent/runs").json()] == [bos["run_id"]]


# --- generated questions and the tutor -----------------------------------------------------------------------------------


def test_questions_made_from_my_documents_are_mine_but_the_library_is_shared(client, bo, db, course, material):
    library = {q.id for q in db.scalars(select(Question))}
    made = client.post("/api/quizzes/generate-questions", json={"course_id": course.id, "difficulty": "easy", "question_count": 2, "topic": "Mine"})
    assert made.status_code == 200 and made.json()["accepted"]
    mine = {q["id"] for q in made.json()["accepted"]}
    assert {q.user_id for q in db.scalars(select(Question).where(Question.id.in_(mine)))} == {material.user_id}

    assert "Mine" in {t["topic"] for t in client.get("/api/questions/topics").json()}
    assert "Mine" not in {t["topic"] for t in bo.get("/api/questions/topics").json()}
    assert bo.post("/api/quizzes", json={"question_count": 2, "topic": "Mine"}).status_code == 404  # nothing of Bo's matches
    assert client.post("/api/quizzes", json={"question_count": 2, "topic": "Mine"}).status_code == 200
    # the seeded library is the same for both
    assert sum(t["question_count"] for t in bo.get("/api/questions/topics").json()) == len(library)
    assert "Mine" not in {t["topic"] for t in bo.get("/api/questions/topics/overview").json()}


def test_another_user_cannot_generate_questions_or_a_tutor_session_from_my_documents(client, bo, course, material):
    generated = bo.post("/api/quizzes/generate-questions", json={"course_id": course.id, "difficulty": "easy", "question_count": 2})
    assert generated.status_code == 200 and generated.json()["accepted"] == []
    assert bo.post("/api/tutor/sessions", json={"course_id": course.id}).status_code == 404
    assert client.post("/api/tutor/sessions", json={"course_id": course.id}).status_code == 200


def test_a_tutor_session_belongs_to_the_person_who_started_it(client, bo, course, material):
    session = client.post("/api/tutor/sessions", json={"course_id": course.id}).json()
    for method, url, kwargs in [
        ("get", f"/api/tutor/sessions/{session['id']}", {}),
        ("post", f"/api/tutor/sessions/{session['id']}/answer", {"json": {"selected_answer": "A"}}),
        ("post", f"/api/tutor/sessions/{session['id']}/hint", {}),
    ]:
        assert getattr(bo, method)(url, **kwargs).status_code == 404, url
    assert client.get(f"/api/tutor/sessions/{session['id']}").json()["questions_asked"] == 0  # Bo's answer did not count


# --- coding --------------------------------------------------------------------------------------------------------------


def test_code_submissions_are_private(client, bo, db, user, course, monkeypatch):
    from app.services import coding_service

    monkeypatch.setattr(coding_service.settings, "code_execution_enabled", True)
    user.role = UserRole.ADMIN  # only an owner may run code (0.27.0)
    db.commit()
    question = client.get("/api/coding/questions").json()[0]
    code = client.get(f"/api/coding/questions/{question['id']}").json()["starter_code"]
    assert client.post(f"/api/coding/questions/{question['id']}/submit", json={"code": code}).status_code == 200
    assert len(client.get(f"/api/coding/questions/{question['id']}/submissions").json()) == 1
    assert bo.get(f"/api/coding/questions/{question['id']}/submissions").json() == []
    # the problems themselves are the shared library
    assert [q["id"] for q in bo.get("/api/coding/questions").json()] == [q["id"] for q in client.get("/api/coding/questions").json()]


def test_the_owner_comes_from_the_session_never_from_the_request(client, bo, db, course):
    quiz = client.post("/api/quizzes", json={"question_count": 2, "user_id": 999, "owner": "bo@example.com"}).json()
    from app.models.quiz import Quiz

    assert db.get(Quiz, quiz["id"]).user_id != 999
    assert bo.get(f"/api/quizzes/{quiz['id']}").status_code == 404


# --- the gaps the first round of injected bugs found --------------------------------------------------------------------


def test_an_unfinished_quiz_is_only_offered_to_the_person_who_started_it(client, bo, course):
    quiz = create_quiz(client, question_count=2)
    ana = client.get("/api/dashboard").json()
    assert ana["in_progress"]["id"] == quiz["id"] and ana["next_step"]["kind"] == "resume"

    bos = bo.get("/api/dashboard").json()
    assert bos["in_progress"] is None and bos["next_step"]["kind"] != "resume"


def test_an_uploaded_document_and_its_passages_are_owned_by_the_uploader(client, bo, db, course, tmp_path, monkeypatch):
    from app.config import settings
    from app.models.document import EMBEDDING_DIMENSIONS, DocumentChunk
    from app.rag import pipeline
    from tests.integration.test_documents_flow import SENTENCES, make_pdf, upload

    monkeypatch.setattr(pipeline, "embed_texts", lambda texts: [[0.0] * EMBEDDING_DIMENSIONS for _ in texts])
    monkeypatch.setattr(settings, "storage_dir", str(tmp_path / "documents"))

    document = upload(client, course, make_pdf(SENTENCES), week_id=course.weeks[0].id).json()
    owner = db.get(Document, document["id"]).user_id
    assert owner is not None
    assert {chunk.user_id for chunk in db.scalars(select(DocumentChunk))} == {owner}  # every passage inherits the owner

    assert bo.get(f"/api/documents/{document['id']}").status_code == 404
    assert [d["id"] for d in client.get("/api/documents").json()] == [document["id"]]
