"""The message centre (0.25.0): what is written when a quiz is handed in, reading it, the switches and the daily goal."""

from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text

from app.main import app
from app.models.message import Message
from app.models.preferences import UserPreferences
from app.models.quiz import Quiz
from app.models.skill import SkillEvent
from app.services import message_service, mistake_service
from tests.integration.conftest import make_user, sign_in
from tests.integration.test_migrations import differences, fresh_engine, migrate  # noqa: F401  (a fixture)
from tests.integration.test_quiz_flow import correct_answers, create_quiz, submit

URL = "/api/messages"


def inbox(client):
    response = client.get(URL)
    assert response.status_code == 200, response.text
    return response.json()


def kinds(client):
    return sorted(item["kind"] for item in inbox(client)["items"])


def only(client, kind):
    (message,) = [item for item in inbox(client)["items"] if item["kind"] == kind]
    return message


def hand_in(client, db, plan, **filters):
    """One quiz, answered as `plan` says ('right', 'wrong' or 'skip' per question)."""
    quiz = create_quiz(client, question_count=len(plan), **filters)
    response = submit(client, quiz, correct_answers(db), plan)
    assert response.status_code == 200, response.text
    return response.json()


def level_up(client, db):
    """Eight right answers on one topic are enough to reach Developing."""
    hand_in(client, db, ["right"] * 8, topic="Python Basics")


def set_goal(client, goal):
    assert client.put("/api/preferences/goal", json={"daily_goal": goal}).status_code == 200


# --- what is written ----------------------------------------------------------------------------------------------------


def test_a_new_person_has_no_messages_and_every_kind_on(client, db):
    assert inbox(client) == {"unread": 0, "items": []}
    assert client.get(f"{URL}/unread").json() == {"unread": 0}
    assert client.get(f"{URL}/settings").json() == {"goal": True, "mistakes": True, "level": True}
    assert db.scalars(select(UserPreferences)).all() == []  # looking does not create a row


def test_handing_in_with_mistakes_says_the_goal_is_reached_and_what_is_waiting(client, db, course):
    hand_in(client, db, ["wrong", "wrong", "right"])

    assert inbox(client)["unread"] == 2
    goal = only(client, "goal")
    assert (goal["title"], goal["link"], goal["read"]) == ("Daily goal reached", "/", False)
    assert goal["body"] == "You finished 1 quiz today, and your goal is 1."
    mistakes = only(client, "mistakes")
    assert (mistakes["title"], mistakes["link"]) == ("Mistakes waiting", "/mistakes")
    assert mistakes["body"] == "2 questions you last got wrong are in your mistakes notebook."


def test_a_second_quiz_the_same_day_adds_no_second_copy_but_updates_the_count(client, db, course, monkeypatch):
    errors = []
    monkeypatch.setattr(message_service.log, "exception", lambda *args: errors.append(args))
    hand_in(client, db, ["wrong"], topic="Databases")
    assert only(client, "mistakes")["body"] == "1 question you last got wrong is in your mistakes notebook."

    hand_in(client, db, ["wrong", "wrong"], topic="Web Development")

    assert kinds(client) == ["goal", "mistakes"]
    assert only(client, "mistakes")["body"] == "3 questions you last got wrong are in your mistakes notebook."
    assert errors == []  # no second copy was even tried: the unique key is the backstop, not the plan


def test_the_goal_message_waits_for_the_goal(client, db, course):
    set_goal(client, 2)

    hand_in(client, db, ["right"])
    assert kinds(client) == []
    hand_in(client, db, ["right"])

    assert only(client, "goal")["body"] == "You finished 2 quizzes today, and your goal is 2."


def test_yesterdays_quizzes_do_not_count_towards_todays_goal(client, db, course):
    set_goal(client, 2)
    hand_in(client, db, ["right"])
    (earlier,) = db.scalars(select(Quiz)).all()
    earlier.completed_at = earlier.completed_at - timedelta(days=1)
    db.commit()

    hand_in(client, db, ["right"])

    assert kinds(client) == []


