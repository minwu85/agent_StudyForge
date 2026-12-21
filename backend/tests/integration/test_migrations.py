"""Migrations and models must describe the same database (0.20.0).

`conftest.py` builds its test database with `create_all` (fast); production and `seed.py` build theirs with Alembic.
These tests are the bridge: if a model changes and nobody writes a migration, `test_the_models_and_the_migrations_agree`
fails. Everything runs on in-memory SQLite; the PostgreSQL side is checked by compiling the migration to SQL
(`--sql`), because no server can be started here (see dev_log 0.18.0).
"""

import io
from pathlib import Path

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.pool import StaticPool

from app.database.connection import Base

BACKEND = Path(__file__).resolve().parents[2]


def make_config(connection=None) -> Config:
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "migrations"))
    if connection is not None:
        config.attributes["connection"] = connection
    return config


@pytest.fixture
def fresh_engine():
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    yield engine
    engine.dispose()


def migrate(engine, direction: str, revision: str) -> None:
    with engine.begin() as connection:
        getattr(command, direction)(make_config(connection), revision)


def differences(engine) -> list:
    with engine.connect() as connection:
        context = MigrationContext.configure(connection, opts={"compare_type": True})
        return compare_metadata(context, Base.metadata)


def test_there_is_exactly_one_head_so_history_is_a_straight_line():
    script = ScriptDirectory.from_config(make_config())
    assert len(script.get_heads()) == 1


def test_upgrading_an_empty_database_creates_every_model_table(fresh_engine):
    migrate(fresh_engine, "upgrade", "head")
    tables = set(inspect(fresh_engine).get_table_names())
    assert set(Base.metadata.tables) <= tables
    assert "alembic_version" in tables


def test_the_models_and_the_migrations_agree(fresh_engine):
    migrate(fresh_engine, "upgrade", "head")
    assert differences(fresh_engine) == [], "a model changed without a migration; run: alembic revision --autogenerate"


def test_the_comparison_is_not_vacuous_it_notices_a_missing_column(fresh_engine):
    migrate(fresh_engine, "upgrade", "head")
    with fresh_engine.begin() as connection:
        connection.execute(text("ALTER TABLE users DROP COLUMN avatar_colour"))
    found = differences(fresh_engine)
    assert found and any("avatar_colour" in str(item) for item in found)


def test_downgrading_to_nothing_removes_every_table(fresh_engine):
    migrate(fresh_engine, "upgrade", "head")
    migrate(fresh_engine, "downgrade", "base")
    assert set(inspect(fresh_engine).get_table_names()) <= {"alembic_version"}


def test_a_database_from_before_migrations_is_adopted_by_stamping_then_upgraded_without_losing_data(fresh_engine):
    # What a database made by the old `create_all` looked like: the 0001 tables, but no alembic_version table.
    migrate(fresh_engine, "upgrade", "0001")
    with fresh_engine.begin() as connection:
        connection.execute(text("DROP TABLE alembic_version"))
        connection.execute(text("INSERT INTO courses (name) VALUES ('kept')"))
    with fresh_engine.begin() as connection:
        command.stamp(make_config(connection), "0001")
    migrate(fresh_engine, "upgrade", "head")
    with fresh_engine.connect() as connection:
        assert connection.execute(text("SELECT name FROM courses")).scalar_one() == "kept"
    assert differences(fresh_engine) == []


def test_a_database_made_by_create_all_today_is_adopted_by_stamping_head(fresh_engine):
    Base.metadata.create_all(fresh_engine)
    with fresh_engine.begin() as connection:
        command.stamp(make_config(connection), "head")
    migrate(fresh_engine, "upgrade", "head")  # nothing to do, and must not try to create anything again
    assert differences(fresh_engine) == []


def test_the_postgresql_script_enables_pgvector_and_uses_a_vector_column():
    buffer = io.StringIO()
    config = make_config()
    config.set_main_option("sqlalchemy.url", "postgresql+psycopg://x:x@localhost/x")
    config.output_buffer = buffer
    command.upgrade(config, "head", sql=True)
    sql = buffer.getvalue()
    assert "CREATE EXTENSION IF NOT EXISTS vector" in sql
    assert "VECTOR(384)" in sql.upper()
    assert "CREATE TABLE users" in sql


def test_the_postgresql_downgrade_drops_the_enum_types_it_made():
    buffer = io.StringIO()
    config = make_config()
    config.set_main_option("sqlalchemy.url", "postgresql+psycopg://x:x@localhost/x")
    config.output_buffer = buffer
    command.downgrade(config, "0001:base", sql=True)
    sql = buffer.getvalue()
    for enum in ("difficulty", "answeroption", "quizstatus", "documentstatus", "userrole", "tutorsessionstatus"):
        assert f"DROP TYPE IF EXISTS {enum}" in sql


def test_rebuilding_the_schema_for_seeding_uses_the_migrations_and_leaves_a_clean_history(fresh_engine):
    from app.database.seed import rebuild_schema

    Base.metadata.create_all(fresh_engine)  # an old, un-versioned database, as the old seed would have left it
    rebuild_schema(fresh_engine)
    rebuild_schema(fresh_engine)  # twice: the second run starts from a database that already has a version recorded
    with fresh_engine.connect() as connection:
        assert connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one() == ScriptDirectory.from_config(
            make_config()
        ).get_current_head()
    assert differences(fresh_engine) == []
