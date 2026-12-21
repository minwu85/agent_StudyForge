"""Ownership columns (0.20.1): the schema, the data migration, the unique rule, and adoption by the first account."""

from datetime import datetime, timezone

import pytest
from alembic import command
from sqlalchemy import MetaData, Table, create_engine, event, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import settings
from app.database.connection import Base
from app.models import Document, DocumentChunk, DocumentStatus, LearningProfile, Mistake, Question, Quiz, User
from app.models.user import UserRole
from app.repositories.ownership_repository import PRIVATE_TABLES
from tests.integration.test_migrations import make_config, migrate

# Every table whose rows are one person's, plus questions (NULL there = the shared library).
OWNED_TABLES = {*PRIVATE_TABLES, "document_chunks", "questions"}


@pytest.fixture
def client(bare_client):
    """These tests start from a browser nobody is signed in on (the shared `client` is signed in)."""
    return bare_client


@pytest.fixture(autouse=True)
def cheap_hashing(monkeypatch):
    monkeypatch.setattr(settings, "password_scrypt_n", 2**10)


# --- the schema ------------------------------------------------------------------------------------------------------


def test_exactly_the_expected_tables_have_an_owner_column():
    with_owner = {name for name, table in Base.metadata.tables.items() if "user_id" in table.c and name not in ("user_sessions",)}
    assert with_owner == OWNED_TABLES, "a table gained or lost user_id: update PRIVATE_TABLES and the claim query"


@pytest.mark.parametrize("name", sorted(OWNED_TABLES))
def test_the_owner_column_is_a_nullable_indexed_foreign_key_that_cascades(name):
    table = Base.metadata.tables[name]
    column = table.c.user_id
    assert column.nullable and column.index
    (key,) = column.foreign_keys
    assert key.column.table.name == "users" and key.ondelete == "CASCADE"


def test_deleting_a_user_deletes_what_they_own_but_not_the_shared_library(db, course):
    ana = User(email="a@x.io", display_name="A", password_hash="x", role=UserRole.USER, avatar_colour="leaf")
    db.add(ana)
    db.flush()
    library_questions = db.query(Question).count()
    quiz = Quiz(question_count=1, user_id=ana.id)
    db.add(quiz)
    db.flush()
    db.add(Mistake(question_id=1, quiz_id=quiz.id, topic="t", user_id=ana.id))
    db.flush()
    db.add(LearningProfile(topic="Python Basics", user_id=ana.id))
    db.commit()

    db.delete(ana)
    db.commit()
    assert db.query(Quiz).count() == 0 and db.query(LearningProfile).count() == 0
    assert db.query(Question).count() == library_questions


def test_two_users_can_each_have_a_profile_for_the_same_topic_but_one_user_cannot_have_two(db):
    a = User(email="a@x.io", display_name="A", password_hash="x", role=UserRole.USER, avatar_colour="leaf")
    b = User(email="b@x.io", display_name="B", password_hash="x", role=UserRole.USER, avatar_colour="leaf")
    db.add_all([a, b])
    db.flush()
    db.add_all([LearningProfile(topic="Sorting", user_id=a.id), LearningProfile(topic="Sorting", user_id=b.id)])
    db.commit()  # fine: different owners

    db.add(LearningProfile(topic="Sorting", user_id=a.id))
    with pytest.raises(IntegrityError):
        db.commit()


# --- the data migration (0001 -> 0002) -------------------------------------------------------------------------------


@pytest.fixture
def old_engine():
    """A database exactly as 0001 left it, before any ownership column."""
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _fk(connection, record):
        connection.execute("PRAGMA foreign_keys=ON")

    migrate(engine, "upgrade", "0001")
    yield engine
    engine.dispose()


def insert(engine, table_name, **values):
    """Insert one row into a table as it exists NOW in `engine`, filling every other required column with a dummy."""
    table = Table(table_name, MetaData(), autoload_with=engine)
    row = dict(values)
    for column in table.columns:
        if column.name in row or column.primary_key or column.nullable:
            continue
        kind = str(column.type).upper()
        row[column.name] = (
            datetime.now(timezone.utc).replace(tzinfo=None) if "DATE" in kind
            else 0 if "INT" in kind
            else False if "BOOL" in kind
            else [] if "JSON" in kind
            else b"x" if "BLOB" in kind
            else "x"
        )
    with engine.begin() as connection:
        return connection.execute(table.insert().values(**row)).inserted_primary_key[0]


