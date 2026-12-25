"""The accounts API against a real SQLite database, with real cookies (not Postgres)."""

import hashlib
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.config import settings
from app.main import app
from app.models.user import User, UserSession
from app.services import password_service

PASSWORD = "correct horse battery"
PUBLIC_FIELDS = {"id", "email", "display_name", "role", "avatar_colour", "created_at"}


@pytest.fixture
def client(bare_client):
    """These tests start from a browser nobody is signed in on (the shared `client` is signed in)."""
    return bare_client


@pytest.fixture(autouse=True)
def cheap_hashing(monkeypatch):
    monkeypatch.setattr(settings, "password_scrypt_n", 2**10)


def register(client, email="ana@example.com", name="Ana", password=PASSWORD):
    return client.post("/api/auth/register", json={"email": email, "display_name": name, "password": password})


def login(client, email="ana@example.com", password=PASSWORD):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def another_browser():
    """A second TestClient has its own cookie jar, like a second browser."""
    return TestClient(app)


def test_registering_signs_you_in_and_returns_only_public_fields(client):
    response = register(client)
    assert response.status_code == 201
    assert set(response.json()) == PUBLIC_FIELDS
    assert response.json()["email"] == "ana@example.com"
    assert client.get("/api/auth/me").json()["display_name"] == "Ana"


def test_the_session_cookie_cannot_be_read_by_script_and_is_not_sent_cross_site(client):
    cookie = register(client).headers["set-cookie"].lower()
    assert f"{settings.session_cookie_name}=" in cookie
    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert "path=/" in cookie


def test_the_first_account_is_the_admin_and_later_ones_are_not(client):
    assert register(client).json()["role"] == "admin"
    assert register(another_browser(), email="bo@example.com", name="Bo").json()["role"] == "user"


def test_an_email_is_trimmed_and_lower_cased_and_a_duplicate_is_refused_in_any_case(client):
    assert register(client, email="  Ana@Example.COM ").json()["email"] == "ana@example.com"
    duplicate = register(another_browser(), email="ANA@example.com")
    assert duplicate.status_code == 409
    assert "already exists" in duplicate.json()["detail"]


@pytest.mark.parametrize("email", ["", "no-at-sign", "a@b", "two@@example.com", "spa ce@example.com", "a@b.co" + "m" * 260])
def test_a_bad_email_is_refused(client, email):
    assert register(client, email=email).status_code == 422


def test_a_weak_or_blank_registration_is_refused_with_a_reason(client):
    short = register(client, password="short")
    assert short.status_code == 422 and "at least 12" in short.json()["detail"]
    same = register(client, email="same@example.com", password="same@example.com")
    assert same.status_code == 422 and "email" in same.json()["detail"]
    assert register(client, name="   ").status_code == 422
    assert register(client, name="x" * 81).status_code == 422


def test_me_needs_a_valid_session(client):
    assert client.get("/api/auth/me").status_code == 401
    client.cookies.set(settings.session_cookie_name, "not-a-real-token")
    assert client.get("/api/auth/me").status_code == 401


def test_signing_in_again_after_signing_out(client):
    register(client)
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401

    again = login(client)
    assert again.status_code == 200 and again.json()["email"] == "ana@example.com"
    assert client.get("/api/auth/me").status_code == 200


def test_signing_out_ends_the_session_on_the_server_and_clears_the_cookie(client, db):
    register(client)
    token = client.cookies.get(settings.session_cookie_name)
    response = client.post("/api/auth/logout")
    assert "max-age=0" in response.headers["set-cookie"].lower() or "expires=" in response.headers["set-cookie"].lower()

    # Even with the old token put back by hand, the server no longer knows it.
    stale = another_browser()
    stale.cookies.set(settings.session_cookie_name, token)
    assert stale.get("/api/auth/me").status_code == 401
    assert db.scalars(select(UserSession)).all() == []


def test_signing_in_ignores_the_case_and_padding_of_the_email(client):
    register(client)
    assert login(another_browser(), email="  ANA@Example.COM ").status_code == 200


def test_a_wrong_password_and_an_unknown_email_get_the_same_answer(client):
    register(client)
    wrong = login(another_browser(), password="not the password")
    unknown = login(another_browser(), email="nobody@example.com")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "Incorrect email or password."}


