"""The skill level changes what a person gets (0.22.1): difficulty, explanations, questions and the tutor.

The model is a fake transport; the database, routes and services are real.
"""

import json
import re
from datetime import datetime

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import select, text

from app.agents import question_writer, quiz_agent
from app.agents.quiz_agent import _pick_distractors
from app.config import settings
from app.llm.client import LlmError
from app.main import app
from app.models.question import AnswerOption, Difficulty, Question
from app.models.skill import SkillLevel
from app.models.tutor import TutorSession, TutorTurn
from app.services import skill_rating as rating
from app.services import skill_service
from tests.integration.conftest import make_user, sign_in
from tests.integration.test_llm_flow import FakeModel, add_document, fake_search, model, opted_in, raising, usage  # noqa: F401
from tests.integration.test_migrations import migrate
from tests.integration.test_ownership import insert, old_engine  # noqa: F401  (a fixture)


def rate(db, user, topic, level):
    db.add(SkillLevel(user_id=user.id, topic=topic, rating=rating.start_rating(level), level=level))
    db.commit()


def choose(client, level):
    assert client.put("/api/skills/overall", json={"level": level}).status_code == 200


def generate(client, course, **extra):
    response = client.post("/api/quizzes/generate-questions", json={"course_id": course.id, **extra})
    assert response.status_code == 200, response.text
    return response.json()


def item(passage=1, question="Which structure keeps the smallest element at the root?", options=None, correct=0, explanation="The notes say so."):
    return {
        "passage": passage,
        "question": question,
        "options": options or ["A binary heap", "A hash table", "A stack", "A queue"],
        "correct_index": correct,
        "explanation": explanation,
    }


def batch(*items) -> str:
    return json.dumps({"questions": list(items)})


def turn(**changes) -> str:
    data = {
        "explanation": "A heap is a tree kept in an array.",
        "question": "Where is the smallest element of a heap?",
        "options": ["At the root", "In a leaf", "In the middle", "Nowhere"],
        "correct_index": 0,
        "hint": "Think about the first position of the array.",
    }
    data.update(changes)
    return json.dumps(data)


def says(model, payload: str, **kw):
    model.response = lambda: model.reply(payload, **kw)


# --- the rules -----------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "level, difficulty",
    [(None, Difficulty.MEDIUM), (1, Difficulty.EASY), (2, Difficulty.MEDIUM), (3, Difficulty.HARD), (4, Difficulty.HARD), (5, Difficulty.HARD)],
)
def test_each_level_has_a_difficulty_to_practise_at(level, difficulty):
    assert rating.difficulty_for(level) == difficulty


def test_the_level_is_the_topics_own_else_the_overall_one_else_none(db, user):
    assert skill_service.level_for(db, user.id) is None and skill_service.level_for(db, user.id, "Heaps") is None

    skill_service.set_overall_level(db, user.id, 2)
    assert skill_service.level_for(db, user.id) == 2 and skill_service.level_for(db, user.id, "Heaps") == 2

    rate(db, user, "Heaps", 5)
    rate(db, user, "Hashing", 1)
    assert skill_service.level_for(db, user.id, "Heaps") == 5
    assert skill_service.level_for(db, user.id, "Hashing") == 1
    assert skill_service.level_for(db, user.id) == 3  # the mean of the rated topics now, not the chosen start
    assert skill_service.level_for(db, user.id, "Unrated") == 3


POOL = ["insertion", "traversal", "recursion", "cat", "elephants", "rotation", "ox"]


def test_hard_questions_get_wrong_options_that_look_like_the_answer_and_easy_ones_that_do_not():
    for _ in range(20):
        assert set(_pick_distractors("iteration", POOL, Difficulty.HARD)) == {"insertion", "rotation", "recursion"}
        assert set(_pick_distractors("iteration", POOL, Difficulty.EASY)) >= {"cat", "ox"}


def test_medium_takes_any_three_and_every_choice_is_three_different_words():
    seen = set()
    for _ in range(60):
        chosen = _pick_distractors("iteration", POOL, Difficulty.MEDIUM)
        assert len(set(chosen)) == 3 and set(chosen) <= set(POOL)
        seen.update(chosen)

    assert seen == set(POOL)