def test_getting_everything_right_says_nothing_about_mistakes(client, db, course):
    hand_in(client, db, ["right", "right"])

    assert kinds(client) == ["goal"]


def test_an_all_right_quiz_does_not_bring_up_older_mistakes(client, db, course):
    client.patch(f"{URL}/settings", json={"mistakes": False})
    hand_in(client, db, ["wrong"], topic="Databases")
    client.patch(f"{URL}/settings", json={"mistakes": True})

    hand_in(client, db, ["right"], topic="Web Development")

    assert kinds(client) == ["goal"]


def test_a_level_up_is_a_message(client, db, course):
    level_up(client, db)

    message = only(client, "level")
    assert message["title"] == "Level up: Python Basics"
    assert message["body"] == "You are now Developing."
    assert message["link"] == "/skills"


def test_an_older_level_up_is_not_repeated_by_the_next_quiz(client, db, course):
    level_up(client, db)
    hand_in(client, db, ["right"], topic="Databases")

    assert [m["kind"] for m in inbox(client)["items"]].count("level") == 1


def test_handing_the_same_quiz_in_again_writes_nothing(client, db, course):
    quiz = create_quiz(client, question_count=1)
    submit(client, quiz, correct_answers(db), ["wrong"])
    before = inbox(client)

    assert submit(client, quiz, correct_answers(db), ["wrong"]).status_code == 400
    assert inbox(client) == before


@pytest.mark.parametrize("kind", ["goal", "mistakes", "level"])
def test_a_kind_switched_off_is_not_written(client, db, course, kind):
    assert client.patch(f"{URL}/settings", json={kind: False}).status_code == 200

    hand_in(client, db, ["right"] * 8, topic="Python Basics")
    hand_in(client, db, ["wrong"], topic="Databases")

    assert kinds(client) == sorted({"goal", "mistakes", "level"} - {kind})


def test_once_nothing_is_waiting_the_mistakes_message_no_longer_asks(client, db, course):
    hand_in(client, db, ["wrong"], topic="Databases")
    assert only(client, "mistakes")["read"] is False

    practice = client.post("/api/mistakes/practice", json={}).json()
    assert submit(client, practice, correct_answers(db), ["right"]).status_code == 200

    assert only(client, "mistakes")["read"] is True


def test_clearing_mistakes_counts_even_with_the_messages_switched_off(client, db, course):
    hand_in(client, db, ["wrong"], topic="Databases")
    client.patch(f"{URL}/settings", json={"mistakes": False})

    practice = client.post("/api/mistakes/practice", json={}).json()
    submit(client, practice, correct_answers(db), ["right"])

    assert only(client, "mistakes")["read"] is True


def test_a_new_days_mistakes_message_replaces_the_older_one(client, db, course, user):
    old = Message(user_id=user.id, kind="mistakes", dedupe_key="mistakes:2000-01-01", title="t", body="b", link="/mistakes")
    db.add(old)
    db.commit()

    hand_in(client, db, ["wrong"])

    mistakes = [item for item in inbox(client)["items"] if item["kind"] == "mistakes"]
    assert [item["read"] for item in mistakes] == [False, True]  # newest first


@pytest.mark.parametrize("broken", ["_level_ups", "_goal", "_mistakes"])
def test_a_message_that_cannot_be_written_never_costs_the_hand_in(client, db, course, monkeypatch, broken):
    def fail(*args):
        raise RuntimeError("no message today")

    monkeypatch.setattr(message_service, broken, fail)

    result = hand_in(client, db, ["wrong"] + ["right"] * 7, topic="Python Basics")

    assert result["status"] == "completed"
    others = {"_level_ups": {"goal", "mistakes"}, "_goal": {"level", "mistakes"}, "_mistakes": {"goal", "level"}}
    assert set(kinds(client)) == others[broken]


