"""Database-backed tests on in-memory SQLite.

This runs the real models, repositories, services and API routes against a real SQL database, which is
exactly what the unit tests cannot do. It is NOT Postgres: SQLite is looser about types, and pgvector's
similarity search (`<=>`) doesn't exist here, so anything that calls `vector_store.search_chunks` has that one
function faked. Everything else on the path is real. Foreign keys are switched on because SQLite ignores them
by default and Postgres does not.
"""

import pytest
from fastapi.testclient import TestClient
from pgvector.sqlalchemy import Vector
from sqlalchemy import create_engine, event
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401  (registers every table, the same way seed.py gets them)
from app.api.dependencies import get_db
from app.config import settings
from app.database.connection import Base
from app.database.seed import populate
from app.main import app
from app.models.document import EMBEDDING_DIMENSIONS, Document, DocumentChunk, DocumentStatus
from app.models.user import User, UserRole
from app.services import auth_service

DOCUMENT_TEXTS = [
    "A binary heap stores elements in an array so the smallest element is always at the root. "
    "Insertion into a balanced search tree takes logarithmic time because each comparison halves the remaining nodes.",
    "Hash tables compute an index from the key which gives constant average lookup cost. "
    "Collisions are resolved by chaining entries together or by probing for another free bucket.",
    "A stack removes the most recently added element first while a queue removes the oldest element first. "
    "Both structures support insertion and removal in constant time when implemented with linked nodes.",
]


@compiles(Vector, "sqlite")
def _vector_as_blob(type_, compiler, **kw):
    return "BLOB"


@pytest.fixture
def engine():
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _enforce_foreign_keys(connection, record):
        connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def session_factory(engine):
    return sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture
def db(session_factory):
    session = session_factory()
    yield session
    session.close()


@pytest.fixture
def course(db):
    return populate(db)


def make_user(db, email="tester@example.com", name="Tester", role=UserRole.USER) -> User:
    """An account inserted directly (no password hashing), for tests that only need somebody to be signed in."""
    user = User(email=email, display_name=name, password_hash="not-a-real-hash", role=role, avatar_colour="leaf")
    db.add(user)
    db.commit()
    return user


def sign_in(db, http_client: TestClient, user: User) -> TestClient:
    """Give `http_client` a real session cookie for `user`, exactly as login would."""
    http_client.cookies.set(settings.session_cookie_name, auth_service.create_session(db, user))
    return http_client


@pytest.fixture
def bare_client(session_factory):
    """A browser nobody is signed in on. The auth and ownership tests start from this."""

    def override():
        session = session_factory()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def user(db):
    """The default signed-in person: they own what the fixtures below create."""
    return make_user(db)


@pytest.fixture
def client(bare_client, db, user):
    """A browser signed in as `user`. Most tests use this, so every private route is exercised as a real user would."""
    return sign_in(db, bare_client, user)


@pytest.fixture
def material(db, course, user):
    """A ready document in week 1 with three chunks (the vector column is filled with zeros)."""
    document = Document(
        user_id=user.id, course_id=course.id, week_id=course.weeks[0].id, filename="notes.pdf", file_type="pdf",
        storage_path="notes.pdf", status=DocumentStatus.READY, page_count=3, chunk_count=3,
    )
    db.add(document)
    db.flush()
    for index, text in enumerate(DOCUMENT_TEXTS):
        db.add(DocumentChunk(user_id=user.id, document_id=document.id, chunk_index=index, page_number=index + 1,
                             content=text, embedding=[0.0] * EMBEDDING_DIMENSIONS))
    db.commit()
    return document