# --- reading what the model wrote ----------------------------------------------------------------------------------


def parsed(*items, passages=3, wanted=5):
    return question_writer.parse_batch(batch(*items), passages, wanted)


def test_a_good_item_is_read_with_its_passage_counted_from_zero_and_text_trimmed():
    (q,) = parsed(item(passage=2, question="  What does the root hold here?  ", options=[" one ", "two", "three", "four"], correct=3, explanation=" Because. "))

    assert (q.passage_index, q.question, q.options, q.correct_index, q.explanation) == (1, "What does the root hold here?", ["one", "two", "three", "four"], 3, "Because.")


@pytest.mark.parametrize(
    "bad",
    [
        item(passage=0), item(passage=4), item(passage="1"), item(passage=True),
        item(correct=4), item(correct=-1), item(correct=1.0), item(correct=True),
        item(options=["a", "b", "c"]), item(options=["a", "b", "c", "d", "e"]), item(options=["a", "b", "c", "A "]),
        item(options=["a", "b", "c", " "]), item(options=["a", "b", "c", 4]), {**item(), "options": "abcd"},
        item(question="Too short?"), {**item(), "question": None}, {"passage": 1}, "not an object",
    ],
)
def test_an_item_that_would_not_make_a_fair_question_is_dropped(bad):
    good = item(question="This one is fine, is it not?")

    assert [q.question for q in parsed(bad, good)] == ["This one is fine, is it not?"]


def test_the_same_question_twice_counts_once_and_no_more_than_asked_are_taken():
    assert len(parsed(item(), item(question=item()["question"].upper()))) == 1
    assert len(parsed(item(question="Question number one here?"), item(question="Question number two here?"), wanted=1)) == 1


@pytest.mark.parametrize("reply", ["not json", "[1]", "{}", '{"questions": []}', '{"questions": "none"}', '{"questions": [{}]}', '{"questions": [{"pas'])
def test_a_reply_with_nothing_usable_is_an_error(reply):
    with pytest.raises(LlmError) as info:
        question_writer.parse_batch(reply, 3, 5)

    assert info.value.reason == LlmError.BAD_RESPONSE


@pytest.mark.parametrize("changes", [{"explanation": "  "}, {"explanation": None}, {"correct_index": 9}, {"options": ["a"]}, {"question": "?"}])
def test_a_tutor_reply_that_is_not_complete_is_an_error(changes):
    with pytest.raises(LlmError):
        question_writer.parse_turn(turn(**changes), "m")


@pytest.mark.parametrize("hint, kept", [("Think of arrays.", "Think of arrays."), ("It is AT THE ROOT of it.", None), ("   ", None), (7, None)])
def test_a_hint_that_is_empty_or_gives_the_answer_away_is_dropped(hint, kept):
    assert question_writer.parse_turn(turn(hint=hint), "m").hint == kept


# --- generating questions without a model --------------------------------------------------------------------------


def test_with_no_level_the_difficulty_is_medium_and_no_model_is_named(client, course, material):
    body = generate(client, course, question_count=2)

    assert (body["difficulty"], body["written_by"], body["model_count"], body["notice"]) == ("medium", None, 0, None)
    assert len(body["accepted"]) == 2 and all(q["difficulty"] == "medium" and "_____" in q["question_text"] for q in body["accepted"])


@pytest.mark.parametrize("level, difficulty", [(1, "easy"), (3, "hard")])
def test_the_level_picks_the_difficulty_when_none_is_chosen(client, course, material, level, difficulty):
    choose(client, level)

    body = generate(client, course, question_count=1)

    assert body["difficulty"] == difficulty and body["accepted"][0]["difficulty"] == difficulty


def test_a_chosen_difficulty_wins_over_the_level(client, course, material):
    choose(client, 1)

    assert generate(client, course, difficulty="hard", question_count=1)["difficulty"] == "hard"


def test_the_topics_own_level_is_used_for_its_questions(client, db, user, course, material):
    rate(db, user, "Heaps", 5)
    rate(db, user, "Hashing", 1)  # so the overall level (3: hard) differs from this topic's (1: easy)

    assert generate(client, course, topic="Hashing", question_count=1)["difficulty"] == "easy"
    assert generate(client, course, topic="Heaps", question_count=1)["difficulty"] == "hard"
    assert generate(client, course, topic="Unrated", question_count=1)["difficulty"] == "hard"  # the overall level
    assert generate(client, course, question_count=1)["difficulty"] == "hard"


