"""Integration tests that require the running DAYMARK PostgreSQL container.

Excluded from the default test run by the ``-m 'not integration'`` pytest
addopts. Run explicitly with ``uv run pytest -m integration``.

Read-only: these tests execute no DDL and change no data.
"""

import pytest
from sqlalchemy import text

from app.core import database
from app.core.database import engine, get_db


class _FakeSession:
    """Minimal stand-in for the session factory used by ``get_db``."""

    def __init__(self) -> None:
        self.rolled_back = False
        self.closed = False

    def rollback(self) -> None:
        self.rolled_back = True

    def close(self) -> None:
        self.closed = True


def test_get_db_rolls_back_and_closes_on_exception(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake = _FakeSession()
    monkeypatch.setattr(database, "SessionLocal", lambda: fake)
    dependency = get_db()

    assert next(dependency) is fake
    with pytest.raises(RuntimeError, match="boom"):
        dependency.throw(RuntimeError("boom"))

    assert fake.rolled_back is True
    assert fake.closed is True


def test_get_db_closes_without_rollback_on_success(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake = _FakeSession()
    monkeypatch.setattr(database, "SessionLocal", lambda: fake)
    dependency = get_db()

    assert next(dependency) is fake
    with pytest.raises(StopIteration):
        next(dependency)

    assert fake.rolled_back is False
    assert fake.closed is True


@pytest.mark.integration
def test_engine_connects_to_postgres() -> None:
    """The configured engine reaches PostgreSQL and executes SELECT 1."""
    with engine.connect() as connection:
        assert connection.execute(text("SELECT 1")).scalar_one() == 1
        assert connection.dialect.name == "postgresql"

        server_version = connection.execute(text("SELECT version()")).scalar_one()
        assert server_version.startswith("PostgreSQL")
