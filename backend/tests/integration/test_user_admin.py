"""Managing accounts (0.20.5): who may do it, what the list shows, switching accounts off and on, roles, the last owner."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import settings
from app.main import app
from app.models.user import User, UserRole, UserSession
from app.services import auth_service, user_admin_service
from app.schemas.admin import AdminUserUpdate
from tests.integration.conftest import make_user, sign_in
from tests.integration.test_migrations import migrate
from tests.integration.test_ownership import insert, old_engine  # noqa: F401  (old_engine is a fixture)

PASSWORD = "correct horse battery"


@pytest.fixture(autouse=True)
def cheap_hashing(monkeypatch):
    monkeypatch.setattr(settings, "password_scrypt_n", 2**10)


@pytest.fixture
def owner(db):
    return make_user(db, "owner@example.com", "Olga", UserRole.ADMIN)


@pytest.fixture
def owner_client(bare_client, db, owner):
    return sign_in(db, bare_client, owner)


def browser_for(db, user):
    """A second browser (its own cookie jar) signed in as `user`."""
    return sign_in(db, TestClient(app), user)


def real_account(db, email="ana@example.com", name="Ana"):
    """An account with a real password hash, so it can actually sign in."""
    TestClient(app).post("/api/auth/register", json={"email": email, "display_name": name, "password": PASSWORD})
    db.expire_all()
    return db.query(User).filter_by(email=email).one()


def login(email="ana@example.com", password=PASSWORD):
    return TestClient(app).post("/api/auth/login", json={"email": email, "password": password})


def patch(client, user_id, **body):
    return client.patch(f"/api/admin/users/{user_id}", json=body)


# --- who may use it --------------------------------------------------------------------------------------------------

ADMIN_CALLS = [("get", "/api/admin/users", None), ("patch", "/api/admin/users/1", {"role": "user"})]


@pytest.mark.parametrize("method,path,body", ADMIN_CALLS)
def test_a_visitor_gets_401(bare_client, method, path, body):
    assert getattr(bare_client, method)(path, **({"json": body} if body else {})).status_code == 401


@pytest.mark.parametrize("method,path,body", ADMIN_CALLS)
def test_a_signed_in_person_who_is_not_an_owner_gets_403(client, method, path, body):
    response = getattr(client, method)(path, **({"json": body} if body else {}))
    assert response.status_code == 403
    assert response.json() == {"detail": "Only an owner can do this."}


def test_an_owner_can_list_accounts(owner_client):
    assert owner_client.get("/api/admin/users").status_code == 200


def test_a_forbidden_change_changes_nothing(client, db, user):
    other = make_user(db, "other@example.com")
    assert patch(client, other.id, role="admin").status_code == 403
    db.expire_all()
    assert db.get(User, other.id).role == UserRole.USER


# --- the list --------------------------------------------------------------------------------------------------------


def test_the_list_shows_account_facts_and_nothing_secret(owner_client, db, owner):
    ana = make_user(db, "ana@example.com", "Ana")
    body = owner_client.get("/api/admin/users").json()

    assert body["total"] == 2
    assert [u["id"] for u in body["items"]] == [owner.id, ana.id]
    assert set(body["items"][0]) == {"id", "email", "display_name", "role", "is_active", "created_at", "last_login_at"}
    assert body["items"][1] == {
        "id": ana.id, "email": "ana@example.com", "display_name": "Ana", "role": "user", "is_active": True,
        "created_at": body["items"][1]["created_at"], "last_login_at": None,
    }
    assert "password" not in str(body).lower() and "scrypt" not in str(body)


def test_the_list_is_paged_and_the_total_counts_everyone(owner_client, db):
    for n in range(4):
        make_user(db, f"u{n}@example.com")
    page = owner_client.get("/api/admin/users", params={"limit": 2, "offset": 1}).json()
    assert page["total"] == 5 and len(page["items"]) == 2
    everyone = owner_client.get("/api/admin/users").json()["items"]
    assert [u["id"] for u in page["items"]] == [u["id"] for u in everyone[1:3]]


def test_the_list_query_is_ordered_because_paging_without_an_order_is_not_stable_on_postgresql(db):
    """SQLite happens to return rows in insert order, so a missing ORDER BY would pass every other test here."""
    from sqlalchemy import event
    from app.repositories import user_repository

    seen = []
    engine = db.get_bind()
    listener = lambda conn, cursor, statement, *rest: seen.append(statement)  # noqa: E731
    event.listen(engine, "before_cursor_execute", listener)
    try:
        user_repository.list_users(db, 10, 0)
    finally:
        event.remove(engine, "before_cursor_execute", listener)
    assert any("ORDER BY users.id" in s for s in seen), seen


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 201}, {"offset": -1}])
def test_paging_limits_are_enforced(owner_client, params):
    assert owner_client.get("/api/admin/users", params=params).status_code == 422


def test_registering_counts_as_the_first_sign_in(owner_client, db):
    ana = real_account(db)
    item = next(u for u in owner_client.get("/api/admin/users").json()["items"] if u["id"] == ana.id)
    assert item["last_login_at"] is not None


def test_last_sign_in_moves_forward_when_somebody_signs_in_again(owner_client, db):
    ana = real_account(db)
    ana.last_login_at = None  # as an account made before this rule would be
    db.commit()
    assert login().status_code == 200
    item = next(u for u in owner_client.get("/api/admin/users").json()["items"] if u["id"] == ana.id)
    assert item["last_login_at"] is not None


# --- roles -----------------------------------------------------------------------------------------------------------


def test_an_owner_can_make_someone_else_an_owner_and_it_sticks(owner_client, db):
    ana = make_user(db, "ana@example.com")
    response = patch(owner_client, ana.id, role="admin")
    assert response.status_code == 200 and response.json()["role"] == "admin"
    assert next(u for u in owner_client.get("/api/admin/users").json()["items"] if u["id"] == ana.id)["role"] == "admin"


def test_the_new_owner_can_use_the_owner_routes_at_once(owner_client, db):
    ana = make_user(db, "ana@example.com")
    ana_browser = browser_for(db, ana)
    assert ana_browser.get("/api/admin/users").status_code == 403
    patch(owner_client, ana.id, role="admin")
    assert ana_browser.get("/api/admin/users").status_code == 200  # the role is read on every request, no new sign-in


def test_an_owner_can_be_made_an_ordinary_user_again_while_another_owner_remains(owner_client, db, owner):
    second = make_user(db, "second@example.com", "Sam", UserRole.ADMIN)
    assert patch(owner_client, second.id, role="user").json()["role"] == "user"
    assert browser_for(db, second).get("/api/admin/users").status_code == 403


def test_an_owner_can_hand_over_by_demoting_themselves_when_another_owner_exists(owner_client, db, owner):
    make_user(db, "second@example.com", "Sam", UserRole.ADMIN)
    assert patch(owner_client, owner.id, role="user").status_code == 200
    assert owner_client.get("/api/admin/users").status_code == 403


# --- switching accounts off and on -----------------------------------------------------------------------------------


def test_switching_an_account_off_signs_it_out_everywhere_at_once(owner_client, db):
    ana = real_account(db)
    first, second = login(), login()
    assert first.status_code == second.status_code == 200
    ana_browser = browser_for(db, ana)
    assert ana_browser.get("/api/auth/me").status_code == 200

    assert patch(owner_client, ana.id, is_active=False).json()["is_active"] is False

    assert ana_browser.get("/api/auth/me").status_code == 401
    db.expire_all()
    assert db.query(UserSession).filter_by(user_id=ana.id).count() == 0


def test_a_switched_off_account_cannot_sign_in_but_a_stranger_cannot_tell(owner_client, db):
    ana = real_account(db)
    patch(owner_client, ana.id, is_active=False)

    right = login()
    wrong = login(password="not the password")
    unknown = login(email="nobody@example.com")

    assert right.status_code == 403 and right.json() == {"detail": auth_service.ACCOUNT_OFF}
    assert wrong.status_code == 401 and unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "Incorrect email or password."}  # nothing says the account exists


def test_a_refused_sign_in_leaves_no_session_and_no_sign_in_time(owner_client, db):
    ana = real_account(db)
    first_seen = ana.last_login_at
    patch(owner_client, ana.id, is_active=False)
    login()
    db.expire_all()
    assert db.query(UserSession).filter_by(user_id=ana.id).count() == 0
    assert db.get(User, ana.id).last_login_at == first_seen  # the refused attempt did not count as a sign-in


def test_switching_it_back_on_lets_the_person_sign_in_again(owner_client, db):
    ana = real_account(db)
    patch(owner_client, ana.id, is_active=False)
    assert patch(owner_client, ana.id, is_active=True).json()["is_active"] is True
    assert login().status_code == 200


def test_a_session_that_survived_is_refused_too(owner_client, db):
    """Switched off behind the API's back (so no session was ended): the session lookup must still say no."""
    ana = make_user(db, "ana@example.com")
    ana_browser = browser_for(db, ana)
    ana.is_active = False
    db.commit()
    assert db.query(UserSession).filter_by(user_id=ana.id).count() == 1
    assert ana_browser.get("/api/auth/me").status_code == 401