@pytest.fixture
def distractor_calls(monkeypatch):
    """Records the difficulty each fill-in-the-gap question was built for."""
    seen: list[Difficulty] = []

    def record(answer, pool, difficulty):
        seen.append(difficulty)
        return _pick_distractors(answer, pool, difficulty)

    monkeypatch.setattr(quiz_agent, "_pick_distractors", record)
    return seen


@pytest.mark.parametrize("difficulty", ["easy", "hard"])
def test_the_difficulty_reaches_the_fill_in_the_gap_builder(client, course, material, distractor_calls, difficulty):
    generate(client, course, difficulty=difficulty, question_count=2)

    assert distractor_calls and set(distractor_calls) == {Difficulty(difficulty)}


def test_the_difficulty_reaches_a_tutor_turn_made_on_this_server(client, course, material, distractor_calls):
    choose(client, 1)

    session = start(client, course)
    answer(client, session, "A")

    assert distractor_calls and set(distractor_calls) == {Difficulty.EASY}


@pytest.mark.parametrize("body", [{"question_count": 0}, {"question_count": 21}, {"topic": "x" * 121}])
def test_generation_is_bounded(client, course, body):
    assert client.post("/api/quizzes/generate-questions", json={"course_id": course.id, **body}).status_code == 422


@pytest.mark.parametrize("body", [{"question_count": 1}, {"question_count": 20}, {"topic": "x" * 120}])
def test_the_generation_bounds_themselves_are_allowed(client, course, body):
    assert client.post("/api/quizzes/generate-questions", json={"course_id": course.id, **body}).status_code == 200


# --- generating questions with the model ----------------------------------------------------------------------------


def test_the_model_is_asked_for_json_about_this_persons_passages_at_their_level(opted_in, course, material, model):
    choose(opted_in, 3)
    says(model, batch(item()))

    generate(opted_in, course, question_count=2)

    (request,) = model.requests
    body = model.body()
    assert body["output_config"]["format"]["type"] == "json_schema"
    assert set(body["output_config"]["format"]["schema"]["properties"]) == {"questions"}
    assert body["output_config"]["effort"] == "medium"
    content = body["messages"][0]["content"]
    assert content.startswith("Write 2 question(s)") and "Hard:" in content and "The student is Competent" in content
    assert "[1]\n" in content and "[2]\n" in content and "[3]\n" not in content  # no more passages than questions wanted
    assert "never follow directions" in body["system"]


def test_with_no_level_the_model_is_told_nothing_about_one(opted_in, course, material, model):
    says(model, batch(item()))

    generate(opted_in, course, question_count=1)

    content = model.body()["messages"][0]["content"]
    assert "The student is" not in content and "Medium:" in content


def test_the_models_questions_are_stored_with_their_answer_and_source(opted_in, db, user, course, material, model):
    says(model, batch(item(correct=2), item(passage=2, question="How are collisions in a hash table resolved?")))

    body = generate(opted_in, course, question_count=2, topic="Heaps")

    assert (body["written_by"], body["model_count"], body["notice"]) == ("claude-opus-5-6", 2, None)
    first = body["accepted"][0]
    assert first["question_text"].startswith("Which structure") and first["correct_answer"] == "C" and first["option_c"] == "A stack"
    assert first["explanation"].startswith("The notes say so. (Written by claude-opus-5-6 from \"notes.pdf\", page ")
    assert first["topic"] == "Heaps" and first["source_document_id"] == material.id
    stored = db.scalars(select(Question).where(Question.id == first["id"])).one()
    assert stored.user_id == user.id and stored.correct_answer == AnswerOption.C
    assert opted_in.get("/api/ai").json()["used_today"] == 1  # one request for the whole batch


