"""FastAPI application entry point for DAYMARK.

Kept intentionally minimal: routers, middleware, and database wiring are added in
later tasks. Importing this module must not require a live PostgreSQL connection.
"""

from fastapi import FastAPI

from app.core.config import settings

app = FastAPI(
    title=settings.app_name,
    description="Personal productivity and learning tracker API.",
    version="0.1.0",
)


@app.get("/", tags=["meta"])
def read_root() -> dict[str, str]:
    """Return basic application information."""
    return {
        "name": settings.app_name,
        "version": app.version,
        "environment": settings.env,
        "docs": "/docs",
    }


@app.get("/health", tags=["meta"])
def read_health() -> dict[str, str]:
    """Report that the application process is up."""
    return {"status": "healthy"}
