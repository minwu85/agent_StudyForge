"""Skill levels (0.21.0): ratings from quizzes, the level rules, choosing a level, the placement quiz, and privacy."""

import pytest
from sqlalchemy import select, text

from app.models.memory import LearningProfile, Mistake
from app.models.question import Difficulty, Question
from app.models.quiz import Quiz, QuizStatus
from app.models.skill import PlacementRun, SkillEvent, SkillLevel, SkillProfile
from app.repositories import question_repository
from app.services import skill_rating as rating
from app.services import skill_service
from tests.integration.conftest import make_user, sign_in
from tests.integration.test_migrations import migrate
from tests.integration.test_ownership import insert, old_engine  # noqa: F401  (a fixture)
from tests.integration.test_quiz_flow import correct_answers, create_quiz, submit, wrong_answer


def skills(client):
    response = client.get("/api/skills")
    assert response.status_code == 200, response.text
    return response.json()


def topic(client, name):
    return next(t for t in skills(client)["topics"] if t["topic"] == name)


def row(db, user_id, name) -> SkillLevel | None:
    db.expire_all()
    return db.scalar(select(SkillLevel).where(SkillLevel.user_id == user_id, SkillLevel.topic == name))


def answer(db, user, name, correct=True, difficulty=Difficulty.MEDIUM, times=1):
    for _ in range(times):
        skill_service.record_answer(db, user.id, name, difficulty, correct)
    db.commit()


# --- nothing yet -------------------------------------------------------------------------------------------------------


def test_with_no_history_every_topic_is_unrated_at_the_first_level(client, course, user):
    body = skills(client)
    assert body["overall"] == {"level": None, "name": None, "starting_level": None, "rated_topics": 0}
    assert body["placement"] == {"status": "not_started", "run_id": None}
    assert body["events"] == []
    assert {t["topic"] for t in body["topics"]} == {"Python Basics", "Data Structures", "Databases", "Web Development", "Operating Systems"}
    assert all(t["rated"] is False and t["level"] == 1 and t["rating"] == 1000 and t["answers"] == 0 and t["source"] is None for t in body["topics"])
    assert [l["name"] for l in body["levels"]] == ["Beginner", "Developing", "Competent", "Advanced", "Expert"]
    assert [l["from_rating"] for l in body["levels"]] == [0, 1050, 1150, 1250, 1350]


def test_topics_are_listed_alphabetically(client, course):
    names = [t["topic"] for t in skills(client)["topics"]]
    assert names == sorted(names)


# --- a quiz moves the rating -------------------------------------------------------------------------------------------


def test_submitting_a_quiz_rates_the_topics_it_covered(client, db, course, user):
    quiz = create_quiz(client, topic="Python Basics")
    assert submit(client, quiz, correct_answers(db), ["right"] * len(quiz["quiz_questions"])).status_code == 200
    py = topic(client, "Python Basics")
    assert py["rated"] and py["source"] == "practice" and py["answers"] == len(quiz["quiz_questions"]) and py["rating"] > 1000
    assert topic(client, "Databases")["rated"] is False  # a topic the quiz did not touch


def test_wrong_answers_lower_the_rating_and_unanswered_questions_do_not_count(client, db, course, user):
    quiz = create_quiz(client, topic="Python Basics")
    n = len(quiz["quiz_questions"])
    submit(client, quiz, correct_answers(db), ["wrong", "wrong"] + ["skip"] * (n - 2))
    py = topic(client, "Python Basics")
    assert py["answers"] == 2 and py["rating"] < 1000


def test_one_quiz_over_many_topics_makes_one_row_per_topic(client, db, course, user):
    quiz = create_quiz(client)
    submit(client, quiz, correct_answers(db), ["right"] * len(quiz["quiz_questions"]))
    db.expire_all()
    rows = db.scalars(select(SkillLevel).where(SkillLevel.user_id == user.id)).all()
    assert len(rows) == len({r.topic for r in rows}) and sum(r.answers for r in rows) == len(quiz["quiz_questions"])


def test_a_single_answer_moves_the_rating_by_exactly_the_elo_step(db, course, user):
    answer(db, user, "Databases", correct=True, difficulty=Difficulty.MEDIUM)
    expected = 1000 + 32 * (1 - rating.expected_score(1000, 1050))
    assert row(db, user.id, "Databases").rating == pytest.approx(expected)


