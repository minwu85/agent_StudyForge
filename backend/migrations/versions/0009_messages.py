"""the message centre, and the daily goal kept on the account

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-25
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0009"
down_revision: Union[str, None] = "0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SWITCHES = ("notify_goal", "notify_mistakes", "notify_level")


def upgrade() -> None:
    op.create_table(
        "messages",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("kind", sa.String(length=12), nullable=False),
        sa.Column("dedupe_key", sa.String(length=40), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("body", sa.String(length=300), nullable=False),
        sa.Column("link", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("read_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "dedupe_key", name="uq_messages_user_key"),
    )
    op.create_index(op.f("ix_messages_user_id"), "messages", ["user_id"], unique=False)

    op.add_column("user_preferences", sa.Column("daily_goal", sa.Integer(), nullable=True))
    for name in SWITCHES:
        # A server default, so rows that already exist get every kind of message switched on.
        op.add_column("user_preferences", sa.Column(name, sa.Boolean(), server_default=sa.true(), nullable=False))


def downgrade() -> None:
    with op.batch_alter_table("user_preferences") as batch:
        for name in (*SWITCHES, "daily_goal"):
            batch.drop_column(name)
    op.drop_index(op.f("ix_messages_user_id"), table_name="messages")
    op.drop_table("messages")
