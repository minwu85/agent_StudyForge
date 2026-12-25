"""The requirements in docs/security.md, tried over HTTP (0.27.0). The "SR" numbers are the ones listed there."""

import logging
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.config import settings
from app.main import app
from app.models.course import Course, Week
from app.models.document import Document
from app.models.user import User, UserRole, UserSession
from app.rag import pipeline
from app.repositories import llm_usage_repository
from app.services import document_service
from tests.integration.conftest import make_user
from tests.integration.test_documents_flow import SENTENCES, fake_embeddings, make_pdf, upload  # noqa: F401

PASSWORD = "correct horse battery"


@pytest.fixture(autouse=True)
def cheap_hashing(monkeypatch):
    monkeypatch.setattr(settings, "password_scrypt_n", 2**10)


def register(client, email="ana@example.com", password=PASSWORD, name="Ana"):
    return client.post("/api/auth/register", json={"email": email, "display_name": name, "password": password})


def login(client, email="ana@example.com", password=PASSWORD):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def browser_at(address: str) -> TestClient:
    """A second browser, coming from another network address."""
    return TestClient(app, client=(address, 50000))


# --- SR-7: request size --------------------------------------------------------------------------------------------------


@pytest.mark.parametrize("path", ["/api/auth/login", "/api/auth/register"])
def test_a_huge_body_is_refused_before_anything_reads_it_even_from_a_visitor(bare_client, path):
    response = bare_client.post(path, json={"email": "a@example.com", "password": "x" * 1_100_000, "display_name": "A"})
    assert response.status_code == 413
    assert "too large" in response.json()["detail"]


def test_a_huge_body_sent_in_pieces_without_a_length_is_refused_too(bare_client):
    def pieces():
        yield b'{"email": "a@example.com", "password": "'
        for _ in range(30):
            yield b"x" * 100_000
        yield b'"}'

    response = bare_client.post("/api/auth/login", content=pieces(), headers={"content-type": "application/json"})
    assert response.status_code == 413


def test_an_oversized_upload_sent_without_a_length_is_refused_too(client, course, fake_embeddings, monkeypatch, db):
    monkeypatch.setattr(settings, "max_upload_bytes", 1_000)

    def pieces():
        yield b'--XX\r\nContent-Disposition: form-data; name="course_id"\r\n\r\n' + str(course.id).encode() + b"\r\n"
        yield b'--XX\r\nContent-Disposition: form-data; name="file"; filename="a.pdf"\r\n\r\n%PDF-1.4\n'
        for _ in range(30):
            yield b"x" * 100_000
        yield b"\r\n--XX--\r\n"

    response = client.post(
        "/api/documents/upload", content=pieces(), headers={"content-type": "multipart/form-data; boundary=XX"}
    )
    assert response.status_code == 413, response.text
    assert "larger than" in response.json()["detail"]
    assert db.scalar(select(func.count()).select_from(Document)) == 0


def test_a_length_that_is_declared_too_large_is_refused_without_waiting_for_the_body(bare_client):
    response = bare_client.post(
        "/api/auth/login", content=b"{}", headers={"content-type": "application/json", "content-length": "50000000"}
    )
    assert response.status_code == 413


def test_the_whole_upload_request_is_bounded_not_only_the_file_in_it(client, course, fake_embeddings, monkeypatch, db):
    monkeypatch.setattr(settings, "max_upload_bytes", 10_000)
    files = {
        "file": ("a.pdf", make_pdf([SENTENCES[0]]), "application/pdf"),
        "extra": ("padding.bin", b"x" * 3_000_000, "application/octet-stream"),  # a part no route asks for
    }

    def whole():  # sent in pieces, so no length is declared
        yield from [body[i : i + 100_000] for i in range(0, len(body), 100_000)]

    built = client.build_request("POST", "/api/documents/upload", data={"course_id": str(course.id)}, files=files)
    body = built.read()
    response = client.post("/api/documents/upload", content=whole(), headers={"content-type": built.headers["content-type"]})
    assert response.status_code == 413, response.text
    assert db.scalar(select(func.count()).select_from(Document)) == 0


