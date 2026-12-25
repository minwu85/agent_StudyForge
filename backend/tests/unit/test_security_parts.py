"""The rate limiter with a clock that can be moved, the configuration check and the PDF text clean-up (0.27.0)."""

from types import SimpleNamespace

import pytest

from app.config import Settings
from app.rag import extractor
from app.security import config_check
from app.security.rate_limit import RateLimiter, Rule

RULE = Rule("test", 3, 60)


class Clock:
    now = 1000.0

    def __call__(self):
        return self.now


def test_the_limit_is_per_key_and_the_window_slides():
    clock = Clock()
    limiter = RateLimiter(clock)

    assert [limiter.hit(RULE, "a") for _ in range(3)] == [0, 0, 0]
    assert limiter.hit(RULE, "a") == 60
    assert limiter.hit(RULE, "b") == 0

    clock.now += 45
    assert limiter.hit(RULE, "a") == 15  # a refused try is not counted, so the wait only shrinks
    clock.now += 15
    assert limiter.hit(RULE, "a") == 0


def test_looking_does_not_count_and_forgetting_clears():
    limiter = RateLimiter(Clock())
    assert [limiter.wait(RULE, "a") for _ in range(10)] == [0] * 10
    for _ in range(3):
        limiter.add(RULE, "a")
    assert limiter.wait(RULE, "a") == 60
    limiter.forget(RULE, "a")
    assert limiter.wait(RULE, "a") == 0


def test_memory_stays_bounded_when_keys_never_repeat(monkeypatch):
    clock = Clock()
    limiter = RateLimiter(clock)
    monkeypatch.setattr(RateLimiter, "MAX_KEYS", 100)
    for number in range(1000):
        limiter.hit(RULE, str(number))
    assert len(limiter) <= 100


def settings_for(**values) -> Settings:
    safe = dict(
        environment="production",
        session_cookie_secure=True,
        cors_origins="https://study.example",
        allowed_hosts="study.example",
        database_url="postgresql+psycopg://studyforge:a-long-secret@db:5432/studyforge",
        code_execution_enabled=False,
    )
    return Settings(_env_file=None, **{**safe, **values})


def test_a_safe_production_configuration_is_accepted():
    config_check.enforce(settings_for())


@pytest.mark.parametrize(
    "values, word",
    [
        ({"session_cookie_secure": False}, "SESSION_COOKIE_SECURE"),
        ({"cors_origins": "http://study.example"}, "https"),
        ({"cors_origins": "*"}, "CORS_ORIGINS"),
        ({"allowed_hosts": "*"}, "ALLOWED_HOSTS"),
        ({"database_url": "postgresql+psycopg://studyforge:studyforge@localhost:5432/studyforge"}, "DATABASE_URL"),
        ({"code_execution_enabled": True}, "CODE_EXECUTION_ENABLED"),
    ],
)
def test_production_refuses_to_start_with_an_unsafe_setting(values, word):
    with pytest.raises(config_check.UnsafeConfiguration, match=word):
        config_check.enforce(settings_for(**values))


def test_development_allows_the_local_defaults_but_never_every_origin():
    config_check.enforce(Settings(_env_file=None))
    with pytest.raises(config_check.UnsafeConfiguration, match="CORS_ORIGINS"):
        config_check.enforce(Settings(_env_file=None, cors_origins="*"))


def fake_reader(monkeypatch, texts, encrypted=False, unlocks=True):
    pages = [SimpleNamespace(extract_text=lambda text=text: text) for text in texts]
    reader = SimpleNamespace(pages=pages, is_encrypted=encrypted, decrypt=lambda password: int(unlocks))
    monkeypatch.setattr(extractor, "PdfReader", lambda path: reader)


def test_characters_the_database_cannot_hold_are_removed_from_extracted_text(monkeypatch):
    fake_reader(monkeypatch, ["A binary heap\x00 keeps the smallest\ud800 element at the root of the tree."])
    (page,), _ = extractor.extract_pdf_pages("any.pdf")
    assert page.text == "A binary heap keeps the smallest element at the root of the tree."


def test_a_password_protected_pdf_says_so(monkeypatch):
    fake_reader(monkeypatch, ["secret"], encrypted=True, unlocks=False)
    with pytest.raises(extractor.PdfProblem, match="password"):
        extractor.extract_pdf_pages("any.pdf")


def test_the_dependency_check_reports_only_what_nobody_has_looked_at():
    import importlib.util
    from pathlib import Path

    path = Path(__file__).resolve().parents[2] / "scripts" / "check_dependencies.py"
    spec = importlib.util.spec_from_file_location("check_dependencies", path)
    check = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(check)

    known = next(iter(check.ACCEPTED))
    lines, new = check.report([("a", "1"), ("b", "2"), ("c", "3")], [[known], [known, "GHSA-new"], []])
    assert new == 1
    assert lines[0] == "b 2: GHSA-new"
    assert "3 packages checked; 1 advisories to look at, 2 accepted" in lines[-1]