def test_an_unknown_email_still_costs_one_password_check(client, monkeypatch):
    calls = []
    real = password_service.verify_password
    monkeypatch.setattr(password_service, "verify_password", lambda p, s: calls.append(1) or real(p, s))
    login(client, email="nobody@example.com")
    assert len(calls) == 1


@pytest.fixture
def quick_lock(monkeypatch):
    """An account lock below the five tries one address is allowed, to test the lock by itself (test_security does both)."""
    monkeypatch.setattr(settings, "login_max_failures", 3)


def test_enough_wrong_passwords_lock_the_account_even_against_the_right_one(client, quick_lock):
    register(client)
    other = another_browser()
    for _ in range(settings.login_max_failures):
        assert login(other, password="wrong").status_code == 401

    locked = login(other)  # the correct password
    assert locked.status_code == 429
    assert "Try again in 15 minutes" in locked.json()["detail"]


def test_the_lock_ends_and_signing_in_works_again(client, db, quick_lock):
    register(client)
    other = another_browser()
    for _ in range(settings.login_max_failures):
        login(other, password="wrong")
    user = db.scalars(select(User)).one()
    user.locked_until = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()

    assert login(other).status_code == 200


def test_a_success_resets_the_count_of_failures(client, quick_lock):
    register(client)
    other = another_browser()
    for _ in range(settings.login_max_failures - 1):
        login(other, password="wrong")
    assert login(other).status_code == 200
    for _ in range(settings.login_max_failures - 1):
        assert login(other, password="wrong").status_code == 401
    assert login(other).status_code == 200  # still not locked: the count started again from zero


def test_a_session_expires_after_its_lifetime_and_is_removed(client, db):
    register(client)
    session = db.scalars(select(UserSession)).one()
    session.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()

    assert client.get("/api/auth/me").status_code == 401
    assert db.scalars(select(UserSession)).all() == []


def test_a_session_lasts_the_configured_number_of_days(client, db):
    register(client)
    session = db.scalars(select(UserSession)).one()
    lifetime = session.expires_at.replace(tzinfo=timezone.utc) - session.created_at.replace(tzinfo=timezone.utc)
    assert abs(lifetime - timedelta(days=settings.session_days)) < timedelta(minutes=1)


def test_neither_the_password_nor_the_token_is_stored_readably(client, db):
    register(client)
    token = client.cookies.get(settings.session_cookie_name)
    user = db.scalars(select(User)).one()
    session = db.scalars(select(UserSession)).one()

    assert PASSWORD not in user.password_hash and user.password_hash.startswith("scrypt$")
    assert session.token_hash != token
    assert session.token_hash == hashlib.sha256(token.encode()).hexdigest()


def test_an_old_hash_is_replaced_by_a_stronger_one_when_its_owner_signs_in(client, db, monkeypatch):
    monkeypatch.setattr(settings, "password_scrypt_n", 2**9)
    register(client)
    assert db.scalars(select(User)).one().password_hash.startswith("scrypt$512$")

    monkeypatch.setattr(settings, "password_scrypt_n", 2**10)
    assert login(another_browser()).status_code == 200
    db.expire_all()
    assert db.scalars(select(User)).one().password_hash.startswith("scrypt$1024$")
    assert login(another_browser()).status_code == 200  # and the upgraded hash still works


def test_changing_the_password_needs_the_right_current_one(client):
    register(client)
    response = client.post("/api/auth/change-password", json={"current_password": "wrong", "new_password": "a brand new one"})
    assert response.status_code == 400
    assert "current password" in response.json()["detail"]
    assert login(another_browser()).status_code == 200  # nothing changed


def test_the_new_password_follows_the_same_rules_and_must_differ(client):
    register(client)
    short = client.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "short"})
    same = client.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": PASSWORD})
    email = client.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "ana@example.com"})
    assert (short.status_code, same.status_code, email.status_code) == (422, 422, 422)
    assert "different" in same.json()["detail"]


def test_changing_the_password_switches_the_password_and_ends_the_other_sessions_only(client):
    register(client)
    phone = another_browser()
    assert login(phone).status_code == 200

    done = client.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "a brand new one"})
    assert done.status_code == 204

    assert client.get("/api/auth/me").status_code == 200  # the browser that changed it stays signed in
    assert phone.get("/api/auth/me").status_code == 401  # every other one is signed out
    assert login(another_browser()).status_code == 401  # the old password is dead
    assert login(another_browser(), password="a brand new one").status_code == 200