# --- SR-8 and SR-9: where a request comes from ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "headers",
    [
        {"origin": "http://localhost:3000", "sec-fetch-site": "same-site"},  # another app on this computer
        {"origin": "https://evil.example", "sec-fetch-site": "cross-site"},
        {"origin": "https://evil.example"},  # a browser too old to send Sec-Fetch-Site
        {"origin": "null"},  # a sandboxed frame
        {"sec-fetch-site": "cross-site"},
    ],
)
def test_a_changing_request_from_another_origin_is_refused(client, db, user, headers):
    response = client.post("/api/auth/logout-all", headers=headers)
    assert response.status_code == 403
    assert "another site" in response.json()["detail"]
    assert db.scalar(select(func.count()).select_from(UserSession)) == 1  # nothing was done


def test_a_forged_upload_form_from_another_port_is_refused(client, course, fake_embeddings, db):
    response = client.post(
        "/api/documents/upload",
        data={"course_id": str(course.id)},
        files={"file": ("x.pdf", make_pdf(SENTENCES), "application/pdf")},
        headers={"origin": "http://localhost:3000", "sec-fetch-site": "same-site"},
    )
    assert response.status_code == 403
    assert db.scalar(select(func.count()).select_from(Document)) == 0


@pytest.mark.parametrize(
    "headers",
    [
        {},  # not a browser
        {"origin": "http://localhost:5173", "sec-fetch-site": "same-origin"},  # the app through the dev proxy
        {"origin": "http://localhost:5173", "sec-fetch-site": "same-site"},  # the app calling the API port directly
        {"origin": "http://testserver"},  # an old browser on the API's own origin
        {"sec-fetch-site": "none"},  # typed or bookmarked
    ],
)
def test_the_app_itself_and_tools_that_are_not_browsers_still_work(client, headers):
    assert client.post("/api/auth/logout-all", headers=headers).status_code == 200


def test_the_app_opened_from_another_computer_works_once_its_host_is_listed(bare_client, monkeypatch):
    # Over plain http away from localhost a browser sends Origin and no Sec-Fetch-Site; the app's proxy keeps the Host.
    headers = {"host": "192.168.1.20:5173", "origin": "http://192.168.1.20:5173"}
    body = {"email": "ana@example.com", "password": PASSWORD}
    assert bare_client.post("/api/auth/login", json=body, headers=headers).status_code == 400  # not listed yet

    monkeypatch.setattr(settings, "allowed_hosts", "localhost,192.168.1.20")
    assert bare_client.post("/api/auth/login", json=body, headers=headers).status_code == 401  # reaches sign-in


def test_reading_is_not_refused_by_origin(client):
    assert client.get("/api/auth/me", headers={"origin": "https://evil.example", "sec-fetch-site": "cross-site"}).status_code == 200


@pytest.mark.parametrize("host", ["evil.example", "localhost.evil.example", "127.0.0.1.evil.example:8000", ""])
def test_a_host_name_that_is_not_ours_is_not_answered(bare_client, host):
    assert bare_client.get("/api/health", headers={"host": host}).status_code == 400


@pytest.mark.parametrize("host", ["localhost:8000", "127.0.0.1:8000", "[::1]:8000", "LOCALHOST"])
def test_our_own_host_names_are(bare_client, host):
    assert bare_client.get("/api/health", headers={"host": host}).status_code == 200


# --- SR-16: headers ------------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "path, host, expected",
    [("/api/health", "testserver", 200), ("/api/auth/me", "testserver", 401), ("/api/health", "evil.example", 400)],
)
def test_every_answer_carries_the_headers_including_refusals(bare_client, path, host, expected):
    response = bare_client.get(path, headers={"host": host})
    assert response.status_code == expected
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "no-referrer"
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["content-security-policy"] == "default-src 'none'; frame-ancestors 'none'"
    assert "strict-transport-security" not in response.headers  # not over plain HTTP


def test_a_site_served_over_https_also_asks_browsers_to_stay_on_it(bare_client, monkeypatch):
    monkeypatch.setattr(settings, "session_cookie_secure", True)
    assert "max-age" in bare_client.get("/api/health").headers["strict-transport-security"]


def test_the_allowed_app_can_read_a_refusal_across_origins(bare_client):
    response = bare_client.post(
        "/api/auth/login", content=b"x" * 1_100_000, headers={"origin": "http://localhost:5173", "content-type": "application/json"}
    )
    assert response.status_code == 413
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"


# --- SR-5, SR-6 and SR-10: guessing, flooding and sessions ---------------------------------------------------------------


