"""The study plan over real rows (0.22.2): submitted quizzes, levels, mistakes, documents, two people."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models.quiz import Quiz
from app.services import study_plan_service
from tests.integration.conftest import make_user, sign_in
from tests.integration.test_quiz_flow import correct_answers, create_quiz, submit


def get_plan(client):
    response = client.get("/api/plan")
    assert response.status_code == 200, response.text
    return response.json()


def take(client, db, how, **quiz_filters):
    quiz = create_quiz(client, **quiz_filters)
    response = submit(client, quiz, correct_answers(db), [how] * quiz["question_count"])
    assert response.status_code == 200, response.text
    return quiz


def a_topic(client) -> str:
    return client.get("/api/questions/topics").json()[0]["topic"]


def test_a_new_person_is_offered_one_new_topic_and_an_upload(client, course):
    plan = get_plan(client)

    assert [t["kind"] for t in plan["tasks"]] == ["new", "upload"]
    assert plan["done_today"] == [] and plan["upcoming"] == [] and plan["has_level"] is False
    assert plan["date"] == datetime.now(timezone.utc).date().isoformat()


def test_a_topic_uses_its_own_level_and_the_rest_the_overall_one(client, course):
    names = [t["topic"] for t in client.get("/api/questions/topics").json()]
    assert client.put("/api/skills/overall", json={"level": 3}).status_code == 200
    first = get_plan(client)["tasks"][0]
    assert (first["topic"], first["level_name"]) == (names[0], "Competent")  # a chosen start, no topic rated yet

    for topic, level in [(names[-1], 1), (names[-2], 5)]:
        assert client.put(f"/api/skills/topics/{topic}", json={"level": level}).status_code == 200

    first = get_plan(client)["tasks"][0]
    assert (first["topic"], first["level_name"], first["difficulty"]) == (names[-1], "Beginner", "easy")


def test_every_link_to_a_quiz_makes_a_quiz(client, course):
    for level in (1, 2, 3):
        assert client.put("/api/skills/overall", json={"level": level}).status_code == 200
        task = get_plan(client)["tasks"][0]
        body = {"topic": task["topic"], "difficulty": task["difficulty"], "question_count": 10}
        assert client.post("/api/quizzes", json=body).status_code in (200, 201), task


def test_a_finished_quiz_moves_the_topic_to_done_today_and_brings_it_back_later(client, db, user, course, material):
    topic = a_topic(client)
    take(client, db, "right", topic=topic, question_count=2)

    plan = get_plan(client)

    assert plan["done_today"] == [{"topic": topic, "correct": 2, "answered": 2}]
    assert topic not in [t["topic"] for t in plan["tasks"]]
    # Two right answers have also rated the topic by now.
    assert plan["upcoming"] == [{"topic": topic, "due_in_days": 2, "score_percentage": 100.0, "level_name": "Beginner"}]
    assert plan["has_level"] is True

    later = study_plan_service.get_plan(db, user.id, datetime.now(timezone.utc).date() + timedelta(days=2))
    assert later.tasks[0].kind == "review" and later.tasks[0].topic == topic and later.done_today == []


def test_a_failed_quiz_shows_up_as_mistakes_now_and_a_review_tomorrow(client, db, user, course, material):
    topic = a_topic(client)
    take(client, db, "wrong", topic=topic, question_count=2)

    plan = get_plan(client)

    assert plan["tasks"][0]["kind"] == "mistakes" and plan["tasks"][0]["reason"].startswith("2 questions")
    assert plan["upcoming"][0]["due_in_days"] == 1
    tomorrow = study_plan_service.get_plan(db, user.id, datetime.now(timezone.utc).date() + timedelta(days=1))
    assert [t.kind for t in tomorrow.tasks][:2] == ["mistakes", "review"]
    assert tomorrow.tasks[1].reason == "You got 0 of 2 right yesterday, so it comes back soon."


def test_passing_on_separate_days_lengthens_the_wait(client, db, course):
    topic = a_topic(client)
    first = take(client, db, "right", topic=topic, question_count=1)
    row = db.scalars(select(Quiz).where(Quiz.id == first["id"])).one()
    row.completed_at = row.completed_at - timedelta(days=3)
    db.commit()
    take(client, db, "right", topic=topic, question_count=1)

    assert get_plan(client)["upcoming"][0]["due_in_days"] == 4


def test_an_unfinished_quiz_is_first_and_leaves_the_boxes_alone(client, course):
    quiz = create_quiz(client, question_count=3)

    plan = get_plan(client)

    assert plan["tasks"][0]["kind"] == "resume" and plan["tasks"][0]["link"] == f"/quiz/{quiz['id']}"
    assert plan["done_today"] == [] and plan["upcoming"] == []


def test_one_persons_plan_holds_nothing_of_anothers(client, db, course, material):
    topic = a_topic(client)
    take(client, db, "wrong", topic=topic, question_count=2)
    create_quiz(client, question_count=2)
    client.put("/api/skills/overall", json={"level": 4})
    bo = sign_in(db, TestClient(app), make_user(db, email="bo@example.com", name="Bo"))

    plan = get_plan(bo)

    assert [t["kind"] for t in plan["tasks"]] == ["new", "upload"]  # Ana's document is not Bo's
    assert plan["done_today"] == [] and plan["upcoming"] == [] and plan["has_level"] is False
    assert plan["tasks"][0]["level_name"] is None
    assert [t["kind"] for t in get_plan(client)["tasks"]][:2] == ["resume", "mistakes"]
