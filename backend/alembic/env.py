"""Alembic environment for DAYMARK.

Uses the application's SQLAlchemy ``Base.metadata`` and resolves the database
URL from ``app.core.config.settings`` at run time, so no credentials are stored
in ``alembic.ini``.
"""

from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool

# Imported for its side effect: every model module must be imported so that it
# registers on Base.metadata before autogenerate runs. When models exist,
# app/models/__init__.py should import them.
import app.models  # noqa: F401
from app.core.config import settings
from app.core.database import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Emit migration SQL without connecting to a database."""
    context.configure(
        url=settings.database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations against a live database connection."""
    connectable = create_engine(settings.database_url, poolclass=pool.NullPool)

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