def test_the_step_gets_smaller_after_twenty_answers(db, course, user):
    answer(db, user, "Databases", correct=False, difficulty=Difficulty.MEDIUM, times=20)
    before = row(db, user.id, "Databases").rating
    answer(db, user, "Databases", correct=True, difficulty=Difficulty.MEDIUM)
    assert row(db, user.id, "Databases").rating - before == pytest.approx(16 * (1 - rating.expected_score(before, 1050)))


def test_a_failure_while_recording_skills_leaves_the_quiz_unfinished(client, db, course, user, monkeypatch):
    quiz = create_quiz(client, topic="Python Basics")

    def boom(*args, **kwargs):
        raise RuntimeError("boom")

    monkeypatch.setattr(skill_service, "record_quiz", boom)
    with pytest.raises(RuntimeError):
        submit(client, quiz, correct_answers(db), ["right"] * len(quiz["quiz_questions"]))
    db.expire_all()
    assert db.get(Quiz, quiz["id"]).status == QuizStatus.IN_PROGRESS
    assert db.query(SkillLevel).count() == 0


# --- the level rules ---------------------------------------------------------------------------------------------------


def test_the_level_waits_for_five_answers_then_rises_one_step_and_says_so(client, db, course, user):
    answer(db, user, "Databases", times=4)
    level = row(db, user.id, "Databases")
    assert level.rating >= 1050 and level.level == 1 and level.answers_at_level == 4  # good enough, but too few answers

    answer(db, user, "Databases")
    level = row(db, user.id, "Databases")
    assert level.level == 2 and level.answers_at_level == 0
    (event,) = skills(client)["events"]
    assert (event["topic"], event["from_level"], event["to_level"], event["to_name"]) == ("Databases", 1, 2, "Developing")


def test_after_a_rise_the_count_starts_again(db, course, user):
    answer(db, user, "Databases", times=5)
    answer(db, user, "Databases", times=4)
    assert row(db, user.id, "Databases").level == 2
    assert db.query(SkillEvent).count() == 1


def test_a_very_high_rating_still_rises_only_one_level(db, course, user):
    db.add(SkillLevel(user_id=user.id, topic="Databases", rating=1500, answers=50, hard_correct=9, level=1, answers_at_level=5, source="practice"))
    db.commit()
    answer(db, user, "Databases")
    assert row(db, user.id, "Databases").level == 2


def test_advanced_needs_three_correct_hard_answers(db, course, user):
    db.add(SkillLevel(user_id=user.id, topic="Databases", rating=1300, answers=50, hard_correct=0, level=3, answers_at_level=5, source="practice"))
    db.commit()
    answer(db, user, "Databases", difficulty=Difficulty.EASY)
    assert row(db, user.id, "Databases").level == 3  # plenty of rating, but no hard answers
    answer(db, user, "Databases", difficulty=Difficulty.HARD, times=2)
    assert row(db, user.id, "Databases").level == 3  # two hard answers are not enough
    answer(db, user, "Databases", difficulty=Difficulty.HARD)
    assert row(db, user.id, "Databases").level == 4


def test_a_wrong_hard_answer_does_not_count_as_a_hard_answer(db, course, user):
    answer(db, user, "Databases", correct=False, difficulty=Difficulty.HARD)
    assert row(db, user.id, "Databases").hard_correct == 0


def test_the_level_is_never_lowered_by_bad_answers_but_a_lower_one_is_suggested(client, db, course, user):
    assert client.put("/api/skills/topics/Databases", json={"level": 3}).status_code == 200
    answer(db, user, "Databases", correct=False, difficulty=Difficulty.MEDIUM, times=9)
    nine = topic(client, "Databases")
    assert nine["level"] == 3 and nine["suggested_level"] is None  # not yet ten answers

    answer(db, user, "Databases", correct=False, difficulty=Difficulty.MEDIUM)
    ten = topic(client, "Databases")
    assert ten["level"] == 3  # still the level the person chose
    assert ten["suggested_level"] == rating.level_for_rating(row(db, user.id, "Databases").rating) < 3
    assert ten["suggested_name"] == rating.level_name(ten["suggested_level"])


def test_progress_shows_how_far_through_the_level_the_rating_is(client, db, course, user):
    client.put("/api/skills/topics/Databases", json={"level": 2})  # rating 1100 in the 1050 to 1150 band
    assert topic(client, "Databases")["progress"] == pytest.approx(0.5)