def seed_legacy_rows(engine):
    """Everything an owner-less database holds: library questions, and one of each kind of private row."""
    course = insert(engine, "courses", name="C")
    week = insert(engine, "weeks", course_id=course, week_number=1, title="W")
    lib_question = insert(engine, "questions", course_id=course, week_id=week, difficulty="EASY", correct_answer="A")
    document = insert(engine, "documents", course_id=course, week_id=week, status="READY")
    chunk = insert(engine, "document_chunks", document_id=document)
    made_question = insert(engine, "questions", course_id=course, week_id=week, difficulty="EASY", correct_answer="A", source_document_id=document)
    quiz = insert(engine, "quizzes", status="IN_PROGRESS")
    ids = {
        "questions_library": lib_question, "questions_from_document": made_question, "document_chunks": chunk,
        "documents": document, "quizzes": quiz,
        "mistakes": insert(engine, "mistakes", question_id=lib_question, quiz_id=quiz),
        "learning_profiles": insert(engine, "learning_profiles", recommended_difficulty="MEDIUM"),
        "tutor_sessions": insert(engine, "tutor_sessions", course_id=course, difficulty="EASY", status="ACTIVE"),
        "agent_runs": insert(engine, "agent_runs", course_id=course),
        "code_submissions": insert(
            engine, "code_submissions",
            coding_question_id=insert(engine, "coding_questions", course_id=course, difficulty="EASY"),
        ),
    }
    return ids


def owner_of(engine, table, row_id):
    with engine.connect() as connection:
        return connection.execute(text(f"SELECT user_id FROM {table} WHERE id = :i"), {"i": row_id}).scalar_one()


def test_existing_rows_go_to_the_first_account_and_the_library_stays_shared(old_engine):
    insert(old_engine, "users", email="first@x.io", role="ADMIN")
    insert(old_engine, "users", email="second@x.io", role="USER")
    ids = seed_legacy_rows(old_engine)

    migrate(old_engine, "upgrade", "0002")

    for table in ("quizzes", "mistakes", "learning_profiles", "tutor_sessions", "code_submissions", "agent_runs", "documents", "document_chunks"):
        assert owner_of(old_engine, table, ids[table]) == 1, table
    assert owner_of(old_engine, "questions", ids["questions_from_document"]) == 1  # follows its document
    assert owner_of(old_engine, "questions", ids["questions_library"]) is None  # shared library


def test_with_no_account_yet_rows_stay_unowned_and_the_migration_still_succeeds(old_engine):
    ids = seed_legacy_rows(old_engine)
    migrate(old_engine, "upgrade", "0002")
    for table in ("quizzes", "mistakes", "learning_profiles", "documents", "document_chunks"):
        assert owner_of(old_engine, table, ids[table]) is None, table


def test_the_unique_topic_rule_is_per_user_after_the_upgrade_and_global_again_after_the_downgrade(old_engine):
    insert(old_engine, "users", email="a@x.io", role="ADMIN")
    insert(old_engine, "users", email="b@x.io", role="USER")
    migrate(old_engine, "upgrade", "0002")
    insert(old_engine, "learning_profiles", topic="Sorting", user_id=1, recommended_difficulty="EASY")
    insert(old_engine, "learning_profiles", topic="Sorting", user_id=2, recommended_difficulty="EASY")  # allowed now

    with pytest.raises(RuntimeError, match="more than one user"):
        migrate(old_engine, "downgrade", "0001")  # would lose the second one's meaning; refuse, do not corrupt

    with old_engine.begin() as connection:
        connection.execute(text("DELETE FROM learning_profiles WHERE user_id = 2"))
    migrate(old_engine, "downgrade", "0001")
    assert "user_id" not in {c["name"] for c in inspect(old_engine).get_columns("quizzes")}
    with pytest.raises(IntegrityError):
        insert(old_engine, "learning_profiles", topic="Sorting", recommended_difficulty="EASY")  # unique topic is back