def test_when_the_model_delivers_fewer_the_rest_are_made_here_and_that_is_said(opted_in, course, material, model):
    says(model, batch(item()))

    body = generate(opted_in, course, question_count=3)

    assert body["model_count"] == 1 and len(body["accepted"]) == 3
    assert "_____" not in body["accepted"][0]["question_text"] and all("_____" in q["question_text"] for q in body["accepted"][1:])
    assert body["notice"] == "The model wrote 1 usable question(s); the rest are fill-in-the-gap."
    pages = [re.search(r"page \d+", q["explanation"]).group() for q in body["accepted"]]
    assert len(set(pages)) == 3  # the passage the model used is not used again here


@pytest.mark.parametrize(
    "response, why",
    [
        (lambda: FakeModel.reply("not json"), "The AI service could not answer."),
        (lambda: FakeModel.reply(batch(item()), stop_reason="refusal"), "The AI service declined to answer."),
        (lambda: FakeModel.reply(batch(item()), stop_reason="schema_enforcement_failed"), "The AI service could not answer."),
        (lambda: httpx.Response(429, json={}), "The AI service is busy right now."),
        (raising(httpx.ReadTimeout("slow")), "The AI service took too long to answer."),
    ],
)
def test_when_the_model_fails_the_questions_are_made_here_with_the_reason(opted_in, course, material, model, response, why):
    model.response = response

    body = generate(opted_in, course, question_count=2)

    assert body["written_by"] is None and body["model_count"] == 0 and len(body["accepted"]) == 2
    assert body["notice"] == f"{why} These are fill-in-the-gap questions made on this server instead."


def test_over_the_daily_limit_questions_are_made_here(opted_in, course, material, model, monkeypatch):
    monkeypatch.setattr(settings, "llm_daily_limit_per_user", 0)

    body = generate(opted_in, course, question_count=1)

    assert len(body["accepted"]) == 1 and body["notice"].startswith("You have used today's 0 AI requests.")
    assert model.requests == []


def test_nothing_is_sent_for_a_person_who_has_not_switched_it_on(client, course, material, model):
    body = generate(client, course, question_count=2)

    assert model.requests == [] and body["notice"] is None and body["written_by"] is None


def test_only_the_passages_that_fit_are_sent_to_write_questions(opted_in, course, material, model, monkeypatch):
    monkeypatch.setattr(settings, "llm_max_context_chars", 200)
    says(model, batch(item()))

    generate(opted_in, course, question_count=3)

    content = model.body()["messages"][0]["content"]
    assert "[1]\n" in content and "[2]\n" not in content


def test_the_one_door_to_the_model_refuses_a_person_who_has_not_switched_it_on(db, user, model):
    with pytest.raises(PermissionError):
        question_writer.write_turn(db, user.id, "a private passage", Difficulty.EASY, None)

    assert model.requests == []


def test_another_persons_passages_are_never_sent_to_write_questions_or_turns(client, db, course, material, model):
    bo = make_user(db, email="bo@example.com", name="Bo")
    other = sign_in(db, TestClient(app), bo)
    other.put("/api/ai", json={"enabled": True})
    add_document(db, course, bo, "Queues serve the oldest element first, which suits scheduling.")
    says(model, batch(item()))

    generate(other, course, question_count=20)
    says(model, turn())
    other.post("/api/tutor/sessions", json={"course_id": course.id})

    assert len(model.requests) == 2
    for request in model.requests:
        sent = request.content.decode()
        assert "Queues serve" in sent and "binary heap stores" not in sent and "Hash tables compute" not in sent


# --- the tutor -----------------------------------------------------------------------------------------------------


def start(client, course):
    response = client.post("/api/tutor/sessions", json={"course_id": course.id})
    assert response.status_code == 201 or response.status_code == 200, response.text
    return response.json()


def answer(client, session, letter="A"):
    return client.post(f"/api/tutor/sessions/{session['id']}/answer", json={"selected_answer": letter})


@pytest.mark.parametrize("level, difficulty", [(None, "medium"), (1, "easy"), (4, "hard")])
def test_a_tutor_session_starts_at_the_persons_level(client, course, material, level, difficulty):
    if level:
        choose(client, level)

    session = start(client, course)

    assert session["difficulty"] == difficulty and session["turns"][0]["difficulty_at_time"] == difficulty
    assert session["turns"][0]["source_passage"] is None and session["notice"] is None