# --- choosing a level by hand ------------------------------------------------------------------------------------------


def test_a_topic_level_can_be_chosen_and_is_marked_as_chosen(client, db, course, user):
    response = client.put("/api/skills/topics/Databases", json={"level": 3})
    assert response.status_code == 200
    body = response.json()
    assert (body["level"], body["level_name"], body["rating"], body["source"], body["rated"]) == (3, "Competent", 1200, "manual", True)
    assert topic(client, "Databases")["level"] == 3


def test_a_topic_with_a_space_in_its_name_can_be_chosen(client, course):
    assert client.put("/api/skills/topics/Data Structures", json={"level": 2}).status_code == 200
    assert topic(client, "Data Structures")["level"] == 2


def test_choosing_a_level_for_a_topic_with_practice_marks_it_as_chosen(client, db, course, user):
    answer(db, user, "Databases", times=2)
    assert row(db, user.id, "Databases").source == "practice"
    assert client.put("/api/skills/topics/Databases", json={"level": 3}).json()["source"] == "manual"
    assert row(db, user.id, "Databases").source == "manual"


def test_choosing_again_replaces_the_choice_and_restarts_the_count(client, db, course, user):
    client.put("/api/skills/topics/Databases", json={"level": 4})
    answer(db, user, "Databases", times=3)
    client.put("/api/skills/topics/Databases", json={"level": 2})
    level = row(db, user.id, "Databases")
    assert (level.level, level.rating, level.answers_at_level, level.source) == (2, 1100, 0, "manual")
    assert level.answers == 3  # the history of answers is kept


def test_a_topic_that_does_not_exist_is_404_and_creates_nothing(client, db, course, user):
    assert client.put("/api/skills/topics/Underwater Basket Weaving", json={"level": 3}).status_code == 404
    assert db.query(SkillLevel).count() == 0


@pytest.mark.parametrize("body", [{"level": 0}, {"level": 6}, {"level": -1}, {"level": "high"}, {"level": 2.5}, {}])
def test_a_level_outside_one_to_five_is_422(client, course, body):
    assert client.put("/api/skills/topics/Databases", json=body).status_code == 422
    assert client.put("/api/skills/overall", json=body).status_code == 422


def test_an_overall_starting_level_is_used_for_topics_with_no_history(client, db, course, user):
    response = client.put("/api/skills/overall", json={"level": 3})
    assert response.status_code == 200 and response.json()["starting_level"] == 3
    fresh = topic(client, "Web Development")
    assert (fresh["level"], fresh["rating"], fresh["rated"]) == (3, 1200, False)

    answer(db, user, "Web Development")  # the first answer creates the row at that level
    level = row(db, user.id, "Web Development")
    assert level.level == 3 and level.rating > 1200


def test_an_overall_starting_level_does_not_change_topics_that_already_have_one(client, db, course, user):
    answer(db, user, "Databases", times=2)
    before = row(db, user.id, "Databases").rating
    client.put("/api/skills/overall", json={"level": 5})
    assert row(db, user.id, "Databases").rating == before and row(db, user.id, "Databases").level == 1


def test_the_overall_level_is_the_mean_of_the_levels_shown_rounded_half_up(client, db, course, user):
    client.put("/api/skills/topics/Databases", json={"level": 2})
    assert skills(client)["overall"]["level"] == 2
    client.put("/api/skills/topics/Python Basics", json={"level": 3})
    overall = skills(client)["overall"]
    assert (overall["level"], overall["name"], overall["rated_topics"]) == (3, "Competent", 2)  # 2.5 rounds up


def test_with_no_rated_topic_the_overall_level_is_the_starting_level(client, course):
    client.put("/api/skills/overall", json={"level": 4})
    overall = skills(client)["overall"]
    assert (overall["level"], overall["name"], overall["rated_topics"]) == (4, "Advanced", 0)


# --- level-up moments are seen once ------------------------------------------------------------------------------------


def test_marking_events_seen_empties_the_list_and_a_second_call_marks_nothing(client, db, course, user):
    answer(db, user, "Databases", times=5)
    answer(db, user, "Web Development", times=5)
    assert len(skills(client)["events"]) == 2
    assert client.post("/api/skills/events/seen").json() == {"marked": 2}
    assert skills(client)["events"] == []
    assert client.post("/api/skills/events/seen").json() == {"marked": 0}


