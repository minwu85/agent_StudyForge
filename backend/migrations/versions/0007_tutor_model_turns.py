"""a hint and the source passage for tutor turns a language model writes

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-23
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0007"
down_revision: Union[str, None] = "0006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Both empty for every existing turn: those were fill-in-the-gap ones.
    with op.batch_alter_table("tutor_turns") as batch:
        batch.add_column(sa.Column("hint", sa.Text(), nullable=True))
        batch.add_column(sa.Column("source_passage", sa.Text(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("tutor_turns") as batch:
        batch.drop_column("source_passage")
        batch.drop_column("hint")
