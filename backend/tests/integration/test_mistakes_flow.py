"""The mistakes notebook against real SQL: real quizzes are submitted, and the notebook follows the latest answer."""

from app.models.document import Document, DocumentStatus
from tests.integration.test_quiz_flow import correct_answers, create_quiz, submit, wrong_answer

TOPIC = "Databases"


def whole_topic_quiz(client, db):
    """A quiz containing every question of TOPIC, so the same questions can be answered again."""
    questions = client.get("/api/questions/topics").json()
    size = next(t["question_count"] for t in questions if t["topic"] == TOPIC)
    return create_quiz(client, topic=TOPIC, question_count=size)


def take(client, db, plan_for):
    """Answer a whole-topic quiz; plan_for(index) is 'right', 'wrong' or 'blank' (submitted unanswered)."""
    quiz = whole_topic_quiz(client, db)
    correct = correct_answers(db)
    answers = []
    for index, quiz_question in enumerate(quiz["quiz_questions"]):
        qid = quiz_question["question"]["id"]
        action = plan_for(index)
        pick = {"right": correct[qid], "wrong": wrong_answer(correct[qid]), "blank": None}[action]
        answers.append({"question_id": qid, "selected_answer": pick, "flagged": False})
    assert client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": answers}).status_code == 200
    return quiz


def all_right(_):
    return "right"


def all_wrong(_):
    return "wrong"


# --- the notebook ---------------------------------------------------------------------------------------------

def test_a_fresh_database_has_nothing_to_review(client, course):
    assert client.get("/api/mistakes").json() == {"total": 0, "topics": [], "items": []}


def test_wrong_answers_appear_with_the_answer_and_explanation(client, db, course):
    quiz = take(client, db, lambda i: "wrong" if i == 0 else "right")
    missed_id = quiz["quiz_questions"][0]["question"]["id"]

    body = client.get("/api/mistakes").json()
    assert body["total"] == 1 and [t["count"] for t in body["topics"]] == [1]
    item = body["items"][0]
    assert item["question"]["id"] == missed_id
    assert item["question"]["correct_answer"] == correct_answers(db)[missed_id]
    assert item["question"]["explanation"]
    assert item["times_wrong"] == 1
    assert item["last_selected_answer"] == wrong_answer(correct_answers(db)[missed_id])
    assert item["last_wrong_at"]


def test_answering_it_right_later_closes_the_mistake(client, db, course):
    take(client, db, all_wrong)
    assert client.get("/api/mistakes").json()["total"] > 0

    take(client, db, all_right)

    assert client.get("/api/mistakes").json() == {"total": 0, "topics": [], "items": []}


def test_getting_it_wrong_again_reopens_it_and_counts_twice(client, db, course):
    take(client, db, all_wrong)
    take(client, db, all_right)
    take(client, db, all_wrong)

    items = client.get("/api/mistakes").json()["items"]
    assert items and all(i["times_wrong"] == 2 for i in items)


def test_a_question_left_blank_counts_and_says_it_was_skipped(client, db, course):
    take(client, db, lambda i: "blank" if i == 0 else "right")
    item = client.get("/api/mistakes").json()["items"][0]
    assert item["last_selected_answer"] is None and item["times_wrong"] == 1


def test_a_question_that_was_never_submitted_is_not_a_mistake(client, db, course):
    quiz = create_quiz(client, topic=TOPIC, question_count=3)
    submit(client, quiz, correct_answers(db), ["skip", "skip", "skip"])  # left out of the request entirely
    assert client.get("/api/mistakes").json()["total"] == 0


def test_an_unfinished_quiz_does_not_count(client, db, course):
    whole_topic_quiz(client, db)
    assert client.get("/api/mistakes").json()["total"] == 0


def test_the_topic_filter_narrows_the_items_but_not_the_counts(client, db, course):
    take(client, db, all_wrong)
    other = create_quiz(client, topic="Python Basics", question_count=3)
    submit(client, other, correct_answers(db), ["wrong"] * 3)

    everything = client.get("/api/mistakes").json()
    only = client.get(f"/api/mistakes?topic={TOPIC}").json()

    assert {i["question"]["topic"] for i in only["items"]} == {TOPIC}
    assert only["total"] == everything["total"] and only["topics"] == everything["topics"]
    assert {t["topic"] for t in everything["topics"]} == {TOPIC, "Python Basics"}
    assert client.get("/api/mistakes?topic=Nothing").json()["items"] == []


