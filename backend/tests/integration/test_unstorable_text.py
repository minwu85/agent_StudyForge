"""Text the database cannot hold is refused, not crashed on (0.24.1).

JSON can carry half of a surrogate pair (half an emoji), which has no UTF-8 form, and a NUL, which PostgreSQL will not
store. No browser user types either; a hand-made request can.
"""

import json
import re

import pytest

from app.api.text_guard import MESSAGE
from app.models.user import User
from tests.integration.test_private_routes import all_routes

HALF = "ab\ud800cd"
NUL = "ab\x00cd"

WRITING_ROUTES = sorted((method, path) for method, path in all_routes() if method in {"POST", "PUT", "PATCH"})


def send(client, method, url, payload, content_type="application/json"):
    # json.dumps escapes a lone surrogate (\ud800), which is how it travels; httpx's own `json=` cannot encode it.
    body = payload if isinstance(payload, bytes) else json.dumps(payload).encode()
    return client.request(method, url, content=body, headers={"content-type": content_type})


def assert_refused(response):
    assert response.status_code == 422, response.text
    assert response.json() == {"detail": MESSAGE}


@pytest.mark.parametrize("method, path", WRITING_ROUTES)
def test_every_route_that_takes_a_body_refuses_it(bare_client, method, path):
    url = re.sub(r"\{[^}]+\}", "1", path)

    assert_refused(send(bare_client, method, url, {"anything": HALF}))


# The fields that answered 500 before the fix.
FIELDS = [
    ("POST", "/api/auth/register", {"email": "new@example.com", "display_name": HALF, "password": "long-enough-pass-1"}),
    ("POST", "/api/auth/register", {"email": f"{HALF}@example.com", "display_name": "N", "password": "long-enough-pass-1"}),
    ("POST", "/api/auth/login", {"email": f"{HALF}@example.com", "password": "x"}),
    ("PATCH", "/api/auth/me", {"display_name": HALF}),
    ("PATCH", "/api/auth/me", {"avatar_colour": HALF}),
    ("POST", "/api/agent/chat", {"message": HALF}),
    ("POST", "/api/study/chat", {"question": HALF}),
    ("POST", "/api/tutor/sessions", {"topic": HALF}),
    ("POST", "/api/quizzes", {"title": HALF}),
    ("POST", "/api/quizzes", {"topic": HALF}),
    ("PATCH", "/api/quizzes/1", {"title": HALF}),
    ("POST", "/api/quizzes/generate-questions", {"topic": HALF}),
    ("POST", "/api/coding/questions/1/submit", {"code": HALF}),
    ("POST", "/api/documents/search", {"query": HALF}),
]


@pytest.mark.parametrize("method, url, payload", FIELDS)
def test_a_field_that_used_to_crash_is_refused(client, course, method, url, payload):
    assert_refused(send(client, method, url, payload))


@pytest.mark.parametrize(
    "payload",
    [
        {"display_name": NUL},
        {"display_name": "ab\udfffcd"},  # the second half on its own
        {"display_name": "Sam", "extra": {"deep": [1, ["a", {"b": HALF}]]}},  # nested in something ignored
        {"display_name": "Sam", HALF: 1},  # a key, which a validation error would echo back
        [HALF],
        HALF,
        b'{"display_name": "ab\xed\xa0\x80cd"}',  # the half as raw bytes rather than an escape
    ],
    ids=["nul", "second half", "nested", "key", "list", "bare string", "raw bytes"],
)
def test_it_is_found_wherever_it_hides(client, payload):
    assert_refused(send(client, "PATCH", "/api/auth/me", payload))


def test_a_nul_in_a_route_that_sqlite_would_accept_is_refused(client):
    assert_refused(send(client, "PUT", "/api/preferences/dashboard", {"welcome_note": NUL, "widgets": []}))


def test_another_json_content_type_is_checked_too(client):
    assert_refused(send(client, "PATCH", "/api/auth/me", {"display_name": HALF}, "application/merge-patch+json"))


def test_a_refused_request_changes_nothing(client, db, user):
    assert_refused(send(client, "PATCH", "/api/auth/me", {"display_name": "Someone Else", "avatar_colour": HALF}))

    db.expire_all()
    assert db.get(User, user.id).display_name == "Tester"


def test_a_whole_emoji_is_fine(client):
    response = send(client, "PATCH", "/api/auth/me", {"display_name": "Sam 😀"})  # escaped as two halves in the body

    assert response.status_code == 200, response.text
    assert response.json()["display_name"] == "Sam 😀"


def test_a_body_that_is_not_json_is_still_answered_as_before(client):
    response = send(client, "PATCH", "/api/auth/me", b"{not json")

    assert response.status_code == 422
    assert response.json()["detail"] != MESSAGE


@pytest.mark.parametrize("content_type", ["application/json", "application/octet-stream"])
def test_junk_sent_to_a_route_that_reads_no_body_is_ignored_as_before(client, content_type):
    assert send(client, "POST", "/api/auth/logout", b"{not json", content_type).status_code < 300
