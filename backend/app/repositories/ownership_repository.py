"""Rows that existed before accounts have no owner; the first account adopts them (0.20.1)."""

from sqlalchemy import text
from sqlalchemy.orm import Session

# Tables whose rows are one person's data. Keep in step with `Owned` in models/ownership.py (a test checks it).
PRIVATE_TABLES = (
    "quizzes",
    "mistakes",
    "learning_profiles",
    "tutor_sessions",
    "code_submissions",
    "agent_runs",
    "documents",
    "skill_levels",
    "skill_profiles",
    "skill_events",
    "placement_runs",
    "llm_usage",
    "user_preferences",
    "messages",
)


def claim_unowned(db: Session, user_id: int) -> int:
    """Give every owner-less private row to `user_id`; returns how many rows changed.

    Library questions (no owner, no source document) are deliberately left alone: NULL there means "shared". A question
    made from a document follows that document. Chunks follow their document. Does not commit.
    """
    changed = 0
    for table in PRIVATE_TABLES:
        changed += db.execute(text(f"UPDATE {table} SET user_id = :uid WHERE user_id IS NULL"), {"uid": user_id}).rowcount
    changed += db.execute(
        text(
            "UPDATE document_chunks SET user_id = "
            "(SELECT d.user_id FROM documents d WHERE d.id = document_chunks.document_id) WHERE user_id IS NULL"
        )
    ).rowcount
    changed += db.execute(
        text(
            "UPDATE questions SET user_id = "
            "(SELECT d.user_id FROM documents d WHERE d.id = questions.source_document_id) "
            "WHERE source_document_id IS NOT NULL AND user_id IS NULL"
        )
    ).rowcount
    return changed