def test_the_sixth_wrong_password_from_one_address_is_held_back_but_the_owner_elsewhere_is_not(bare_client):
    register(bare_client)
    attacker, owner = browser_at("203.0.113.9"), browser_at("198.51.100.7")

    assert [login(attacker, password="a wrong guess!").status_code for _ in range(5)] == [401] * 5
    held = login(attacker)  # even the right password
    assert held.status_code == 429
    assert "15 minutes" in held.json()["detail"] and int(held.headers["retry-after"]) > 0

    assert login(owner).status_code == 200


def test_an_unknown_email_is_held_back_the_same_way_so_nothing_is_given_away(bare_client):
    register(bare_client)
    known, unknown = browser_at("203.0.113.1"), browser_at("203.0.113.2")
    for _ in range(5):
        login(known, password="a wrong guess!")
        login(unknown, email="nobody@example.com", password="a wrong guess!")

    a, b = login(known, password="a wrong guess!"), login(unknown, email="nobody@example.com", password="a wrong guess!")
    assert (a.status_code, a.json()) == (b.status_code, b.json()) == (429, a.json())


def test_an_account_locks_after_twenty_wrong_passwords_from_many_addresses(bare_client, db):
    register(bare_client)
    for number in range(20):
        login(browser_at(f"203.0.113.{number}"), password="a wrong guess!")

    assert login(browser_at("198.51.100.7")).status_code == 429
    assert db.scalars(select(User)).one().locked_until is not None


def test_one_address_cannot_sign_in_more_than_thirty_times_in_five_minutes(bare_client):
    spraying = [login(bare_client, email=f"person{number}@example.com", password="Password12345").status_code for number in range(31)]
    assert spraying == [401] * 30 + [429]


def test_one_address_can_register_only_ten_accounts_an_hour(bare_client, db):
    answers = [register(bare_client, email=f"p{number}@example.com") for number in range(11)]
    assert [a.status_code for a in answers] == [201] * 10 + [429]
    assert db.scalar(select(func.count()).select_from(User)) == 10
    assert register(browser_at("198.51.100.7"), email="other@example.com").status_code == 201


def test_an_account_keeps_at_most_ten_sessions_and_the_oldest_ends_first(bare_client, db):
    register(bare_client)
    later = []
    for _ in range(10):
        browser = TestClient(app)
        assert login(browser).status_code == 200
        later.append(browser)

    assert db.scalar(select(func.count()).select_from(UserSession)) == 10
    assert bare_client.get("/api/auth/me").status_code == 401  # the first one, from registering
    assert all(browser.get("/api/auth/me").status_code == 200 for browser in later)


def test_one_address_is_limited_to_six_hundred_requests_a_minute(bare_client):
    answers = {bare_client.get("/api/health").status_code for _ in range(600)}
    held = bare_client.get("/api/health")
    assert (answers, held.status_code) == ({200}, 429)
    assert int(held.headers["retry-after"]) > 0
    assert browser_at("198.51.100.7").get("/api/health").status_code == 200


def test_a_taken_over_session_cannot_keep_guessing_the_current_password(bare_client):
    register(bare_client)

    def change(current):
        body = {"current_password": current, "new_password": "another long passphrase"}
        return bare_client.post("/api/auth/change-password", json=body).status_code

    assert [change("a wrong guess!") for _ in range(5)] == [400] * 5
    assert change(PASSWORD) == 429  # even the right one, until the window passes
    assert login(browser_at("198.51.100.7")).status_code == 200  # and the password was not changed


def test_questions_cannot_be_generated_without_end(client, course, material):
    body = {"course_id": course.id, "question_count": 1}
    answers = [client.post("/api/quizzes/generate-questions", json=body).status_code for _ in range(11)]
    assert answers == [200] * 10 + [429]


# --- SR-3: closing registration ------------------------------------------------------------------------------------------


def test_the_owner_can_close_registration_but_the_first_account_can_still_be_made(bare_client, monkeypatch):
    monkeypatch.setattr(settings, "allow_registration", False)
    assert register(bare_client).status_code == 201

    refused = register(TestClient(app), email="bo@example.com")
    assert refused.status_code == 403 and "turned off" in refused.json()["detail"]
    assert register(TestClient(app)).status_code == 403  # does not say whether an email is taken


