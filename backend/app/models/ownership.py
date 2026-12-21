"""Who owns a row (0.20.1).

Private data carries a `user_id`. The column is declared once, here, so no model can spell it differently, and
`tests/integration/test_ownership_columns.py` lists every owned table so a new one cannot be forgotten.

The column is nullable on purpose: rows that existed before accounts have no owner until the first account claims them,
and on `questions` a NULL owner means "part of the shared library". Code that creates a row must always set the owner
(`0.20.2` makes every repository take the user); the database does not enforce it.
"""

from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column


class Owned:
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