def test_a_message_the_database_refuses_does_not_take_the_others_with_it(client, db, course, monkeypatch):
    def twice(db, user_id, *args):
        for _ in range(2):  # the same key twice: the database refuses it at the commit
            db.add(Message(user_id=user_id, kind="level", dedupe_key="level:1", title="t", body="b", link="/skills"))

    monkeypatch.setattr(message_service, "_level_ups", twice)

    result = hand_in(client, db, ["wrong"])

    assert result["status"] == "completed"
    assert kinds(client) == ["goal", "mistakes"]


def test_a_failure_part_way_through_leaves_no_half_message(client, db, course, monkeypatch):
    def fail(*args):
        raise RuntimeError("count failed")

    monkeypatch.setattr(mistake_service, "count_open_mistakes", fail)

    hand_in(client, db, ["wrong"])

    assert kinds(client) == ["goal"]


# --- reading ------------------------------------------------------------------------------------------------------------


def test_newest_messages_come_first_and_times_say_they_are_utc(client, db, course):
    hand_in(client, db, ["wrong"])

    items = inbox(client)["items"]

    assert [item["id"] for item in items] == sorted((item["id"] for item in items), reverse=True)
    for item in items:
        assert datetime.fromisoformat(item["created_at"]).utcoffset().total_seconds() == 0


def test_the_list_stops_at_fifty_but_counts_every_unread_one(client, db, user):
    db.add_all(
        Message(user_id=user.id, kind="goal", dedupe_key=f"goal:{i}", title="t", body="b", link="/") for i in range(53)
    )
    db.commit()

    body = inbox(client)

    assert len(body["items"]) == 50 and body["unread"] == 53


def test_reading_one_message(client, db, course):
    hand_in(client, db, ["wrong"])
    goal = only(client, "goal")

    assert client.post(f"{URL}/{goal['id']}/read").json() == {"unread": 1}
    assert client.post(f"{URL}/{goal['id']}/read").json() == {"unread": 1}  # again changes nothing
    assert only(client, "goal")["read"] is True and only(client, "mistakes")["read"] is False
    assert client.post(f"{URL}/999/read").status_code == 404


def test_reading_all_leaves_what_arrived_after_the_page_was_loaded(client, db, course, user):
    hand_in(client, db, ["wrong"])
    seen = max(item["id"] for item in inbox(client)["items"])
    db.add(Message(user_id=user.id, kind="goal", dedupe_key="goal:later", title="t", body="b", link="/"))
    db.commit()

    assert client.post(f"{URL}/read-all", json={"up_to": seen}).json() == {"unread": 1}
    assert [item["read"] for item in inbox(client)["items"]] == [False, True, True]


@pytest.mark.parametrize("how", ["one", "all"])
def test_reading_a_level_up_message_counts_as_got_it(client, db, course, how):
    level_up(client, db)
    message = only(client, "level")
    assert len(client.get("/api/skills").json()["events"]) == 1

    if how == "one":
        client.post(f"{URL}/{message['id']}/read")
    else:
        client.post(f"{URL}/read-all", json={"up_to": message["id"]})

    assert client.get("/api/skills").json()["events"] == []


def test_reading_one_level_up_leaves_the_others_to_be_celebrated(client, db, course):
    level_up(client, db)
    hand_in(client, db, ["right"] * 8, topic="Databases")
    first = next(m for m in inbox(client)["items"] if m["title"] == "Level up: Python Basics")

    client.post(f"{URL}/{first['id']}/read")

    assert [e["topic"] for e in client.get("/api/skills").json()["events"]] == ["Databases"]


def test_got_it_on_home_reads_the_level_messages_and_no_others(client, db, course):
    level_up(client, db)

    client.post("/api/skills/events/seen")

    assert only(client, "level")["read"] is True
    assert only(client, "goal")["read"] is False


