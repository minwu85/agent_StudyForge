"""The dashboard the person arranged: a welcome note, and which widgets show in what order (0.24.0)."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models.preferences import UserPreferences
from tests.integration.conftest import make_user, sign_in

URL = "/api/preferences/dashboard"
ORDER = ["numbers", "recent", "goal", "activity", "material", "jump"]


def layout(*ids, hidden=()):
    return [{"id": i, "visible": i not in hidden} for i in ids or ORDER]


def save(client, note=None, widgets=None):
    return client.put(URL, json={"welcome_note": note, "widgets": layout() if widgets is None else widgets})


def test_before_anything_is_saved_everything_shows_in_the_standard_order(client, db):
    assert client.get(URL).json() == {"welcome_note": None, "widgets": layout()}
    assert db.scalars(select(UserPreferences)).all() == []  # looking does not create a row


def test_a_saved_note_and_layout_come_back(client):
    widgets = layout("jump", "goal", "numbers", "recent", "activity", "material", hidden=("activity",))

    response = save(client, "Exams on the 3rd.\nKeep going.", widgets)

    assert response.status_code == 200
    assert response.json() == {"welcome_note": "Exams on the 3rd.\nKeep going.", "widgets": widgets}
    assert client.get(URL).json() == response.json()


def test_saving_again_changes_the_one_row(client, db):
    save(client, "first")
    save(client, "second")

    (row,) = db.scalars(select(UserPreferences)).all()
    assert row.welcome_note == "second"


@pytest.mark.parametrize(
    "given, kept",
    [
        ("  hello  ", "hello"),
        ("   ", None),
        ("", None),
        ("a\r\nb", "a\nb"),
        ("nul\x00byte", "nulbyte"),
        ("<b>bold</b>", "<b>bold</b>"),  # kept as typed; the page shows it as text
    ],
)
def test_the_note_is_tidied(client, given, kept):
    assert save(client, given).json()["welcome_note"] == kept


def test_the_note_may_be_280_characters_and_no_more(client):
    assert save(client, "x" * 280).status_code == 200
    assert save(client, "  " + "x" * 280 + "  ").status_code == 200  # counted after trimming
    assert save(client, "x" * 281).status_code == 422
    assert client.get(URL).json()["welcome_note"] == "x" * 280


def test_half_a_character_is_dropped_rather_than_breaking_the_database(client):
    body = b'{"welcome_note": "a\\ud800b", "widgets": []}'  # half of an emoji, which only a hand-made request sends

    response = client.put(URL, content=body, headers={"content-type": "application/json"})

    assert response.status_code == 200
    assert response.json()["welcome_note"] == "ab"


@pytest.mark.parametrize(
    "widgets",
    [
        [{"id": "weather", "visible": True}],
        [{"id": "goal", "visible": True}, {"id": "goal", "visible": False}],
        [{"id": "goal"}],
        "goal",
    ],
)
def test_a_layout_that_makes_no_sense_is_refused(client, widgets):
    save(client, "kept")

    assert save(client, "changed", widgets).status_code == 422
    assert client.get(URL).json()["welcome_note"] == "kept"


@pytest.mark.parametrize("body", [{}, {"welcome_note": "x"}, {"widgets": []}])
def test_both_parts_must_be_sent_so_neither_is_wiped_by_leaving_it_out(client, body):
    assert client.put(URL, json=body).status_code == 422


def test_widgets_left_out_are_added_at_the_end_and_shown(client):
    response = save(client, None, layout("jump", "goal", hidden=("goal",)))

    assert response.json()["widgets"] == layout("jump", "goal", "numbers", "recent", "activity", "material", hidden=("goal",))


@pytest.mark.parametrize(
    "stored, expected",
    [
        (None, layout()),
        ("nonsense", layout()),
        (5, layout()),
        ({"id": "jump"}, layout()),
        (
            [{"id": "gone_widget", "visible": True}, {"id": "jump", "visible": False}, {"id": "jump", "visible": True}],
            layout("jump", "numbers", "recent", "goal", "activity", "material", hidden=("jump",)),
        ),
        ([5, {"visible": False}, {"id": ["x"]}, {"id": "goal", "visible": "no"}], layout("goal", "numbers", "recent", "activity", "material", "jump")),
    ],
)
def test_whatever_is_stored_a_usable_layout_comes_out(client, db, user, stored, expected):
    db.add(UserPreferences(user_id=user.id, dashboard_widgets=stored))
    db.commit()

    assert client.get(URL).json()["widgets"] == expected


def test_each_person_has_their_own(client, bare_client, db):
    save(client, "Ana's", layout("jump"))
    bo = sign_in(db, TestClient(app), make_user(db, "bo@example.com", "Bo"))

    assert bo.get(URL).json() == {"welcome_note": None, "widgets": layout()}
    save(bo, "Bo's")

    assert client.get(URL).json()["welcome_note"] == "Ana's"
