"""The dashboard and the quiz history, run against real SQL: real quizzes are created, submitted and counted."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.models.document import Document, DocumentStatus
from app.models.question import Question
from app.models.quiz import Quiz
from tests.integration.test_quiz_flow import correct_answers, create_quiz, submit


def finished_quiz(client, db, plan, **filters):
    quiz = create_quiz(client, question_count=len(plan), **filters)
    response = submit(client, quiz, correct_answers(db), plan)
    assert response.status_code == 200, response.text
    return quiz["id"]


def backdate(db, quiz_id, days):
    """Pretend the quiz was finished `days` days ago."""
    quiz = db.get(Quiz, quiz_id)
    when = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)
    quiz.started_at = when - timedelta(minutes=5)
    quiz.completed_at = when
    db.commit()


def add_ready_document(db, course, user):
    db.add(Document(
        user_id=user.id, course_id=course.id, filename="notes.pdf", file_type="pdf", storage_path="notes.pdf",
        status=DocumentStatus.READY, page_count=1, chunk_count=1,
    ))
    db.commit()


# --- dashboard ------------------------------------------------------------------------------------------------

def test_a_fresh_database_asks_for_an_upload(client, course):
    data = client.get("/api/dashboard").json()

    assert data["total_quizzes"] == 0 and data["average_score_percentage"] == 0
    assert data["best_score_percentage"] is None and data["streak_days"] == 0
    assert data["in_progress"] is None and data["recent_quizzes"] == []
    assert data["questions_in_bank"] > 0 and data["documents_ready"] == 0
    assert data["next_step"]["kind"] == "upload"
    assert len(data["activity"]) == 14 and all(d["quizzes"] == 0 for d in data["activity"])


def test_a_document_that_is_not_ready_does_not_count(client, db, course, user):
    db.add(Document(user_id=user.id, course_id=course.id, filename="x.pdf", file_type="pdf", storage_path="x", status=DocumentStatus.FAILED))
    db.commit()
    assert client.get("/api/dashboard").json()["documents_ready"] == 0


def test_with_material_the_first_suggestion_is_a_quiz(client, db, course, user):
    add_ready_document(db, course, user)
    data = client.get("/api/dashboard").json()
    assert data["documents_ready"] == 1 and data["next_step"]["kind"] == "first_quiz"


def test_an_unfinished_quiz_is_offered_for_resuming(client, db, course, user):
    add_ready_document(db, course, user)
    quiz = create_quiz(client, topic="Databases", question_count=3)

    data = client.get("/api/dashboard").json()
    assert data["in_progress"]["id"] == quiz["id"]
    assert data["in_progress"]["score_percentage"] is None
    assert data["next_step"] == {
        "kind": "resume", "title": "Finish your quiz", "link": f"/quiz/{quiz['id']}",
        "description": data["next_step"]["description"],
    }
    assert data["recent_quizzes"] == [] and data["total_quizzes"] == 0  # unfinished quizzes are not "completed"


def test_completed_quizzes_feed_the_numbers(client, db, course, user):
    add_ready_document(db, course, user)
    finished_quiz(client, db, ["right", "right", "right", "right"])    # 100%
    finished_quiz(client, db, ["right", "wrong", "wrong", "wrong"])    # 25%

    data = client.get("/api/dashboard").json()
    assert data["total_quizzes"] == 2
    assert data["average_score_percentage"] == 62.5
    assert data["best_score_percentage"] == 100.0
    assert data["quizzes_this_week"] == 2
    assert data["streak_days"] == 1
    assert data["activity"][-1]["quizzes"] == 2
    assert [q["score_percentage"] for q in data["recent_quizzes"]] == [25.0, 100.0]  # newest first


def test_a_weak_topic_becomes_the_next_step_with_an_encoded_link(client, db, course, user):
    add_ready_document(db, course, user)
    finished_quiz(client, db, ["wrong"] * 4, topic="Databases")

    step = client.get("/api/dashboard").json()["next_step"]
    assert step["kind"] == "practice_weak" and step["title"] == "Practice Databases"
    assert step["link"].startswith("/quiz/setup?topic=Databases&difficulty=")


def test_the_streak_counts_back_from_today_and_stops_at_a_gap(client, db, course, user):
    add_ready_document(db, course, user)
    for days in (0, 1, 2, 4):
        backdate(db, finished_quiz(client, db, ["right", "right"]), days)

    data = client.get("/api/dashboard").json()
    assert data["streak_days"] == 3
    assert data["quizzes_this_week"] == 4
    assert sum(d["quizzes"] for d in data["activity"]) == 4


def test_a_quiz_finished_a_while_ago_still_counts_in_the_totals_but_not_this_week(client, db, course):
    quiz_id = finished_quiz(client, db, ["right", "right"])
    backdate(db, quiz_id, 20)

    data = client.get("/api/dashboard").json()
    assert data["total_quizzes"] == 1 and data["quizzes_this_week"] == 0 and data["streak_days"] == 0


def test_this_week_is_the_last_seven_days_including_today(client, db, course):
    backdate(db, finished_quiz(client, db, ["right", "right"]), 6)  # inside: today and the six days before
    backdate(db, finished_quiz(client, db, ["right", "right"]), 7)  # outside: just too old

    data = client.get("/api/dashboard").json()
    assert data["total_quizzes"] == 2 and data["quizzes_this_week"] == 1


def test_recent_quizzes_is_capped_at_five(client, db, course):
    for _ in range(7):
        finished_quiz(client, db, ["right", "right"])
    data = client.get("/api/dashboard").json()
    assert data["total_quizzes"] == 7 and len(data["recent_quizzes"]) == 5


# --- history --------------------------------------------------------------------------------------------------

def test_history_lists_newest_first_with_scores_and_times(client, db, course):
    first = finished_quiz(client, db, ["right", "wrong"], topic="Databases")
    second = finished_quiz(client, db, ["right", "right", "right"])
    backdate(db, first, 3)

    body = client.get("/api/history").json()
    assert body["total"] == 2
    assert [i["id"] for i in body["items"]] == [second, first]
    old = body["items"][1]
    assert old["status"] == "completed" and old["topic"] == "Databases"
    assert old["correct_count"] == 1 and old["score_percentage"] == 50.0
    assert old["time_taken_seconds"] == 300


def test_history_can_be_filtered_by_status_and_topic(client, db, course):
    finished_quiz(client, db, ["right", "right"], topic="Databases")
    finished_quiz(client, db, ["right", "right"])
    unfinished = create_quiz(client, question_count=2)

    assert client.get("/api/history").json()["total"] == 3
    assert [i["id"] for i in client.get("/api/history?status=in_progress").json()["items"]] == [unfinished["id"]]
    assert client.get("/api/history?status=completed").json()["total"] == 2
    topical = client.get("/api/history?topic=Databases").json()
    assert topical["total"] == 1 and topical["items"][0]["topic"] == "Databases"
    assert client.get("/api/history?topic=Nothing").json() == {"total": 0, "items": []}


def test_history_pages_through_results_and_reports_the_full_total(client, db, course):
    ids = [finished_quiz(client, db, ["right", "right"]) for _ in range(5)]

    page_one = client.get("/api/history?limit=2&offset=0").json()
    page_two = client.get("/api/history?limit=2&offset=2").json()
    page_three = client.get("/api/history?limit=2&offset=4").json()

    assert page_one["total"] == page_two["total"] == page_three["total"] == 5
    assert [i["id"] for i in page_one["items"] + page_two["items"] + page_three["items"]] == list(reversed(ids))


def test_history_rejects_bad_paging_and_an_unknown_status(client, course):
    assert client.get("/api/history?limit=0").status_code == 422
    assert client.get("/api/history?limit=101").status_code == 422
    assert client.get("/api/history?offset=-1").status_code == 422
    assert client.get("/api/history?status=banana").status_code == 422


def test_an_unfinished_quiz_in_history_has_no_score(client, course):
    create_quiz(client, question_count=2)
    item = client.get("/api/history").json()["items"][0]
    assert item["status"] == "in_progress"
    assert item["score_percentage"] is None and item["correct_count"] is None and item["time_taken_seconds"] is None


def test_the_bank_size_matches_the_questions_table(client, db, course):
    assert client.get("/api/dashboard").json()["questions_in_bank"] == len(db.scalars(select(Question)).all())
