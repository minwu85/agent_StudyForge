"""skill levels: a rating per topic, a profile, level-up events and placement runs

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-22
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _owner(table: str) -> sa.Column:
    return sa.Column("user_id", sa.Integer(), nullable=True)


def _owner_fk(table: str) -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=f"fk_{table}_user_id_users", ondelete="CASCADE")


def upgrade() -> None:
    op.create_table(
        "skill_levels",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("topic", sa.String(length=120), nullable=False),
        sa.Column("rating", sa.Float(), nullable=False),
        sa.Column("answers", sa.Integer(), nullable=False),
        sa.Column("hard_correct", sa.Integer(), nullable=False),
        sa.Column("level", sa.Integer(), nullable=False),
        sa.Column("answers_at_level", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(length=12), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        _owner("skill_levels"),
        sa.PrimaryKeyConstraint("id", name="pk_skill_levels"),
        _owner_fk("skill_levels"),
        sa.UniqueConstraint("user_id", "topic", name="uq_skill_levels_user_topic"),
    )
    op.create_index("ix_skill_levels_topic", "skill_levels", ["topic"])
    op.create_index("ix_skill_levels_user_id", "skill_levels", ["user_id"])

    op.create_table(
        "skill_profiles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("starting_level", sa.Integer(), nullable=True),
        sa.Column("placement_status", sa.String(length=12), nullable=False),
        sa.Column("placement_completed_at", sa.DateTime(), nullable=True),
        _owner("skill_profiles"),
        sa.PrimaryKeyConstraint("id", name="pk_skill_profiles"),
        _owner_fk("skill_profiles"),
        sa.UniqueConstraint("user_id", name="uq_skill_profiles_user"),
    )
    op.create_index("ix_skill_profiles_user_id", "skill_profiles", ["user_id"])

    op.create_table(
        "skill_events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("topic", sa.String(length=120), nullable=False),
        sa.Column("from_level", sa.Integer(), nullable=False),
        sa.Column("to_level", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("seen_at", sa.DateTime(), nullable=True),
        _owner("skill_events"),
        sa.PrimaryKeyConstraint("id", name="pk_skill_events"),
        _owner_fk("skill_events"),
    )
    op.create_index("ix_skill_events_user_id", "skill_events", ["user_id"])

    op.create_table(
        "placement_runs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=12), nullable=False),
        sa.Column("estimate", sa.Float(), nullable=False),
        sa.Column("total", sa.Integer(), nullable=False),
        sa.Column("current_question_id", sa.Integer(), nullable=True),
        sa.Column("answers", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("finished_at", sa.DateTime(), nullable=True),
        _owner("placement_runs"),
        sa.PrimaryKeyConstraint("id", name="pk_placement_runs"),
        _owner_fk("placement_runs"),
    )
    op.create_index("ix_placement_runs_user_id", "placement_runs", ["user_id"])


def downgrade() -> None:
    for table in ("placement_runs", "skill_events", "skill_profiles", "skill_levels"):
        op.drop_table(table)