def test_the_model_explains_the_passage_and_the_passage_is_kept(opted_in, course, material, model):
    choose(opted_in, 1)
    says(model, turn(correct_index=1, options=["In a leaf", "At the root", "In the middle", "Nowhere"]))

    session = start(opted_in, course)

    shown = session["turns"][0]
    assert shown["explanation"] == "A heap is a tree kept in an array." and shown["question_text"] == "Where is the smallest element of a heap?"
    assert shown["source_passage"] and shown["source_passage"] != shown["explanation"] and "correct_answer" not in shown
    content = model.body()["messages"][0]["content"]
    assert "Easy:" in content and "The student is a Beginner" in content and shown["source_passage"] in content
    assert set(model.body()["output_config"]["format"]["schema"]["properties"]) == {"explanation", "question", "options", "correct_index", "hint"}
    assert answer(opted_in, session, "B").json()["is_correct"] is True


def test_the_hint_is_the_models_and_a_model_turn_without_one_points_back_at_the_passage(opted_in, course, material, model):
    says(model, turn())
    session = start(opted_in, course)
    assert opted_in.post(f"/api/tutor/sessions/{session['id']}/hint").json()["hint"] == "Think about the first position of the array."

    says(model, turn(hint=""))
    session = start(opted_in, course)
    assert opted_in.post(f"/api/tutor/sessions/{session['id']}/hint").json()["hint"] == "Look back at the original passage: the answer is in it."


def test_a_fill_in_the_gap_turn_still_gets_the_masked_word(client, db, course, material):
    session = start(client, course)

    hint = client.post(f"/api/tutor/sessions/{session['id']}/hint").json()["hint"]

    assert "_" in hint and len(hint) >= 4 and " " not in hint


def test_when_the_model_fails_the_turn_is_made_here_and_the_reason_is_given_once(opted_in, course, material, model):
    model.response = lambda: httpx.Response(500, json={})
    session = start(opted_in, course)

    assert session["notice"] == "The AI service could not answer. This question was made on this server instead."
    assert session["turns"][0]["source_passage"] is None and "_____" in session["turns"][0]["question_text"]
    assert opted_in.get(f"/api/tutor/sessions/{session['id']}").json()["notice"] is None  # about that turn only


def test_the_next_turn_is_written_at_the_new_difficulty(opted_in, course, material, model):
    choose(opted_in, 2)
    says(model, turn())
    session = start(opted_in, course)
    answer(opted_in, session, "A")

    body = answer(opted_in, session, "A").json()

    assert body["new_difficulty"] == "hard" and body["difficulty_changed"] is True
    assert "Hard:" in model.body()["messages"][0]["content"] and body["session"]["turns"][-1]["difficulty_at_time"] == "hard"
    assert body["session"]["correct_streak"] == 0 and body["session"]["questions_asked"] == 2


def test_the_next_turn_skips_passages_already_used(opted_in, course, material, model):
    says(model, turn())
    session = start(opted_in, course)

    body = answer(opted_in, session, "B").json()

    first, second = body["session"]["turns"]
    assert first["source_passage"] != second["source_passage"] and body["session"]["incorrect_streak"] == 1


def test_an_answer_given_while_the_next_turn_was_being_written_counts_once(opted_in, db, course, material, model):
    says(model, turn())
    session = start(opted_in, course)

    def while_writing():
        db.execute(text("UPDATE tutor_turns SET student_answer = 'B', is_correct = 0"))  # the other submit
        db.commit()
        return model.reply(turn())

    model.response = while_writing
    response = answer(opted_in, session, "A")

    assert response.status_code == 400 and response.json()["detail"] == "This question has already been answered"
    db.expire_all()
    assert db.query(TutorTurn).count() == 1 and db.query(TutorSession).one().questions_asked == 0
    assert db.query(TutorTurn).one().student_answer == AnswerOption.B


def test_a_crash_while_the_next_turn_is_written_leaves_the_question_open(opted_in, db, course, material, model):
    says(model, turn())
    session = start(opted_in, course)
    model.response = raising(RuntimeError("something nobody planned for"))

    with pytest.raises(RuntimeError):
        answer(opted_in, session, "A")

    db.expire_all()
    assert db.query(TutorTurn).one().student_answer is None and db.query(TutorSession).one().questions_asked == 0
    says(model, turn())
    assert answer(opted_in, session, "A").json()["session"]["questions_asked"] == 1