# --- the placement quiz ------------------------------------------------------------------------------------------------


def start(client):
    response = client.post("/api/skills/placement")
    assert response.status_code == 200, response.text
    return response.json()


def play(client, db, run, picks):
    """Answer the offered question each time, `picks` being 'right' or 'wrong' per question; returns the last state."""
    correct = correct_answers(db)
    state = run
    for pick in picks:
        question = state["question"]
        chosen = correct[question["id"]] if pick == "right" else wrong_answer(correct[question["id"]])
        response = client.post(f"/api/skills/placement/{state['id']}/answer", json={"question_id": question["id"], "selected_answer": chosen})
        assert response.status_code == 200, response.text
        state = response.json()
    return state


def test_starting_gives_the_first_question_without_its_answer(client, course):
    state = start(client)
    assert (state["status"], state["answered"], state["total"], state["result"]) == ("in_progress", 0, 8, None)
    assert set(state["question"]) == {"id", "topic", "question_text", "option_a", "option_b", "option_c", "option_d", "difficulty"}
    assert state["question"]["difficulty"] == "medium"  # the estimate starts in the middle


def test_starting_again_carries_on_with_the_same_run(client, db, course):
    first = start(client)
    again = start(client)
    assert again["id"] == first["id"] and again["question"]["id"] == first["question"]["id"]
    assert skills(client)["placement"]["run_id"] == first["id"]
    assert db.query(PlacementRun).count() == 1


def test_a_refresh_in_the_middle_resumes_where_the_person_was(client, db, course):
    mid = play(client, db, start(client), ["right", "right", "wrong"])
    resumed = start(client)
    assert resumed["answered"] == 3 and resumed["question"]["id"] == mid["question"]["id"]


def test_only_the_offered_question_can_be_answered(client, db, course):
    state = start(client)
    other = next(q.id for q in db.scalars(select(Question)) if q.id != state["question"]["id"])
    response = client.post(f"/api/skills/placement/{state['id']}/answer", json={"question_id": other, "selected_answer": "A"})
    assert response.status_code == 409 and response.json() == {"detail": "That is not the current question."}
    db.expire_all()
    assert db.query(PlacementRun).one().answers == []


def test_the_question_on_screen_stays_valid_even_if_the_estimate_now_favours_another(client, db, course):
    state = start(client)
    db.get(PlacementRun, state["id"]).estimate = 1590.0  # a different question would be chosen from scratch now
    db.commit()
    after = play(client, db, state, ["right"])  # but the one the person was shown can still be answered
    assert after["answered"] == 1


def test_if_the_question_on_screen_disappears_a_new_one_is_offered_and_the_old_one_is_refused(client, db, course):
    state = start(client)
    gone = state["question"]["id"]
    db.execute(text("DELETE FROM questions WHERE id = :i"), {"i": gone})
    db.commit()
    resumed = start(client)
    assert resumed["question"]["id"] != gone and resumed["answered"] == 0
    refused = client.post(f"/api/skills/placement/{state['id']}/answer", json={"question_id": gone, "selected_answer": "A"})
    assert refused.status_code == 409


def test_sending_the_same_answer_twice_counts_once(client, db, course):
    state = start(client)
    body = {"question_id": state["question"]["id"], "selected_answer": "A"}
    assert client.post(f"/api/skills/placement/{state['id']}/answer", json=body).status_code == 200
    assert client.post(f"/api/skills/placement/{state['id']}/answer", json=body).status_code == 409
    db.expire_all()
    assert len(db.query(PlacementRun).one().answers) == 1


def test_the_early_questions_cover_different_topics_rather_than_one(client, db, course):
    state, topics = start(client), []
    for _ in range(3):
        topics.append(state["question"]["topic"])
        state = play(client, db, state, ["right"])
    assert len(set(topics)) == 3


