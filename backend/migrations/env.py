"""Alembic environment: which database to migrate and which models to compare against.

Three ways in:
  * `alembic upgrade head` from the backend folder: uses `settings.database_url` (so `.env` decides);
  * `alembic upgrade head --sql`: prints the SQL instead of running it (offline mode, no server needed);
  * tests: put a ready SQLAlchemy connection in `config.attributes["connection"]` and migrate in memory.
"""

from alembic import context
from sqlalchemy import create_engine, pool

import app.models  # noqa: F401  (registers every table on Base.metadata)
from app.config import settings
from app.database.connection import Base

config = context.config
target_metadata = Base.metadata


def _options() -> dict:
    return {
        "target_metadata": target_metadata,
        "compare_type": True,
        # SQLite cannot ALTER most things in place; batch mode rebuilds the table instead. Harmless on PostgreSQL.
        "render_as_batch": True,
    }


def _migrate(connection) -> None:
    """Run the migrations on `connection`.

    SQLite cannot alter a table in place, so batch mode copies it, drops the old one and renames the copy. With foreign
    keys enforced, dropping the old table fails as soon as another table points at it. The documented remedy is to switch
    enforcement off for the rebuild and check every key afterwards, which is what happens here. (PRAGMA foreign_keys is
    ignored inside a transaction, so it is set before the first statement.) PostgreSQL does not need any of this.
    """
    sqlite = connection.dialect.name == "sqlite"
    if sqlite:
        was_on = connection.exec_driver_sql("PRAGMA foreign_keys").scalar()
        connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
    context.configure(connection=connection, **_options())
    with context.begin_transaction():
        context.run_migrations()
    if sqlite:
        broken = connection.exec_driver_sql("PRAGMA foreign_key_check").fetchall()
        if was_on:
            connection.exec_driver_sql("PRAGMA foreign_keys=ON")
        if broken:
            raise RuntimeError(f"The migration left rows that break a foreign key: {broken[:5]}")


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url") or settings.database_url
    context.configure(url=url, literal_binds=True, dialect_opts={"paramstyle": "named"}, **_options())
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connection = config.attributes.get("connection")
    if connection is not None:
        _migrate(connection)
        return

    url = config.get_main_option("sqlalchemy.url") or settings.database_url
    engine = create_engine(url, poolclass=pool.NullPool)
    with engine.connect() as connection:
        _migrate(connection)
        connection.commit()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