def test_new_accounts_start_switched_on(bare_client, db):  # bare_client points the app at the test database
    ana = real_account(db)
    assert ana.is_active is True


def test_switching_off_does_not_touch_other_peoples_sessions(owner_client, db):
    ana, ben = make_user(db, "ana@example.com"), make_user(db, "ben@example.com")
    ben_browser = browser_for(db, ben)
    patch(owner_client, ana.id, is_active=False)
    assert ben_browser.get("/api/auth/me").status_code == 200


def test_an_owner_can_switch_themselves_off_when_another_owner_remains(owner_client, db, owner):
    make_user(db, "second@example.com", "Sam", UserRole.ADMIN)
    assert patch(owner_client, owner.id, is_active=False).status_code == 200
    assert owner_client.get("/api/admin/users").status_code == 401  # and they are signed out


# --- never without an owner ------------------------------------------------------------------------------------------


def test_the_only_owner_cannot_be_demoted_or_switched_off(owner_client, owner, db):
    for change in ({"role": "user"}, {"is_active": False}, {"role": "user", "is_active": False}):
        response = patch(owner_client, owner.id, **change)
        assert response.status_code == 409 and response.json() == {"detail": user_admin_service.LAST_OWNER}
    db.expire_all()
    assert db.get(User, owner.id).role == UserRole.ADMIN and db.get(User, owner.id).is_active
    assert owner_client.get("/api/admin/users").status_code == 200  # still signed in


