from types import SimpleNamespace

import httpx
import pytest
from pydantic import SecretStr

from app.config import settings
from app.security.rate_limit import limiter
from app.services import ai_service

TEXTS = [
    "A binary heap stores elements in an array so the smallest element is always at the root. "
    "Insertion into a balanced search tree takes logarithmic time because each comparison halves the remaining nodes.",
    "Hash tables compute an index from the key which gives constant average lookup cost. "
    "Collisions are resolved by chaining entries together or by probing for another free bucket.",
    "A stack removes the most recently added element first while a queue removes the oldest element first. "
    "Both structures support insertion and removal in constant time when implemented with linked nodes.",
]


@pytest.fixture
def chunks():
    """Stand-ins for DocumentChunk rows; only the attributes the agents read."""
    return [
        SimpleNamespace(
            id=index + 1,
            document_id=10,
            page_number=index + 1,
            content=text,
            document=SimpleNamespace(filename="notes.pdf", week_id=3),
        )
        for index, text in enumerate(TEXTS)
    ]


@pytest.fixture(autouse=True)
def fresh_defences(monkeypatch):
    """Rate limits count in memory, so each test starts from none; the test client calls itself `testserver` (0.27.0).

    The other defences stay on, so every test goes through them. A developer's `.env` must not change that.
    """
    limiter.clear()
    monkeypatch.setattr(settings, "allowed_hosts", "testserver,localhost,127.0.0.1,[::1]")
    monkeypatch.setattr(settings, "allow_registration", True)


@pytest.fixture(autouse=True)
def no_real_language_model(monkeypatch):
    """No test may reach a real model, whatever the developer's `.env` or shell holds (0.22.0).

    The model starts switched off with no key, and the transport refuses any call. A test that wants a model sets both.
    """

    def refuse(request):
        raise AssertionError(f"a test tried to call a real service: {request.url}")

    monkeypatch.setattr(settings, "llm_enabled", False)
    monkeypatch.setattr(settings, "anthropic_api_key", SecretStr(""))
    monkeypatch.setattr(ai_service, "transport", httpx.MockTransport(refuse))