def test_the_estimate_moves_by_the_placement_step_against_the_item_rating(client, db, course):
    state = start(client)
    first_item = rating.ITEM_RATING[Difficulty(state["question"]["difficulty"])]
    state = play(client, db, state, ["right"])
    db.expire_all()
    first = db.get(PlacementRun, state["id"]).estimate
    assert first == pytest.approx(1050 + 48 * (1 - rating.expected_score(1050, first_item)))
    assert first == pytest.approx(1074)  # a medium question against the starting estimate of 1050

    second_item = rating.ITEM_RATING[Difficulty(state["question"]["difficulty"])]
    state = play(client, db, state, ["wrong"])
    db.expire_all()
    assert db.get(PlacementRun, state["id"]).estimate == pytest.approx(first + 40 * (0 - rating.expected_score(first, second_item)))


def test_the_answers_are_really_stored_on_the_run_with_their_topics(client, db, course):
    state = play(client, db, start(client), ["right", "wrong"])
    db.expire_all()
    stored = db.get(PlacementRun, state["id"]).answers
    assert [a["correct"] for a in stored] == [True, False]
    known = {"Python Basics", "Data Structures", "Databases", "Web Development", "Operating Systems"}
    assert all(a["topic"] in known and a["difficulty"] in ("easy", "medium", "hard") and a["selected"] in "ABCD" for a in stored)


def test_questions_are_never_repeated_in_one_run(client, db, course):
    state = start(client)
    seen = []
    while state["status"] == "in_progress":
        seen.append(state["question"]["id"])
        state = play(client, db, state, ["right"])
    assert len(seen) == len(set(seen)) == 8


def test_questions_get_harder_after_right_answers_and_easier_after_wrong_ones(client, db, course):
    def difficulties(picks):
        state, asked = start(client), []
        for pick in picks:
            asked.append(state["question"]["difficulty"])
            state = play(client, db, state, [pick])
        return asked

    right = difficulties(["right"] * 8)
    assert "hard" in right and "easy" not in right
    for run in db.scalars(select(PlacementRun)):  # make room for another run
        run.status = "completed"
    db.commit()
    wrong = difficulties(["wrong"] * 8)
    assert "easy" in wrong and "hard" not in wrong


def test_finishing_sets_the_starting_level_rates_the_topics_seen_and_reports_the_result(client, db, course, user):
    done = play(client, db, start(client), ["right"] * 8)
    assert done["status"] == "completed" and done["question"] is None and done["answered"] == 8
    result = done["result"]
    assert result["answered"] == 8 and result["correct"] == 8 and 1 <= result["level"] <= 4
    assert result["level_name"] == rating.level_name(result["level"])
    assert sum(t["answered"] for t in result["topics"]) == 8
    assert all(t["correct"] == t["answered"] for t in result["topics"])  # every answer was right
    known = {"Python Basics", "Data Structures", "Databases", "Web Development", "Operating Systems"}
    assert {t["topic"] for t in result["topics"]} <= known

    body = skills(client)
    assert body["placement"] == {"status": "completed", "run_id": None}
    assert body["overall"]["starting_level"] == result["level"]
    rated = [t for t in body["topics"] if t["rated"]]
    assert {t["topic"] for t in rated} == {t["topic"] for t in result["topics"]}
    assert all(t["source"] == "placement" and t["level"] == result["level"] for t in rated)
    answered = {t["topic"]: t["answered"] for t in result["topics"]}
    assert {t["topic"]: t["answers"] for t in rated} == answered  # the evidence is kept with the rating


def test_placement_leaves_topics_with_practice_alone(client, db, course, user):
    answer(db, user, "Python Basics", correct=False, times=6)
    before = row(db, user.id, "Python Basics")
    snapshot = (before.rating, before.answers, before.level, before.source)
    play(client, db, start(client), ["right"] * 8)
    after = row(db, user.id, "Python Basics")
    assert (after.rating, after.answers, after.level, after.source) == snapshot


def test_placement_cannot_place_anyone_in_expert(client, db, course, user):
    state = start(client)
    run = db.get(PlacementRun, state["id"])
    run.estimate, run.total = 1590.0, 1  # as if everything so far had gone perfectly
    db.commit()
    state = start(client)  # the question to answer is worked out from the estimate, so ask again
    done = play(client, db, state, ["right"])
    assert done["result"]["estimate"] >= 1500 and done["result"]["level"] == 4


def test_a_poor_result_places_at_the_first_level(client, db, course):
    done = play(client, db, start(client), ["wrong"] * 8)
    assert done["result"]["level"] == 1 and done["result"]["correct"] == 0
    assert all(t["correct"] == 0 for t in done["result"]["topics"])


