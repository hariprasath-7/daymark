"""Integration tests that require the running DAYMARK PostgreSQL container.

Excluded from the default test run by the ``-m 'not integration'`` pytest
addopts. Run explicitly with ``uv run pytest -m integration``.

Read-only: these tests execute no DDL and change no data.
"""

import pytest
from sqlalchemy import text

from app.core.database import engine


@pytest.mark.integration
def test_engine_connects_to_postgres() -> None:
    """The configured engine reaches PostgreSQL and executes SELECT 1."""
    with engine.connect() as connection:
        assert connection.execute(text("SELECT 1")).scalar_one() == 1
        assert connection.dialect.name == "postgresql"

        server_version = connection.execute(text("SELECT version()")).scalar_one()
        assert server_version.startswith("PostgreSQL")