def test_guessing_the_current_password_is_throttled_like_signing_in(client, quick_lock):
    register(client)
    for _ in range(settings.login_max_failures):
        assert client.post("/api/auth/change-password", json={"current_password": "x", "new_password": "a brand new one"}).status_code == 400
    blocked = client.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "a brand new one"})
    assert blocked.status_code == 429


def test_sign_out_everywhere_ends_every_session_and_says_how_many(client):
    register(client)
    phone, laptop = another_browser(), another_browser()
    login(phone)
    login(laptop)

    ended = client.post("/api/auth/logout-all")
    assert ended.status_code == 200 and ended.json() == {"ended": 3}
    for browser in (client, phone, laptop):
        assert browser.get("/api/auth/me").status_code == 401


def test_one_users_session_never_opens_another_users_account(client):
    register(client)
    bo = another_browser()
    register(bo, email="bo@example.com", name="Bo")

    assert client.get("/api/auth/me").json()["email"] == "ana@example.com"
    assert bo.get("/api/auth/me").json()["email"] == "bo@example.com"
    bo.post("/api/auth/logout-all")
    assert client.get("/api/auth/me").status_code == 200  # Bo signing out everywhere does not touch Ana


def test_the_private_account_routes_refuse_a_visitor(client):
    assert client.post("/api/auth/logout").status_code == 401
    assert client.post("/api/auth/logout-all").status_code == 401
    assert client.post("/api/auth/change-password", json={"current_password": "a", "new_password": "b"}).status_code == 401


def test_the_health_check_is_public_and_the_app_is_private(client, course):
    # Changed in 0.20.2, when every private route started to require a user. Written down so the change is deliberate.
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/questions/topics").status_code == 401
    register(client)
    assert client.get("/api/questions/topics").status_code == 200


# --- 0.19.2: the profile ---------------------------------------------------------------------------------------------


def test_a_user_can_change_their_name_and_avatar_colour(client):
    register(client)
    response = client.patch("/api/auth/me", json={"display_name": "  Ana   Maria ", "avatar_colour": "rose"})
    assert response.status_code == 200
    assert response.json()["display_name"] == "Ana Maria"  # trimmed and the gaps collapsed, as at registration
    assert response.json()["avatar_colour"] == "rose"
    assert client.get("/api/auth/me").json()["avatar_colour"] == "rose"  # and it stuck


def test_changing_one_field_leaves_the_other_alone(client):
    register(client)
    client.patch("/api/auth/me", json={"avatar_colour": "teal"})
    after = client.patch("/api/auth/me", json={"display_name": "Anna"}).json()
    assert (after["display_name"], after["avatar_colour"]) == ("Anna", "teal")


@pytest.mark.parametrize(
    "body", [{"display_name": "   "}, {"display_name": ""}, {"display_name": "x" * 81}, {"avatar_colour": "chartreuse"}, {"avatar_colour": ""}]
)
def test_a_bad_name_or_colour_is_refused_and_changes_nothing(client, body):
    register(client)
    assert client.patch("/api/auth/me", json=body).status_code == 422
    me = client.get("/api/auth/me").json()
    assert (me["display_name"], me["avatar_colour"]) == ("Ana", "leaf")


def test_the_profile_cannot_be_used_to_raise_a_role_or_change_the_email(client, db):
    register(client)
    bo = another_browser()
    register(bo, email="bo@example.com", name="Bo")
    assert bo.get("/api/auth/me").json()["role"] == "user"

    changed = bo.patch("/api/auth/me", json={"display_name": "Bo B", "role": "admin", "email": "x@example.com", "id": 1})
    assert changed.status_code == 200
    assert (changed.json()["role"], changed.json()["email"], changed.json()["id"]) == ("user", "bo@example.com", 2)


def test_only_a_signed_in_user_can_change_a_profile_and_only_their_own(client):
    assert client.patch("/api/auth/me", json={"display_name": "Nobody"}).status_code == 401
    register(client)
    bo = another_browser()
    register(bo, email="bo@example.com", name="Bo")
    bo.patch("/api/auth/me", json={"display_name": "Bo Changed"})
    assert client.get("/api/auth/me").json()["display_name"] == "Ana"