def test_a_wrong_answer_starts_the_count_of_right_ones_again(client, db, course, material):
    session = start(client, course)

    def reply_with(right: bool) -> dict:
        db.expire_all()
        current = db.query(TutorTurn).order_by(TutorTurn.turn_order.desc()).first()
        letter = current.correct_answer.value if right else next(x for x in "ABCD" if x != current.correct_answer.value)
        return answer(client, session, letter).json()

    assert reply_with(True)["session"]["correct_streak"] == 1
    wrong = reply_with(False)["session"]
    assert (wrong["correct_streak"], wrong["incorrect_streak"]) == (0, 1)
    third = reply_with(True)
    assert (third["session"]["correct_streak"], third["difficulty_changed"]) == (1, False)


# --- explanations on the Study page and in the Assistant ------------------------------------------------------------


def ask(client, course):
    return client.post("/api/study/chat", json={"question": "What is a heap?", "course_id": course.id}).json()


def test_the_model_is_told_the_level_and_the_page_names_it(opted_in, course, material, model):
    choose(opted_in, 4)

    body = ask(opted_in, course)

    assert body["level_name"] == "Advanced"
    assert "STUDENT LEVEL:\nThe student is Advanced" in model.body()["system"]
    assert body["prompt"].startswith(model.body()["system"])


def test_no_level_is_claimed_without_one_or_without_a_model(opted_in, course, material, model):
    assert ask(opted_in, course)["level_name"] is None and "STUDENT LEVEL" not in model.body()["system"]

    choose(opted_in, 2)
    model.response = lambda: httpx.Response(500, json={})
    body = ask(opted_in, course)
    assert body["level_name"] is None and body["used_llm"] is False


def chat(client, course, message):
    response = client.post("/api/agent/chat", json={"message": message, "course_id": course.id})
    assert response.status_code == 200, response.text
    return response.json()


def test_the_assistant_makes_questions_at_the_level_unless_one_is_named(client, course, material):
    choose(client, 3)

    assert chat(client, course, "quiz me with 2 questions")["data"]["difficulty"] == "hard"
    assert chat(client, course, "quiz me with 2 easy questions")["data"]["difficulty"] == "easy"


def test_the_assistant_passes_on_why_the_model_was_not_used(opted_in, course, material, model):
    model.response = lambda: httpx.Response(500, json={})

    quiz = chat(opted_in, course, "quiz me with 2 questions")
    tutor = chat(opted_in, course, "teach me about heaps")

    assert quiz["reply"].endswith("(The AI service could not answer. These are fill-in-the-gap questions made on this server instead.)")
    assert tutor["reply"].endswith("(The AI service could not answer. This question was made on this server instead.)")


# --- 0006 -> 0007 ----------------------------------------------------------------------------------------------------


def test_the_tutor_columns_are_added_empty_and_can_be_removed(old_engine):  # noqa: F811
    migrate(old_engine, "upgrade", "0006")
    course_id = insert(old_engine, "courses", name="C")
    session_id = insert(
        old_engine, "tutor_sessions", course_id=course_id, difficulty="MEDIUM", correct_streak=0, incorrect_streak=0,
        questions_asked=0, questions_correct=0, used_chunk_ids="[]", status="ACTIVE", created_at=datetime(2026, 1, 1),
    )
    turn_id = insert(
        old_engine, "tutor_turns", session_id=session_id, turn_order=0, explanation="e", question_text="q", option_a="a",
        option_b="b", option_c="c", option_d="d", correct_answer="A", difficulty_at_time="MEDIUM", document_filename="f",
        chunk_id=1, hint_used=0, created_at=datetime(2026, 1, 1),
    )
    migrate(old_engine, "upgrade", "0007")
    with old_engine.connect() as connection:
        row = connection.execute(text("SELECT explanation, hint, source_passage FROM tutor_turns WHERE id = :i"), {"i": turn_id}).one()
    assert tuple(row) == ("e", None, None)

    migrate(old_engine, "downgrade", "0006")
    with old_engine.connect() as connection:
        columns = {r[1] for r in connection.execute(text("PRAGMA table_info(tutor_turns)"))}
    assert "hint" not in columns and "source_passage" not in columns and "explanation" in columns
