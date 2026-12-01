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
from app.database.connection import Base
from app.database.seed import populate
from app.main import app
from app.models.document import EMBEDDING_DIMENSIONS, Document, DocumentChunk, DocumentStatus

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


@pytest.fixture
def client(session_factory):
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
def material(db, course):
    """A ready document in week 1 with three chunks (the vector column is filled with zeros)."""
    document = Document(
        course_id=course.id, week_id=course.weeks[0].id, filename="notes.pdf", file_type="pdf",
        storage_path="notes.pdf", status=DocumentStatus.READY, page_count=3, chunk_count=3,
    )
    db.add(document)
    db.flush()
    for index, text in enumerate(DOCUMENT_TEXTS):
        db.add(DocumentChunk(document_id=document.id, chunk_index=index, page_number=index + 1,
                             content=text, embedding=[0.0] * EMBEDDING_DIMENSIONS))
    db.commit()
    return document
