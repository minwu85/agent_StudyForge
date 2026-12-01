import json

from sqlalchemy import select

from app.database.seed import SAMPLE_QUESTIONS, WEEKS
from app.models.question import Question

OPTIONS = ["A", "B", "C", "D"]


def correct_answers(db):
    return {q.id: q.correct_answer.value for q in db.scalars(select(Question))}


def wrong_answer(correct):
    return next(o for o in OPTIONS if o != correct)


def create_quiz(client, **filters):
    response = client.post("/api/quizzes", json={"question_count": 8, **filters})
    assert response.status_code == 200, response.text
    return response.json()


def submit(client, quiz, correct, plan):
    """plan: list of 'right' | 'wrong' | 'skip', one per question in order."""
    answers = []
    for quiz_question, action in zip(quiz["quiz_questions"], plan):
        question_id = quiz_question["question"]["id"]
        if action == "skip":
            continue
        chosen = correct[question_id] if action == "right" else wrong_answer(correct[question_id])
        answers.append({"question_id": question_id, "selected_answer": chosen, "flagged": False})
    return client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": answers})


def test_weeks_list_counts_every_seeded_question(client, course):
    weeks = client.get(f"/api/courses/{course.id}/weeks").json()
    assert [w["title"] for w in weeks] == [title for _, title, _ in WEEKS]
    assert sum(w["question_count"] for w in weeks) == len(SAMPLE_QUESTIONS)
    assert all(w["difficulties"] for w in weeks)


def test_topics_list_every_topic_with_its_count(client, course):
    topics = {t["topic"]: t["question_count"] for t in client.get("/api/questions/topics").json()}
    assert set(topics) == {topic for _, _, topic in WEEKS}
    assert sum(topics.values()) == len(SAMPLE_QUESTIONS)


def test_a_new_quiz_follows_the_filters_and_never_contains_answers(client, course):
    quiz = create_quiz(client, topic="Databases", question_count=4)

    assert quiz["status"] == "in_progress" and quiz["question_count"] == 4
    assert {qq["question"]["topic"] for qq in quiz["quiz_questions"]} == {"Databases"}
    assert "correct_answer" not in json.dumps(quiz) and "explanation" not in json.dumps(quiz)


def test_week_and_difficulty_filters_combine(client, course):
    weeks = client.get(f"/api/courses/{course.id}/weeks").json()
    quiz = create_quiz(client, week_ids=[weeks[0]["id"]], difficulty="easy", question_count=20)
    assert quiz["question_count"] > 0
    assert {qq["question"]["difficulty"] for qq in quiz["quiz_questions"]} == {"easy"}
    assert {qq["question"]["topic"] for qq in quiz["quiz_questions"]} == {"Python Basics"}


def test_a_filter_that_matches_nothing_is_a_404(client, course):
    assert client.post("/api/quizzes", json={"topic": "Nonexistent", "question_count": 3}).status_code == 404


def test_results_are_not_available_before_submitting(client, course):
    quiz = create_quiz(client, topic="Databases", question_count=3)
    assert client.get(f"/api/results/{quiz['id']}").status_code == 400
    assert client.get("/api/results/9999").status_code == 404
    assert client.get("/api/quizzes/9999").status_code == 404


def test_submitting_scores_the_quiz_and_reviewing_shows_the_answers(client, db, course):
    correct = correct_answers(db)
    quiz = create_quiz(client, topic="Python Basics", question_count=8)

    response = submit(client, quiz, correct, ["right"] * 3 + ["wrong"] * 4 + ["skip"])
    assert response.status_code == 200 and response.json()["status"] == "completed"

    summary = client.get(f"/api/results/{quiz['id']}").json()
    assert (summary["correct_count"], summary["question_count"], summary["score_percentage"]) == (3, 8, 37.5)

    items = client.get(f"/api/results/{quiz['id']}/review").json()["items"]
    assert [i["is_correct"] for i in items] == [True] * 3 + [False] * 4 + [None]
    assert all(i["question"]["correct_answer"] == correct[i["question"]["id"]] for i in items)
    assert all("explanation" in i["question"] for i in items)


def test_a_quiz_cannot_be_submitted_twice(client, db, course):
    quiz = create_quiz(client, topic="Databases", question_count=3)
    assert submit(client, quiz, correct_answers(db), ["right"] * 3).status_code == 200
    assert submit(client, quiz, correct_answers(db), ["right"] * 3).status_code == 400


def test_submitting_updates_the_learning_memory_in_the_same_request(client, db, course):
    """The path that would have returned a 500 on a fresh database before v0.7.1."""
    correct = correct_answers(db)
    quiz = create_quiz(client, topic="Python Basics", question_count=8)
    assert submit(client, quiz, correct, ["right"] * 3 + ["wrong"] * 4 + ["skip"]).status_code == 200

    memory = client.get("/api/memory/profile").json()

    (weak,) = memory["weak_topics"]
    assert (weak["topic"], weak["attempts"], weak["accuracy_percentage"], weak["recommended_difficulty"]) == (
        "Python Basics", 7, 42.9, "easy",  # 3 right of 7 answered; the skipped one is not counted
    )
    assert memory["strong_topics"] == []
    assert memory["recommendation"] == "Focus on Python Basics first. Complete 10 easy-difficulty questions."
    assert len(memory["recent_mistakes"]) == 4
    assert all(m["selected_answer"] != m["correct_answer"] for m in memory["recent_mistakes"])


def test_memory_accumulates_across_quizzes_in_one_profile_row(client, db, course):
    correct = correct_answers(db)
    first = create_quiz(client, topic="Python Basics", question_count=8)
    submit(client, first, correct, ["right"] * 3 + ["wrong"] * 4 + ["skip"])
    second = create_quiz(client, topic="Python Basics", question_count=8)
    assert submit(client, second, correct, ["right"] * 8).status_code == 200

    memory = client.get("/api/memory/profile").json()

    (strong,) = memory["strong_topics"]
    assert (strong["attempts"], strong["accuracy_percentage"], strong["recommended_difficulty"]) == (15, 73.3, "hard")
    assert memory["weak_topics"] == []  # 11 of 15 now clears the 70% line


def test_progress_reports_the_quizzes_and_topic_accuracy(client, db, course):
    correct = correct_answers(db)
    quiz = create_quiz(client, topic="Python Basics", question_count=8)
    submit(client, quiz, correct, ["right"] * 3 + ["wrong"] * 4 + ["skip"])

    progress = client.get("/api/progress").json()

    assert (progress["total_quizzes"], progress["average_score_percentage"]) == (1, 37.5)
    assert [(t["topic"], t["attempts"], t["accuracy_percentage"]) for t in progress["topic_accuracy"]] == [("Python Basics", 7, 42.9)]
    assert progress["score_trend"][0]["score_percentage"] == 37.5
