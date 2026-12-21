"""Rename, archive, delete, retake and bulk actions on my quizzes, and the search and archive filters (0.20.3)."""

import pytest
from sqlalchemy import select

from app.models.memory import LearningProfile, Mistake
from app.models.question import Question
from app.models.quiz import Quiz, QuizQuestion
from tests.integration.conftest import make_user, sign_in
from tests.integration.test_quiz_flow import correct_answers, create_quiz, submit
from app.main import app
from fastapi.testclient import TestClient


@pytest.fixture
def bo(db, bare_client, user):
    return sign_in(db, TestClient(app), make_user(db, email="bo@example.com", name="Bo"))


def history(browser, **params):
    response = browser.get("/api/history", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def titles(browser, **params):
    return [item["display_title"] for item in history(browser, **params)["items"]]


# --- titles --------------------------------------------------------------------------------------------------------------


def test_a_quiz_can_be_given_a_title_when_it_is_created_and_the_list_shows_it(client, course):
    quiz = create_quiz(client, question_count=2, title="  Midterm   prep ")
    assert quiz["title"] == "Midterm prep"  # spaces collapsed, as with names
    assert history(client)["items"][0]["title"] == "Midterm prep"
    assert history(client)["items"][0]["display_title"] == "Midterm prep"


def test_a_title_wins_over_the_topic_when_a_quiz_has_both(client, db, course):
    topic = db.scalars(select(Question.topic)).first()
    create_quiz(client, question_count=1, topic=topic, title="My own name")
    item = history(client)["items"][0]
    assert (item["topic"], item["title"], item["display_title"]) == (topic, "My own name", "My own name")


def test_without_a_title_the_list_falls_back_to_the_topic_and_then_to_mixed_quiz(client, db, course):
    topic = db.scalars(select(Question.topic)).first()
    create_quiz(client, question_count=1, topic=topic)
    create_quiz(client, question_count=1)
    assert titles(client) == ["Mixed quiz", topic]  # newest first
    assert all(item["title"] is None for item in history(client)["items"])


@pytest.mark.parametrize("bad", ["x" * 121])
def test_a_title_that_is_too_long_is_refused(client, course, bad):
    assert client.post("/api/quizzes", json={"question_count": 1, "title": bad}).status_code == 422


def test_a_quiz_is_renamed_and_the_title_can_be_cleared(client, course):
    quiz = create_quiz(client, question_count=1, title="Old")
    renamed = client.patch(f"/api/quizzes/{quiz['id']}", json={"title": "  New   name "})
    assert renamed.status_code == 200 and renamed.json()["title"] == "New name"

    cleared = client.patch(f"/api/quizzes/{quiz['id']}", json={"title": None})
    assert cleared.json()["title"] is None
    blank = client.patch(f"/api/quizzes/{quiz['id']}", json={"title": "   "})
    assert blank.json()["title"] is None  # blank means no title


def test_a_patch_without_a_title_leaves_the_title_alone(client, course):
    quiz = create_quiz(client, question_count=1, title="Keep me")
    client.patch(f"/api/quizzes/{quiz['id']}", json={"archived": True})
    assert client.get(f"/api/quizzes/{quiz['id']}").json()["title"] == "Keep me"


def test_a_patch_cannot_change_anything_but_the_title_and_archive_state(client, db, course):
    quiz = create_quiz(client, question_count=2)
    client.patch(f"/api/quizzes/{quiz['id']}", json={"status": "completed", "score": 99, "user_id": 5, "question_count": 50})
    row = db.get(Quiz, quiz["id"])
    db.refresh(row)
    assert (row.status.value, row.score, row.question_count) == ("in_progress", None, 2) and row.user_id != 5


# --- archive ---------------------------------------------------------------------------------------------------------------


def test_archiving_hides_a_quiz_from_the_default_list_and_restoring_brings_it_back(client, course):
    first = create_quiz(client, question_count=1, title="A")
    create_quiz(client, question_count=1, title="B")

    assert client.patch(f"/api/quizzes/{first['id']}", json={"archived": True}).status_code == 200
    assert titles(client) == ["B"]
    assert titles(client, archived="only") == ["A"]
    assert sorted(titles(client, archived="include")) == ["A", "B"]
    archived_item = history(client, archived="only")["items"][0]
    assert archived_item["archived"] is True

    client.patch(f"/api/quizzes/{first['id']}", json={"archived": False})
    assert sorted(titles(client)) == ["A", "B"] and history(client)["items"][1]["archived"] is False


def test_totals_follow_the_archive_filter(client, course):
    quiz = create_quiz(client, question_count=1)
    create_quiz(client, question_count=1)
    client.patch(f"/api/quizzes/{quiz['id']}", json={"archived": True})
    assert history(client)["total"] == 1
    assert history(client, archived="include")["total"] == 2
    assert history(client, archived="only")["total"] == 1


def test_an_archived_quiz_still_counts_in_progress_and_memory_but_is_not_offered_to_resume(client, db, course):
    done = create_quiz(client, question_count=3)
    submit(client, done, correct_answers(db), ["right", "wrong", "right"])
    open_quiz = create_quiz(client, question_count=2)
    client.patch(f"/api/quizzes/{done['id']}", json={"archived": True})
    client.patch(f"/api/quizzes/{open_quiz['id']}", json={"archived": True})

    assert client.get("/api/progress").json()["total_quizzes"] == 1  # still counted
    dashboard = client.get("/api/dashboard").json()
    assert dashboard["total_quizzes"] == 1 and dashboard["recent_quizzes"] == []
    assert dashboard["in_progress"] is None and dashboard["next_step"]["kind"] != "resume"


# --- search ----------------------------------------------------------------------------------------------------------------


def test_search_matches_the_title_and_the_topic_ignoring_case(client, db, course):
    topic = db.scalars(select(Question.topic)).first()
    create_quiz(client, question_count=1, title="Heaps drill")
    create_quiz(client, question_count=1, topic=topic)
    create_quiz(client, question_count=1, title="Other")

    assert titles(client, q="HEAPS") == ["Heaps drill"]
    assert titles(client, q=topic[:4].lower()) == [topic]
    assert titles(client, q="nothing like this") == []
    assert history(client, q="heaps")["total"] == 1


def test_search_wildcards_are_taken_literally(client, course):
    create_quiz(client, question_count=1, title="Exam 50% off")
    create_quiz(client, question_count=1, title="Exam 5 of 10")
    assert titles(client, q="50%") == ["Exam 50% off"]
    assert titles(client, q="%") == ["Exam 50% off"]
    assert titles(client, q="_") == []  # no title has an underscore; an unescaped "_" would match everything


def test_search_combines_with_the_other_filters(client, db, course):
    quiz = create_quiz(client, question_count=3, title="Done one")
    submit(client, quiz, correct_answers(db), ["right"] * 3)
    create_quiz(client, question_count=1, title="Done two")
    assert titles(client, q="done", status="completed") == ["Done one"]
    assert titles(client, q="done", status="in_progress") == ["Done two"]


# --- delete ----------------------------------------------------------------------------------------------------------------


def test_deleting_a_quiz_removes_it_its_answers_and_its_mistake_log_but_keeps_topic_memory(client, db, course):
    quiz = create_quiz(client, question_count=4)
    submit(client, quiz, correct_answers(db), ["right", "wrong", "wrong", "right"])
    assert db.query(Mistake).count() == 2 and db.query(LearningProfile).count() >= 1
    profiles_before = [(p.topic, p.attempts, p.correct) for p in db.query(LearningProfile).order_by(LearningProfile.topic)]

    assert client.delete(f"/api/quizzes/{quiz['id']}").status_code == 204
    db.expire_all()
    assert db.get(Quiz, quiz["id"]) is None
    assert db.query(QuizQuestion).count() == 0 and db.query(Mistake).count() == 0
    assert [(p.topic, p.attempts, p.correct) for p in db.query(LearningProfile).order_by(LearningProfile.topic)] == profiles_before
    assert client.get(f"/api/quizzes/{quiz['id']}").status_code == 404
    assert history(client)["total"] == 0 and client.get("/api/progress").json()["total_quizzes"] == 0
    assert client.get("/api/mistakes").json()["total"] == 0  # derived from answers, which are gone


def test_deleting_one_quiz_leaves_the_others_alone(client, db, course):
    keep = create_quiz(client, question_count=2)
    gone = create_quiz(client, question_count=2)
    client.delete(f"/api/quizzes/{gone['id']}")
    assert client.get(f"/api/quizzes/{keep['id']}").status_code == 200
    assert db.query(QuizQuestion).count() == 2


def test_deleting_something_that_does_not_exist_is_a_404(client, course):
    assert client.delete("/api/quizzes/9999").status_code == 404


# --- retake ----------------------------------------------------------------------------------------------------------------


def test_a_retake_is_a_new_unfinished_quiz_with_the_same_questions_and_settings(client, db, course):
    topic = db.scalars(select(Question.topic)).first()
    original = create_quiz(client, question_count=3, topic=topic, title="Round one", time_limit_minutes=7)
    submit(client, original, correct_answers(db), ["right"] * 3)

    response = client.post(f"/api/quizzes/{original['id']}/retake")
    assert response.status_code == 200
    again = response.json()
    assert again["id"] != original["id"] and again["status"] == "in_progress"
    assert (again["title"], again["topic"], again["time_limit_minutes"]) == ("Round one", topic, 7)
    assert sorted(q["question"]["id"] for q in again["quiz_questions"]) == sorted(q["question"]["id"] for q in original["quiz_questions"])
    assert all(q["selected_answer"] is None for q in again["quiz_questions"])  # nothing carried over
    assert client.get(f"/api/results/{original['id']}").status_code == 200  # the first one is untouched


def test_a_retake_asks_the_questions_in_a_new_order(client, db, course, monkeypatch):
    from app.services import quiz_service

    original = create_quiz(client, question_count=5)
    monkeypatch.setattr(quiz_service.random, "shuffle", lambda items: items.reverse())  # a shuffle we can predict
    again = client.post(f"/api/quizzes/{original['id']}/retake").json()
    ids = lambda quiz: [q["question"]["id"] for q in sorted(quiz["quiz_questions"], key=lambda q: q["question_order"])]
    assert ids(again) == list(reversed(ids(original)))
    assert [q["question_order"] for q in again["quiz_questions"]] == [0, 1, 2, 3, 4]


def test_a_retake_can_be_answered_and_counts_on_its_own(client, db, course):
    original = create_quiz(client, question_count=2)
    submit(client, original, correct_answers(db), ["wrong", "wrong"])
    again = client.post(f"/api/quizzes/{original['id']}/retake").json()
    assert submit(client, again, correct_answers(db), ["right", "right"]).status_code == 200
    assert client.get("/api/progress").json()["total_quizzes"] == 2
    assert client.get("/api/mistakes").json()["total"] == 0  # the latest answer to each question was right


def test_retaking_an_unknown_quiz_is_a_404(client, course):
    assert client.post("/api/quizzes/9999/retake").status_code == 404


# --- bulk ------------------------------------------------------------------------------------------------------------------


def make_three(client):
    return [create_quiz(client, question_count=1, title=name)["id"] for name in ("One", "Two", "Three")]


def test_bulk_archive_restore_and_delete(client, course):
    one, two, three = make_three(client)
    assert client.post("/api/quizzes/bulk", json={"ids": [one, two], "action": "archive"}).json() == {"affected": 2, "skipped": 0}
    assert titles(client) == ["Three"]

    assert client.post("/api/quizzes/bulk", json={"ids": [one], "action": "restore"}).json()["affected"] == 1
    assert sorted(titles(client)) == ["One", "Three"]

    assert client.post("/api/quizzes/bulk", json={"ids": [one, three], "action": "delete"}).json() == {"affected": 2, "skipped": 0}
    assert titles(client, archived="include") == ["Two"]


def test_bulk_counts_unknown_and_repeated_ids_as_skipped_or_once(client, course):
    one, *_ = make_three(client)
    result = client.post("/api/quizzes/bulk", json={"ids": [one, one, 9999], "action": "archive"}).json()
    assert result == {"affected": 1, "skipped": 1}  # a repeated id is one quiz; an unknown id is skipped


@pytest.mark.parametrize("body", [{"ids": [], "action": "delete"}, {"ids": [1], "action": "explode"}, {"ids": list(range(201)), "action": "delete"}, {"action": "delete"}])
def test_bulk_refuses_a_malformed_request(client, course, body):
    assert client.post("/api/quizzes/bulk", json=body).status_code == 422


# --- another user's quizzes --------------------------------------------------------------------------------------------------


def test_nobody_can_rename_archive_delete_or_retake_another_users_quiz(client, bo, db, course):
    quiz = create_quiz(client, question_count=2, title="Ana's")
    for method, url, body in [
        ("patch", f"/api/quizzes/{quiz['id']}", {"title": "Mine now"}),
        ("patch", f"/api/quizzes/{quiz['id']}", {"archived": True}),
        ("delete", f"/api/quizzes/{quiz['id']}", None),
        ("post", f"/api/quizzes/{quiz['id']}/retake", None),
    ]:
        response = getattr(bo, method)(url, **({"json": body} if body is not None else {}))
        assert response.status_code == 404, (method, url)
    db.expire_all()
    row = db.get(Quiz, quiz["id"])
    assert row is not None and row.title == "Ana's" and row.archived_at is None


def test_bulk_never_touches_another_users_quizzes_and_does_not_say_whose_they_are(client, bo, db, course):
    mine = create_quiz(bo, question_count=1, title="Bo's")["id"]
    theirs = create_quiz(client, question_count=1, title="Ana's")["id"]

    for action in ("archive", "delete"):
        assert bo.post("/api/quizzes/bulk", json={"ids": [theirs, 9999], "action": action}).json() == {"affected": 0, "skipped": 2}
    db.expire_all()
    row = db.get(Quiz, theirs)
    assert row is not None and row.archived_at is None  # untouched, and "not yours" looks like "not found"

    assert bo.post("/api/quizzes/bulk", json={"ids": [mine, theirs], "action": "archive"}).json() == {"affected": 1, "skipped": 1}


def test_search_and_the_archive_filter_only_look_at_my_own_quizzes(client, bo, course):
    create_quiz(client, question_count=1, title="Secret plan")
    assert titles(bo, q="secret", archived="include") == []


def test_the_search_is_case_insensitive_in_postgresql_too_where_like_is_case_sensitive():
    from sqlalchemy.dialects import postgresql

    from app.repositories.dashboard_repository import history_query

    sql = str(history_query(1, None, None, "Heaps", "exclude").compile(dialect=postgresql.dialect()))
    assert "lower(quizzes.title) LIKE" in sql and "lower(quizzes.topic) LIKE" in sql  # SQLite folds case by itself; PostgreSQL does not
    assert "ESCAPE" in sql  # so a typed % or _ is a letter, not a wildcard
