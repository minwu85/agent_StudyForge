"""ownership columns: user_id on private tables, memory unique per user

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-21

Adds a nullable `user_id` (FK to users, ON DELETE CASCADE, indexed) to every table that holds one person's data, and
changes `learning_profiles.topic` from globally unique to unique per user. Rows that already exist are given to the
first account if there is one; otherwise they stay NULL and the first registration claims them (see
app/repositories/ownership_repository.py). Questions are shared library content when NULL, so only questions made
from a document follow that document's owner.

The backfill SQL is written out here on purpose: a migration must keep doing what it did when it was written, even if
the application code around it changes later.
"""
from typing import Sequence, Union

from alembic import context, op
import sqlalchemy as sa

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Tables that hold one person's data, and the questions table (NULL there means "shared library").
OWNED = (
    "quizzes",
    "mistakes",
    "learning_profiles",
    "tutor_sessions",
    "code_submissions",
    "agent_runs",
    "documents",
    "document_chunks",
    "questions",
)
CLAIMED_DIRECTLY = ("quizzes", "mistakes", "learning_profiles", "tutor_sessions", "code_submissions", "agent_runs", "documents")


def upgrade() -> None:
    for table in OWNED:
        with op.batch_alter_table(table) as batch:
            batch.add_column(sa.Column("user_id", sa.Integer(), nullable=True))
            batch.create_index(f"ix_{table}_user_id", ["user_id"], unique=False)
            batch.create_foreign_key(f"fk_{table}_user_id_users", "users", ["user_id"], ["id"], ondelete="CASCADE")

    with op.batch_alter_table("learning_profiles") as batch:
        batch.drop_index("ix_learning_profiles_topic")
        batch.create_index("ix_learning_profiles_topic", ["topic"], unique=False)
        batch.create_unique_constraint("uq_learning_profiles_user_topic", ["user_id", "topic"])

    # One statement per table, with the first account looked up inside it, so the same text also works when the
    # script is only printed (`--sql`) and nothing can be asked of the database. With no account the subquery is NULL
    # and nothing changes.
    connection = op.get_bind()
    for table in CLAIMED_DIRECTLY:
        connection.execute(
            sa.text(f"UPDATE {table} SET user_id = (SELECT MIN(id) FROM users) WHERE user_id IS NULL")
        )
    connection.execute(
        sa.text(
            "UPDATE document_chunks SET user_id = "
            "(SELECT d.user_id FROM documents d WHERE d.id = document_chunks.document_id) WHERE user_id IS NULL"
        )
    )
    connection.execute(
        sa.text(
            "UPDATE questions SET user_id = "
            "(SELECT d.user_id FROM documents d WHERE d.id = questions.source_document_id) "
            "WHERE source_document_id IS NOT NULL AND user_id IS NULL"
        )
    )


def downgrade() -> None:
    clash = None
    if not context.is_offline_mode():  # a printed script cannot look at the data
        clash = op.get_bind().execute(
            sa.text("SELECT topic FROM learning_profiles GROUP BY topic HAVING COUNT(*) > 1 LIMIT 1")
        ).scalar()
    if clash is not None:
        raise RuntimeError(
            f"Cannot downgrade: more than one user has a learning profile for the topic {clash!r}, and before this "
            "migration a topic could only exist once. Remove the extra rows first."
        )

    with op.batch_alter_table("learning_profiles") as batch:
        batch.drop_constraint("uq_learning_profiles_user_topic", type_="unique")
        batch.drop_index("ix_learning_profiles_topic")
        batch.create_index("ix_learning_profiles_topic", ["topic"], unique=True)

    for table in reversed(OWNED):
        with op.batch_alter_table(table) as batch:
            batch.drop_constraint(f"fk_{table}_user_id_users", type_="foreignkey")
            batch.drop_index(f"ix_{table}_user_id")
            batch.drop_column("user_id")