def test_a_full_round_trip_keeps_the_data(old_engine):
    insert(old_engine, "users", email="a@x.io", role="ADMIN")
    ids = seed_legacy_rows(old_engine)
    migrate(old_engine, "upgrade", "head")
    migrate(old_engine, "downgrade", "0001")
    migrate(old_engine, "upgrade", "head")
    assert owner_of(old_engine, "quizzes", ids["quizzes"]) == 1  # the second upgrade re-claims what the downgrade dropped


# --- the first account adopts the old data ---------------------------------------------------------------------------


def make_legacy_rows(db, course):
    quiz = Quiz(question_count=1)
    library_question = db.query(Question).first()
    document = Document(
        course_id=course.id, filename="old.pdf", file_type="pdf", storage_path="x", status=DocumentStatus.READY,
        pages_needing_ocr=0, chunk_count=1,
    )
    db.add_all([quiz, document])
    db.flush()
    chunk = DocumentChunk(document_id=document.id, chunk_index=0, content="c", embedding=[0.0] * 384)
    made = Question(
        course_id=course.id, week_id=library_question.week_id, topic="t", question_text="q", option_a="a", option_b="b",
        option_c="c", option_d="d", correct_answer="A", explanation="e", difficulty=library_question.difficulty,
        source_document_id=document.id,
    )
    db.add_all([chunk, made, Mistake(question_id=library_question.id, quiz_id=quiz.id, topic="t"), LearningProfile(topic="Old topic")])
    db.commit()
    return {"quiz": quiz.id, "document": document.id, "chunk": chunk.id, "made": made.id, "library": library_question.id}


def register(client, email, name="X"):
    return client.post("/api/auth/register", json={"email": email, "display_name": name, "password": "correct horse battery"})


def test_the_first_account_adopts_everything_that_existed_before_accounts(client, db, course):
    ids = make_legacy_rows(db, course)
    first = register(client, "owner@x.io").json()["id"]
    db.expire_all()

    assert db.get(Quiz, ids["quiz"]).user_id == first
    assert db.query(Mistake).one().user_id == first
    assert db.query(LearningProfile).one().user_id == first
    assert db.get(Document, ids["document"]).user_id == first
    assert db.get(DocumentChunk, ids["chunk"]).user_id == first
    assert db.get(Question, ids["made"]).user_id == first  # made from their document
    assert db.get(Question, ids["library"]).user_id is None  # the shared library is not adopted


def test_a_later_account_adopts_nothing_even_if_an_ownerless_row_appears(client, db, course):
    register(client, "owner@x.io")
    stray = Quiz(question_count=1)
    db.add(stray)
    db.commit()
    register(client, "second@x.io")
    db.expire_all()
    assert db.get(Quiz, stray.id).user_id is None


def test_adoption_is_all_or_nothing_with_the_registration(client, db, course, monkeypatch):
    from app.repositories import ownership_repository

    ids = make_legacy_rows(db, course)
    monkeypatch.setattr(ownership_repository, "claim_unowned", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom")))
    with pytest.raises(RuntimeError):
        register(client, "owner@x.io")
    db.rollback()
    db.expire_all()
    assert db.get(Quiz, ids["quiz"]).user_id is None
    assert db.query(User).count() == 0


# --- 0002 -> 0003: titles and archiving keep existing quizzes -----------------------------------------------------------


def test_existing_quizzes_survive_the_title_and_archive_migration_unarchived_and_untitled(old_engine):
    quiz = insert(old_engine, "quizzes", status="COMPLETED", question_count=3)
    migrate(old_engine, "upgrade", "0003")
    with old_engine.connect() as connection:
        row = connection.execute(text("SELECT title, archived_at, question_count FROM quizzes WHERE id = :i"), {"i": quiz}).one()
    assert tuple(row) == (None, None, 3)

    migrate(old_engine, "downgrade", "0002")
    columns = {c["name"] for c in inspect(old_engine).get_columns("quizzes")}
    assert "title" not in columns and "archived_at" not in columns
    assert owner_of(old_engine, "quizzes", quiz) is None  # ownership column from 0002 is still there, and the row too