# --- SR-4: passwords -----------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "password",
    ["eleven char", "password1234", "Password1234", "123456789012", "qwertyuiop123", "aaaaaaaaaaaa", "abcabcabcabc",
     "studyforge2026", "ana@example.com", "anabel lee 2024"],
)
def test_a_guessable_new_password_is_refused(bare_client, password):
    response = register(bare_client, password=password, name="Anabel Lee")
    assert response.status_code == 422, password


def test_changing_a_password_follows_the_same_rules(bare_client):
    register(bare_client)
    response = bare_client.post("/api/auth/change-password", json={"current_password": PASSWORD, "new_password": "password1234"})
    assert response.status_code == 422


# --- SR-2: running code --------------------------------------------------------------------------------------------------


SOLUTION = "def sum_even(numbers):\n    return sum(n for n in numbers if n % 2 == 0)\n"


def test_only_an_owner_may_run_code(client, db, course, user, monkeypatch):
    monkeypatch.setattr(settings, "code_execution_enabled", True)
    question = client.get("/api/coding/questions").json()[0]["id"]

    assert client.get("/api/coding/status").json() == {"enabled": True, "allowed": False}
    refused = client.post(f"/api/coding/questions/{question}/submit", json={"code": SOLUTION})
    assert refused.status_code == 403 and "owner" in refused.json()["detail"]

    user.role = UserRole.ADMIN
    db.commit()
    assert client.get("/api/coding/status").json() == {"enabled": True, "allowed": True}
    assert client.post(f"/api/coding/questions/{question}/submit", json={"code": SOLUTION}).json()["status"] == "passed"


# --- SR-12 to SR-14: files -----------------------------------------------------------------------------------------------


def stored_files():
    import os

    return os.listdir(settings.storage_dir) if os.path.isdir(settings.storage_dir) else []


def test_a_file_over_the_limit_is_refused_and_nothing_is_kept(client, course, fake_embeddings, db, monkeypatch):
    monkeypatch.setattr(settings, "max_upload_bytes", 2_000)
    response = upload(client, course, b"%PDF-1.4\n" + b"x" * 2_000)
    assert response.status_code == 413 and "larger than" in response.json()["detail"]
    assert stored_files() == [] and db.scalar(select(func.count()).select_from(Document)) == 0


def test_the_upload_route_takes_more_than_other_routes_but_not_without_end(client, course, fake_embeddings, monkeypatch):
    big = make_pdf(SENTENCES) + b"%" + b"x" * 1_500_000  # over the 1 MiB other routes allow
    assert upload(client, course, big).status_code == 200
    monkeypatch.setattr(settings, "max_upload_bytes", 1_000)
    assert upload(client, course, b"%PDF-1.4\n" + b"x" * 2_000_000).status_code == 413


@pytest.mark.parametrize("data", [b"", b"hello", b"MZ\x90\x00 a program", b"<html><script>alert(1)</script>"])
def test_a_file_that_is_not_a_pdf_is_refused_whatever_it_is_called(client, course, fake_embeddings, data):
    response = upload(client, course, data, name="notes.pdf")
    assert response.status_code == 400 and "not a PDF" in response.json()["detail"]
    assert stored_files() == []


def test_an_upload_must_name_a_course_and_a_week_of_that_course(client, db, course, fake_embeddings):
    other = Course(name="Other")
    other.weeks = [Week(week_number=1, title="Elsewhere")]
    db.add(other)
    db.commit()

    missing = client.post("/api/documents/upload", data={"course_id": "9999"}, files={"file": ("a.pdf", make_pdf(SENTENCES))})
    assert missing.status_code == 404
    assert upload(client, course, make_pdf(SENTENCES), week_id=other.weeks[0].id).status_code == 404
    assert upload(client, course, make_pdf(SENTENCES), week_id=9999).status_code == 404
    assert stored_files() == []


def test_an_account_holds_a_limited_number_of_documents(client, course, fake_embeddings, monkeypatch):
    monkeypatch.setattr(settings, "max_documents_per_user", 2)
    codes = [upload(client, course, make_pdf(SENTENCES)).status_code for _ in range(3)]
    assert codes == [200, 200, 409]
    assert len(stored_files()) == 2


@pytest.mark.parametrize(
    "sent, kept",
    [
        ("..\\..\\windows\\evil.pdf", "evil.pdf"),
        ("../../etc/notes.pdf", "notes.pdf"),
        ("a" * 400 + ".pdf", "a" * 251 + ".pdf"),
        ("week\x01one.pdf", "weekone.pdf"),
    ],
)
def test_a_file_name_is_cleaned_and_cut_to_what_the_database_holds(sent, kept):
    assert document_service.clean_filename(sent) == kept