def test_another_person_sees_none_of_it_and_cannot_change_it(client, bare_client, db, course):
    level_up(client, db)
    message = only(client, "level")
    bo = sign_in(db, TestClient(app), make_user(db, email="bo@example.com", name="Bo"))

    assert inbox(bo) == {"unread": 0, "items": []}
    assert bo.post(f"{URL}/{message['id']}/read").status_code == 404
    assert bo.post(f"{URL}/read-all", json={"up_to": 10_000}).json() == {"unread": 0}
    bo.post("/api/skills/events/seen")

    assert only(client, "level")["read"] is False
    assert len(db.scalars(select(SkillEvent).where(SkillEvent.seen_at.is_(None))).all()) == 1


# --- the switches and the goal ------------------------------------------------------------------------------------------


def test_one_switch_changes_and_the_others_stay(client):
    assert client.patch(f"{URL}/settings", json={"goal": False}).json() == {"goal": False, "mistakes": True, "level": True}
    assert client.patch(f"{URL}/settings", json={"level": False}).json() == {"goal": False, "mistakes": True, "level": False}
    assert client.patch(f"{URL}/settings", json={}).json() == {"goal": False, "mistakes": True, "level": False}
    assert client.patch(f"{URL}/settings", json={"goal": True}).json() == {"goal": True, "mistakes": True, "level": False}
    assert client.patch(f"{URL}/settings", json={"goal": "maybe"}).status_code == 422


def test_the_goal_is_kept_on_the_account(client):
    assert client.get("/api/preferences/goal").json() == {"daily_goal": None}

    set_goal(client, 3)

    assert client.get("/api/preferences/goal").json() == {"daily_goal": 3}


@pytest.mark.parametrize("payload", [{}, {"daily_goal": 0}, {"daily_goal": 11}, {"daily_goal": None}, {"daily_goal": "lots"}])
def test_a_goal_outside_one_to_ten_is_refused(client, payload):
    set_goal(client, 4)

    assert client.put("/api/preferences/goal", json=payload).status_code == 422
    assert client.get("/api/preferences/goal").json() == {"daily_goal": 4}


def test_saving_the_dashboard_leaves_the_goal_and_switches_alone(client):
    set_goal(client, 3)
    client.patch(f"{URL}/settings", json={"mistakes": False})

    client.put("/api/preferences/dashboard", json={"welcome_note": "hi", "widgets": []})

    assert client.get("/api/preferences/goal").json() == {"daily_goal": 3}
    assert client.get(f"{URL}/settings").json()["mistakes"] is False


# --- the migration ------------------------------------------------------------------------------------------------------


def test_a_row_from_before_the_message_centre_gets_every_kind_switched_on(fresh_engine):  # noqa: F811
    migrate(fresh_engine, "upgrade", "0008")
    with fresh_engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO users (id, email, display_name, password_hash, role, avatar_colour, is_active, ai_enabled, "
                "failed_login_attempts, "
                "created_at) VALUES (1, 'a@b.c', 'A', 'x', 'USER', 'leaf', 1, 0, 0, '2026-01-01')"
            )
        )
        connection.execute(text("INSERT INTO user_preferences (user_id, updated_at) VALUES (1, '2026-01-01')"))

    migrate(fresh_engine, "upgrade", "head")

    with fresh_engine.connect() as connection:
        row = connection.execute(
            text("SELECT daily_goal, notify_goal, notify_mistakes, notify_level FROM user_preferences")
        ).one()
    assert tuple(row) == (None, 1, 1, 1)
    assert differences(fresh_engine) == []


def test_the_migration_can_be_undone_and_redone(fresh_engine):  # noqa: F811
    migrate(fresh_engine, "upgrade", "head")
    migrate(fresh_engine, "downgrade", "0008")

    with fresh_engine.connect() as connection:
        columns = {row[1] for row in connection.execute(text("PRAGMA table_info(user_preferences)"))}
        tables = {row[0] for row in connection.execute(text("SELECT name FROM sqlite_master WHERE type='table'"))}
    assert "notify_goal" not in columns and "daily_goal" not in columns and "messages" not in tables

    migrate(fresh_engine, "upgrade", "head")
    assert differences(fresh_engine) == []