def test_a_finished_run_cannot_be_answered_again(client, db, course):
    done = play(client, db, start(client), ["right"] * 8)
    response = client.post(f"/api/skills/placement/{done['id']}/answer", json={"question_id": 1, "selected_answer": "A"})
    assert response.status_code == 409 and "finished" in response.json()["detail"]


def test_after_finishing_a_new_run_can_be_started(client, db, course):
    first = play(client, db, start(client), ["right"] * 8)
    second = start(client)
    assert second["id"] != first["id"] and second["status"] == "in_progress" and second["answered"] == 0


def test_the_run_is_shorter_when_there_are_few_questions(client, db, course):
    keep = [q.id for q in db.scalars(select(Question).order_by(Question.id).limit(3))]
    db.execute(text("DELETE FROM questions WHERE id NOT IN (%s)" % ",".join(map(str, keep))))
    db.commit()
    state = start(client)
    assert state["total"] == 3
    done = play(client, db, state, ["right"] * 3)
    assert done["status"] == "completed" and done["result"]["answered"] == 3


def test_there_is_no_placement_quiz_without_questions(client, db, course):
    db.execute(text("DELETE FROM questions"))
    db.commit()
    assert client.post("/api/skills/placement").status_code == 404


def test_placement_answers_are_not_a_quiz_so_they_make_no_mistakes_or_memory(client, db, course):
    play(client, db, start(client), ["wrong"] * 8)
    db.expire_all()
    assert db.query(Mistake).count() == 0 and db.query(LearningProfile).count() == 0 and db.query(Quiz).count() == 0


def test_skipping_is_remembered_and_the_placement_can_still_be_taken_later(client, db, course):
    assert client.post("/api/skills/placement/skip").json() == {"status": "skipped", "run_id": None}
    assert skills(client)["placement"]["status"] == "skipped"
    assert client.post("/api/skills/placement/skip").json()["status"] == "skipped"  # saying it twice is fine
    play(client, db, start(client), ["right"] * 8)
    assert skills(client)["placement"]["status"] == "completed"


def test_skipping_after_finishing_does_not_undo_it(client, db, course):
    play(client, db, start(client), ["right"] * 8)
    assert client.post("/api/skills/placement/skip").json()["status"] == "completed"


def test_skipping_does_not_set_a_level(client, course):
    client.post("/api/skills/placement/skip")
    assert skills(client)["overall"]["starting_level"] is None


# --- one person's levels are theirs alone ------------------------------------------------------------------------------


@pytest.fixture
def other(db, bare_client):
    """A second person in a second browser."""
    from fastapi.testclient import TestClient

    from app.main import app

    person = make_user(db, "other@example.com", "Other")
    return person, sign_in(db, TestClient(app), person)


def test_levels_are_private(client, db, course, user, other):
    person, other_client = other
    answer(db, user, "Databases", times=5)
    client.put("/api/skills/overall", json={"level": 4})
    client.put("/api/skills/topics/Python Basics", json={"level": 3})

    theirs = skills(other_client)
    assert theirs["overall"]["level"] is None and theirs["events"] == [] and not any(t["rated"] for t in theirs["topics"])
    assert db.query(SkillLevel).filter_by(user_id=person.id).count() == 0
    assert other_client.post("/api/skills/events/seen").json() == {"marked": 0}
    assert len(skills(client)["events"]) == 1  # theirs did not touch mine


def test_the_same_topic_gives_each_person_their_own_row(client, db, course, user, other):
    person, _ = other
    answer(db, user, "Databases", times=3)
    mine_before = row(db, user.id, "Databases").rating
    skill_service.record_answer(db, person.id, "Databases", Difficulty.MEDIUM, False)
    db.commit()
    assert row(db, user.id, "Databases").rating == mine_before and row(db, user.id, "Databases").answers == 3
    assert row(db, person.id, "Databases").answers == 1 and row(db, person.id, "Databases").rating < 1000
    assert client.put("/api/skills/topics/Databases", json={"level": 4}).status_code == 200
    assert row(db, person.id, "Databases").level == 1  # choosing mine did not change theirs


