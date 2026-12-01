"""What SQLite can't show: that the SQL we would send to Postgres is the SQL we mean.

Nothing here connects to a database. Statements are compiled for the PostgreSQL dialect and inspected, which
catches a wrong column type, a lost foreign-key rule, or a vector query that no longer uses pgvector's operator.
It does not prove Postgres accepts them: that still needs a live run.
"""

import pytest
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateTable

import app.models  # noqa: F401
from app.database.connection import Base
from app.models.document import EMBEDDING_DIMENSIONS
from app.rag.vector_store import build_search_statement

PG = postgresql.dialect()


def ddl(table_name: str) -> str:
    return str(CreateTable(Base.metadata.tables[table_name]).compile(dialect=PG))


@pytest.mark.parametrize("name", sorted(Base.metadata.tables))
def test_every_table_compiles_to_postgres_ddl(name):
    assert ddl(name).lstrip().startswith(f"CREATE TABLE {name}")


def test_embeddings_are_pgvector_columns_of_the_right_size():
    assert f"embedding VECTOR({EMBEDDING_DIMENSIONS}) NOT NULL" in ddl("document_chunks")


def test_the_generated_question_link_keeps_questions_when_a_document_is_deleted():
    assert "REFERENCES documents (id) ON DELETE SET NULL" in ddl("questions")


def test_the_profile_topic_is_unique_in_postgres_too():
    sql = ddl("learning_profiles") + "".join(str(i.name) for i in Base.metadata.tables["learning_profiles"].indexes)
    assert any(i.unique and [c.name for c in i.columns] == ["topic"] for i in Base.metadata.tables["learning_profiles"].indexes), sql


def test_json_columns_are_postgres_json():
    assert "test_cases JSON NOT NULL" in ddl("coding_questions")
    assert "week_ids JSON" in ddl("quizzes")


def test_the_nearest_chunks_query_uses_the_pgvector_cosine_operator():
    sql = str(build_search_statement([0.0] * EMBEDDING_DIMENSIONS, course_id=7, top_k=5).compile(dialect=PG))

    assert "<=>" in sql
    assert "ORDER BY" in sql and "LIMIT" in sql
    assert "documents.course_id" in sql  # the course filter is part of the query


def test_without_a_course_the_query_has_no_document_filter():
    sql = str(build_search_statement([0.0] * EMBEDDING_DIMENSIONS, course_id=None, top_k=3).compile(dialect=PG))
    assert "<=>" in sql and "documents.course_id" not in sql
