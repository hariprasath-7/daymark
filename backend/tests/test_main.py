"""Smoke tests for the initial FastAPI application.

These tests exercise the app in-process via httpx's ASGITransport, so they need
neither a network server nor a PostgreSQL connection.
"""

import asyncio

import httpx

from app.core.config import settings
from app.main import app


def _get(path: str) -> httpx.Response:
    """Issue a single GET request against the ASGI app."""

    async def _run() -> httpx.Response:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get(path)

    return asyncio.run(_run())


def test_root_returns_application_info() -> None:
    response = _get("/")

    assert response.status_code == 200
    assert response.json() == {
        "name": settings.app_name,
        "version": app.version,
        "environment": settings.env,
        "docs": "/docs",
    }


def test_health_returns_healthy() -> None:
    response = _get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_unknown_route_returns_404() -> None:
    response = _get("/does-not-exist")

    assert response.status_code == 404
    assert response.json() == {
        "error": {
            "code": "not_found",
            "message": "Not Found",
            "details": {},
        }
    }