def test_an_owner_who_is_switched_off_does_not_count_as_one(owner_client, db, owner):
    away = make_user(db, "away@example.com", "Away", UserRole.ADMIN)
    away.is_active = False
    db.commit()
    assert patch(owner_client, owner.id, role="user").status_code == 409


def test_the_rule_holds_whoever_asks_even_for_a_caller_who_is_not_an_owner(db, owner):
    """The service guards the invariant itself; the route's owner check is not the only thing standing in the way."""
    outsider = make_user(db, "outsider@example.com")
    assert outsider.role == UserRole.USER
    with pytest.raises(Exception) as caught:
        user_admin_service.update_user(db, owner.id, AdminUserUpdate(is_active=False))
    assert getattr(caught.value, "status_code", None) == 409


def test_two_owners_can_each_be_switched_off_one_after_the_other_only_until_one_is_left(owner_client, db, owner):
    second = make_user(db, "second@example.com", "Sam", UserRole.ADMIN)
    assert patch(owner_client, second.id, is_active=False).status_code == 200
    assert patch(owner_client, owner.id, is_active=False).status_code == 409


# --- the request itself ----------------------------------------------------------------------------------------------


def test_an_unknown_account_is_404(owner_client):
    assert patch(owner_client, 999999, role="user").status_code == 404


@pytest.mark.parametrize("body", [{"role": "superuser"}, {"role": 7}, {"is_active": "perhaps"}])
def test_nonsense_values_are_422(owner_client, db, body):
    ana = make_user(db, "ana@example.com")
    assert patch(owner_client, ana.id, **body).status_code == 422


def test_asking_for_what_is_already_true_is_fine_and_changes_nothing(owner_client, db):
    ana = make_user(db, "ana@example.com")
    assert patch(owner_client, ana.id, role="user", is_active=True).status_code == 200
    assert owner_client.patch(f"/api/admin/users/{ana.id}", json={}).status_code == 200
    assert owner_client.patch(f"/api/admin/users/{ana.id}", json={"role": None, "is_active": None}).status_code == 200
    db.expire_all()
    assert (db.get(User, ana.id).role, db.get(User, ana.id).is_active) == (UserRole.USER, True)


def test_one_field_changes_only_that_field(owner_client, db):
    ana = make_user(db, "ana@example.com", role=UserRole.ADMIN)
    patch(owner_client, ana.id, is_active=False)
    db.expire_all()
    assert db.get(User, ana.id).role == UserRole.ADMIN  # still an owner, only switched off
    patch(owner_client, ana.id, role="user")
    db.expire_all()
    assert db.get(User, ana.id).is_active is False  # still off, only demoted


def test_email_and_name_cannot_be_changed_here(owner_client, db):
    ana = make_user(db, "ana@example.com", "Ana")
    owner_client.patch(f"/api/admin/users/{ana.id}", json={"email": "x@y.z", "display_name": "Hacked", "role": "user"})
    db.expire_all()
    assert (db.get(User, ana.id).email, db.get(User, ana.id).display_name) == ("ana@example.com", "Ana")


# --- the evaluation run history is for owners ------------------------------------------------------------------------


def test_an_owner_can_read_the_evaluation_run_history_and_a_visitor_cannot(owner_client):
    assert owner_client.get("/api/evaluation/runs").status_code == 200
    assert TestClient(app).get("/api/evaluation/runs").status_code == 401  # a second browser nobody is signed in on


def test_an_ordinary_user_cannot_read_the_evaluation_run_history(client):
    assert client.get("/api/evaluation/runs").status_code == 403


# --- 0003 -> 0004 ----------------------------------------------------------------------------------------------------


def test_existing_accounts_stay_able_to_sign_in_after_the_migration(old_engine):  # noqa: F811
    migrate(old_engine, "upgrade", "0003")
    account = insert(old_engine, "users", email="old@example.com", display_name="Old", password_hash="x")
    migrate(old_engine, "upgrade", "0004")
    with old_engine.connect() as connection:
        assert connection.execute(text("SELECT is_active FROM users WHERE id = :i"), {"i": account}).scalar() in (1, True)

    migrate(old_engine, "downgrade", "0003")
    with old_engine.connect() as connection:
        columns = [row[1] for row in connection.execute(text("PRAGMA table_info(users)"))]
        assert "is_active" not in columns
        assert connection.execute(text("SELECT email FROM users")).scalar() == "old@example.com"