def test_the_most_recently_missed_comes_first(client, db, course):
    first = create_quiz(client, topic=TOPIC, question_count=1)
    submit(client, first, correct_answers(db), ["wrong"])
    second = create_quiz(client, topic="Python Basics", question_count=1)
    submit(client, second, correct_answers(db), ["wrong"])

    items = client.get("/api/mistakes").json()["items"]
    assert [i["question"]["id"] for i in items][0] == second["quiz_questions"][0]["question"]["id"]


# --- practising them ------------------------------------------------------------------------------------------

def test_practice_builds_a_quiz_from_only_the_open_mistakes(client, db, course):
    take(client, db, lambda i: "wrong" if i < 2 else "right")
    open_ids = {i["question"]["id"] for i in client.get("/api/mistakes").json()["items"]}

    response = client.post("/api/mistakes/practice", json={})

    assert response.status_code == 200
    quiz = response.json()
    assert quiz["status"] == "in_progress" and quiz["question_count"] == 2
    assert {qq["question"]["id"] for qq in quiz["quiz_questions"]} == open_ids
    assert "correct_answer" not in str(quiz)  # still an exam: answers stay hidden


def test_practice_respects_the_count_and_the_topic_and_time_limit(client, db, course):
    take(client, db, all_wrong)
    other = create_quiz(client, topic="Python Basics", question_count=3)
    submit(client, other, correct_answers(db), ["wrong"] * 3)

    quiz = client.post("/api/mistakes/practice", json={"topic": TOPIC, "question_count": 2, "time_limit_minutes": 5}).json()

    assert quiz["question_count"] == 2 and quiz["time_limit_minutes"] == 5 and quiz["topic"] == TOPIC
    assert {qq["question"]["topic"] for qq in quiz["quiz_questions"]} == {TOPIC}


def test_asking_for_more_than_exist_gives_what_exists(client, db, course):
    take(client, db, lambda i: "wrong" if i == 0 else "right")
    assert client.post("/api/mistakes/practice", json={"question_count": 50}).json()["question_count"] == 1


def test_practice_with_nothing_to_practise_is_a_clear_404(client, course):
    response = client.post("/api/mistakes/practice", json={})
    assert response.status_code == 404 and "No open mistakes" in response.json()["detail"]


def test_practice_for_a_topic_with_no_mistakes_is_a_404(client, db, course):
    take(client, db, all_wrong)
    assert client.post("/api/mistakes/practice", json={"topic": "Python Basics"}).status_code == 404


def test_practice_rejects_silly_sizes(client, course):
    assert client.post("/api/mistakes/practice", json={"question_count": 0}).status_code == 422
    assert client.post("/api/mistakes/practice", json={"question_count": 51}).status_code == 422
    assert client.post("/api/mistakes/practice", json={"time_limit_minutes": 0}).status_code == 422


def test_the_whole_loop_clears_the_notebook(client, db, course):
    """Miss some, practise them, answer them right: the notebook empties."""
    take(client, db, lambda i: "wrong" if i < 3 else "right")
    assert client.get("/api/mistakes").json()["total"] == 3

    practice = client.post("/api/mistakes/practice", json={}).json()
    submit(client, practice, correct_answers(db), ["right"] * practice["question_count"])

    assert client.get("/api/mistakes").json()["total"] == 0


def test_a_practice_quiz_shows_up_in_the_history_like_any_other(client, db, course):
    take(client, db, all_wrong)
    practice = client.post("/api/mistakes/practice", json={}).json()
    ids = [i["id"] for i in client.get("/api/history").json()["items"]]
    assert practice["id"] in ids


# --- the dashboard --------------------------------------------------------------------------------------------

def add_ready_document(db, course, user):
    db.add(Document(user_id=user.id, course_id=course.id, filename="n.pdf", file_type="pdf", storage_path="n", status=DocumentStatus.READY))
    db.commit()


def test_the_dashboard_counts_open_mistakes(client, db, course):
    assert client.get("/api/dashboard").json()["open_mistakes"] == 0
    take(client, db, lambda i: "wrong" if i < 2 else "right")
    assert client.get("/api/dashboard").json()["open_mistakes"] == 2


def test_with_no_weak_topic_the_dashboard_points_at_the_notebook(client, db, course, user):
    add_ready_document(db, course, user)
    take(client, db, all_right)                                  # a perfect first quiz
    take(client, db, lambda i: "wrong" if i == 0 else "right")   # one slip, still well above the weak threshold

    data = client.get("/api/dashboard").json()
    assert data["open_mistakes"] == 1
    assert data["next_step"]["kind"] == "review_mistakes" and data["next_step"]["link"] == "/mistakes"
