"""Regression test for the v0.7 bug: models that were never imported by `app.models` were silently
skipped by `Base.metadata.create_all` in seed.py, so their tables did not exist at runtime."""

import app.database.seed  # noqa: F401  (imports exactly what the seed script imports)
from app.database.connection import Base

EXPECTED_TABLES = {
    "courses",
    "weeks",
    "questions",
    "quizzes",
    "quiz_questions",
    "documents",
    "document_chunks",
    "tutor_sessions",
    "tutor_turns",
    "learning_profiles",
    "mistakes",
    "evaluation_runs",
    "evaluation_metrics",
    "agent_runs",
    "agent_steps",
    "coding_questions",
    "code_submissions",
}


def test_seed_registers_every_table():
    missing = EXPECTED_TABLES - set(Base.metadata.tables)
    assert not missing, f"seed.py's create_all would not create: {sorted(missing)}"
