"""GET /api/questions/topics/overview: what each topic holds (stage 16). Real routes and SQL on in-memory SQLite."""

import json

from sqlalchemy import select

from app.database.seed import SAMPLE_QUESTIONS, WEEKS
from app.models.question import Question


def overview(client):
    response = client.get("/api/questions/topics/overview")
    assert response.status_code == 200, response.text
    return {entry["topic"]: entry for entry in response.json()}


def test_each_topic_counts_its_questions_by_difficulty(client, course):
    topics = overview(client)

    assert set(topics) == {topic for _, _, topic in WEEKS}
    for name, entry in topics.items():
        expected = [q for q in SAMPLE_QUESTIONS if q["topic"] == name]
        assert entry["question_count"] == len(expected)
        assert sum(entry["by_difficulty"].values()) == entry["question_count"]
        assert entry["by_difficulty"]["hard"] == sum(1 for q in expected if q["difficulty"].value == "hard")
    # The built-in bank has no hard Web Development question, so a missing level is a zero, not an absent key.
    assert topics["Web Development"]["by_difficulty"] == {"easy": 3, "medium": 3, "hard": 0}


def test_each_topic_names_its_week(client, course):
    topics = overview(client)

    for number, title, topic in WEEKS:
        assert [(w["week_number"], w["title"]) for w in topics[topic]["weeks"]] == [(number, title)]


def test_samples_are_a_few_real_questions_and_never_carry_answers(client, course):
    topics = overview(client)

    for name, entry in topics.items():
        texts = [q["question_text"] for q in SAMPLE_QUESTIONS if q["topic"] == name]
        assert entry["samples"] == texts[:3]  # the first three, in a stable order
    assert "correct_answer" not in json.dumps(topics) and "explanation" not in json.dumps(topics)


def test_generated_questions_are_counted_as_coming_from_documents(client, course, material):
    generated = client.post(
        "/api/quizzes/generate-questions", json={"course_id": course.id, "topic": "Notes", "question_count": 2}
    ).json()
    assert len(generated["accepted"]) == 2

    topics = overview(client)

    assert topics["Notes"]["from_documents"] == 2 and topics["Notes"]["question_count"] == 2
    assert all(entry["from_documents"] == 0 for name, entry in topics.items() if name != "Notes")


def test_a_topic_spread_over_two_weeks_lists_each_week_once_in_week_order(client, db, course):
    databases = db.scalars(select(Question).where(Question.topic == "Databases").order_by(Question.id)).all()
    week_one, week_three = course.weeks[0], course.weeks[2]
    # The lowest-numbered question stays in week 3 and a later one moves to week 1, so id order is the wrong week order.
    databases[-1].week_id = week_one.id
    db.commit()

    weeks = overview(client)["Databases"]["weeks"]

    assert [w["week_number"] for w in weeks] == [week_one.week_number, week_three.week_number]