def test_a_failure_does_not_show_the_server_what_went_wrong_goes_to_the_log(client, course, fake_embeddings, monkeypatch, caplog):
    def explode(texts):
        raise RuntimeError("C:/secret/models/all-MiniLM missing")

    monkeypatch.setattr(pipeline, "embed_texts", explode)
    with caplog.at_level(logging.ERROR):
        document = upload(client, course, make_pdf(SENTENCES)).json()

    assert document["status"] == "failed"
    assert "secret" not in document["error_message"] and "could not be processed" in document["error_message"]
    assert "secret" in caplog.text


def test_a_document_with_too_many_pages_says_so(client, course, fake_embeddings, monkeypatch):
    monkeypatch.setattr(settings, "max_pdf_pages", 0)
    document = upload(client, course, make_pdf(SENTENCES)).json()
    assert document["status"] == "failed" and "pages" in document["error_message"]


def test_a_document_with_too_much_text_says_so(client, course, fake_embeddings, monkeypatch):
    monkeypatch.setattr(settings, "max_pdf_characters", 50)
    document = upload(client, course, make_pdf(SENTENCES)).json()
    assert document["status"] == "failed" and "text" in document["error_message"]


def test_the_same_server_still_answers_while_a_document_is_processed():
    """The upload runs on a worker thread: a plain function route, not an async one holding the main loop."""
    import inspect

    from app.api.routes.documents import upload_document

    assert not inspect.iscoroutinefunction(upload_document)


# --- SR-11: bounds -------------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "path, body",
    [
        ("/api/documents/search", {"query": "x" * 2001}),
        ("/api/documents/search", {"query": "x", "top_k": -1}),
        ("/api/documents/search", {"query": "x", "top_k": 10_000}),
        ("/api/quizzes", {"question_count": 0}),
        ("/api/quizzes", {"question_count": 100_000}),
        ("/api/quizzes", {"time_limit_minutes": -5}),
        ("/api/quizzes", {"topic": "x" * 121}),
        ("/api/quizzes", {"week_ids": list(range(101))}),
        ("/api/tutor/sessions", {"course_id": 1, "topic": "x" * 121}),
        ("/api/mistakes/practice", {"topic": "x" * 121}),
        ("/api/auth/change-password", {"current_password": "x" * 2000, "new_password": "y"}),
    ],
)
def test_a_field_outside_its_bounds_is_refused(client, path, body):
    assert client.post(path, json=body).status_code == 422


# --- SR-15: money --------------------------------------------------------------------------------------------------------


def test_the_whole_server_has_a_daily_limit_for_ai_requests_too(db, user):
    day = date(2026, 12, 26)
    other = make_user(db, email="bo@example.com", name="Bo")

    assert llm_usage_repository.reserve(db, user.id, day, limit=5, total=3) is True
    assert llm_usage_repository.reserve(db, user.id, day, limit=5, total=3) is True
    assert llm_usage_repository.reserve(db, other.id, day, limit=5, total=3) is True
    assert llm_usage_repository.reserve(db, other.id, day, limit=5, total=3) is False  # Bo had one of five
    assert llm_usage_repository.used(db, other.id, day) == 1
    assert llm_usage_repository.reserve(db, other.id, date(2026, 12, 27), limit=5, total=3) is True


# --- SR-19: the log ------------------------------------------------------------------------------------------------------


def test_refusals_are_logged_without_passwords_or_addresses_of_people(bare_client, caplog):
    register(bare_client)
    with caplog.at_level(logging.INFO, logger="studyforge.security"):
        for _ in range(6):
            login(bare_client, password="a wrong guess!")
        bare_client.post("/api/auth/logout-all", headers={"origin": "https://evil.example"})

    log = caplog.text
    assert "event=sign_in_failed" in log and "event=rate_limited" in log and "event=request_refused" in log
    assert "ana@example.com" not in log and "a wrong guess!" not in log


def test_text_a_stranger_sends_cannot_forge_a_log_line(bare_client, caplog):
    with caplog.at_level(logging.INFO, logger="studyforge.security"):
        bare_client.get("/api/health", headers={"host": "evil.example event=sign_in user=1"})
    (line,) = [record.getMessage() for record in caplog.records if record.name == "studyforge.security"]
    assert line.count("event=") == 1