def test_a_question_that_is_not_visible_is_never_served_even_if_it_was_stored_on_a_run(client, db, course, user, other):
    person, _ = other
    library = db.scalars(select(Question)).first()
    private = Question(
        user_id=person.id, course_id=library.course_id, week_id=library.week_id, topic="Secret Topic", question_text="secret?",
        option_a="a", option_b="b", option_c="c", option_d="d", correct_answer=library.correct_answer, explanation="e", difficulty=Difficulty.MEDIUM,
    )
    db.add(private)
    db.commit()
    state = start(client)
    db.get(PlacementRun, state["id"]).current_question_id = private.id
    db.commit()
    assert start(client)["question"]["id"] != private.id


def test_someone_elses_placement_run_is_404_and_untouched(client, db, course, other):
    _, other_client = other
    state = start(client)
    body = {"question_id": state["question"]["id"], "selected_answer": "A"}
    assert other_client.post(f"/api/skills/placement/{state['id']}/answer", json=body).status_code == 404
    assert skills(other_client)["placement"]["run_id"] is None
    db.expire_all()
    assert db.get(PlacementRun, state["id"]).answers == []


def test_two_people_can_each_have_a_placement_run_at_once(client, db, course, other):
    _, other_client = other
    mine, theirs = start(client), start(other_client)
    assert mine["id"] != theirs["id"]


def test_a_question_made_from_someone_elses_document_is_not_offered_or_listed(client, db, course, user, other):
    person, other_client = other
    library = db.scalars(select(Question)).first()
    private = Question(
        user_id=person.id, course_id=library.course_id, week_id=library.week_id, topic="Secret Topic", question_text="?",
        option_a="a", option_b="b", option_c="c", option_d="d", correct_answer=library.correct_answer, explanation="e", difficulty=Difficulty.MEDIUM,
    )
    db.add(private)
    db.commit()
    assert private.id not in [c[0] for c in question_repository.placement_pool(db, user.id)]
    assert private.id in [c[0] for c in question_repository.placement_pool(db, person.id)]
    assert "Secret Topic" not in {t["topic"] for t in skills(client)["topics"]}
    assert "Secret Topic" in {t["topic"] for t in skills(other_client)["topics"]}
    assert client.put("/api/skills/topics/Secret Topic", json={"level": 2}).status_code == 404


def test_visitors_get_401_on_every_skills_route(bare_client):
    calls = [("get", "/api/skills"), ("put", "/api/skills/topics/Databases"), ("put", "/api/skills/overall"),
             ("post", "/api/skills/events/seen"), ("post", "/api/skills/placement"), ("post", "/api/skills/placement/skip"),
             ("post", "/api/skills/placement/1/answer")]
    for method, path in calls:
        response = bare_client.request(method.upper(), path, json={"level": 2, "question_id": 1, "selected_answer": "A"})
        assert response.status_code == 401, path


# --- 0004 -> 0005 ------------------------------------------------------------------------------------------------------


def test_the_skill_tables_are_added_without_touching_existing_data_and_can_be_removed(old_engine):  # noqa: F811
    migrate(old_engine, "upgrade", "0004")
    user = insert(old_engine, "users", email="old@example.com", display_name="Old", password_hash="x")
    migrate(old_engine, "upgrade", "0005")
    with old_engine.connect() as connection:
        names = {r[0] for r in connection.execute(text("SELECT name FROM sqlite_master WHERE type='table'"))}
        assert {"skill_levels", "skill_profiles", "skill_events", "placement_runs"} <= names
        assert connection.execute(text("SELECT email FROM users WHERE id = :i"), {"i": user}).scalar() == "old@example.com"

    migrate(old_engine, "downgrade", "0004")
    with old_engine.connect() as connection:
        names = {r[0] for r in connection.execute(text("SELECT name FROM sqlite_master WHERE type='table'"))}
        assert not names & {"skill_levels", "skill_profiles", "skill_events", "placement_runs"} and "users" in names


def test_deleting_an_account_removes_its_skill_rows(client, db, course, user):
    answer(db, user, "Databases", times=5)
    client.put("/api/skills/overall", json={"level": 2})
    start(client)
    assert db.query(SkillLevel).count() and db.query(SkillEvent).count() and db.query(SkillProfile).count() and db.query(PlacementRun).count()
    db.execute(text("DELETE FROM users WHERE id = :i"), {"i": user.id})
    db.commit()
    assert not (db.query(SkillLevel).count() or db.query(SkillEvent).count() or db.query(SkillProfile).count() or db.query(PlacementRun).count())
