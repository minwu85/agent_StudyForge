import json
import re

from sqlalchemy import select

from app.models.tutor import TutorTurn


def start(client, course, **extra):
    return client.post("/api/tutor/sessions", json={"course_id": course.id, **extra})


def current_correct_letter(db, session_id):
    db.expire_all()
    turn = db.scalars(select(TutorTurn).where(TutorTurn.session_id == session_id).order_by(TutorTurn.turn_order.desc())).first()
    return turn.correct_answer.value


def answer(client, db, session_id, right):
    correct = current_correct_letter(db, session_id)
    chosen = correct if right else next(o for o in "ABCD" if o != correct)
    response = client.post(f"/api/tutor/sessions/{session_id}/answer", json={"selected_answer": chosen})
    assert response.status_code == 200, response.text
    return response.json()


def test_starting_a_session_creates_the_first_turn_and_hides_the_answer(client, course, material):
    response = start(client, course)

    assert response.status_code == 200, response.text
    session = response.json()
    assert (session["difficulty"], session["status"], session["questions_asked"]) == ("medium", "active", 0)
    (turn,) = session["turns"]
    assert turn["difficulty_at_time"] == "medium" and turn["document_filename"] == "notes.pdf"
    assert "_____" in turn["question_text"] and turn["explanation"]
    assert "correct_answer" not in json.dumps(session)


def test_starting_without_any_processed_material_is_a_404(client, course):
    assert start(client, course).status_code == 404


def test_a_week_filter_that_has_no_documents_is_a_404(client, course, material):
    other_week = course.weeks[1].id
    assert start(client, course, week_ids=[other_week]).status_code == 404


def test_a_hint_is_masked_and_is_remembered_on_the_turn(client, course, material):
    session = start(client, course).json()

    hint = client.post(f"/api/tutor/sessions/{session['id']}/hint").json()["hint"]

    assert re.fullmatch(r"\w_+\w|\w_?", hint), hint
    assert client.get(f"/api/tutor/sessions/{session['id']}").json()["turns"][0]["hint_used"] is True


def test_a_full_session_adapts_difficulty_and_ends_when_material_runs_out(client, db, course, material):
    session_id = start(client, course).json()["id"]

    first = answer(client, db, session_id, right=True)
    assert (first["is_correct"], first["difficulty_changed"], len(first["session"]["turns"])) == (True, False, 2)

    second = answer(client, db, session_id, right=True)  # two right in a row: step up
    assert (second["difficulty_changed"], second["previous_difficulty"], second["new_difficulty"]) == (True, "medium", "hard")
    assert second["session"]["correct_streak"] == 0  # both streaks reset on a change
    assert len(second["session"]["turns"]) == 3 and second["session"]["status"] == "active"

    third = answer(client, db, session_id, right=False)  # the third and last chunk
    final = third["session"]
    assert (third["is_correct"], final["status"], len(final["turns"])) == (False, "ended", 3)
    assert (final["questions_asked"], final["questions_correct"]) == (3, 2)
    assert [t["difficulty_at_time"] for t in final["turns"]] == ["medium", "medium", "hard"]
    assert [t["is_correct"] for t in final["turns"]] == [True, True, False]


def test_each_chunk_is_used_at_most_once_per_session(client, db, course, material):
    session_id = start(client, course).json()["id"]
    answer(client, db, session_id, right=True)
    answer(client, db, session_id, right=True)

    explanations = [t["explanation"] for t in client.get(f"/api/tutor/sessions/{session_id}").json()["turns"]]

    assert len(explanations) == len(set(explanations)) == 3


def test_two_wrong_answers_in_a_row_step_the_difficulty_down(client, db, course, material):
    session_id = start(client, course).json()["id"]
    answer(client, db, session_id, right=False)

    second = answer(client, db, session_id, right=False)

    assert (second["difficulty_changed"], second["new_difficulty"]) == (True, "easy")


def test_an_ended_session_refuses_more_answers_and_hints(client, db, course, material):
    session_id = start(client, course).json()["id"]
    for _ in range(3):
        answer(client, db, session_id, right=True)

    assert client.post(f"/api/tutor/sessions/{session_id}/answer", json={"selected_answer": "A"}).status_code == 400
    assert client.post(f"/api/tutor/sessions/{session_id}/hint").status_code == 400


def test_an_unknown_session_is_a_404(client, course):
    assert client.get("/api/tutor/sessions/999").status_code == 404
    assert client.post("/api/tutor/sessions/999/answer", json={"selected_answer": "A"}).status_code == 404
