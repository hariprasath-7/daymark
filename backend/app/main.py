"""FastAPI application entry point for DAYMARK.

Importing this module must not require a live PostgreSQL connection.
"""

from fastapi import FastAPI

from app.api.routers import projects as projects_router
from app.api.routers import schedule_blocks as schedule_blocks_router
from app.api.routers import tags as tags_router
from app.api.routers import tasks as tasks_router
from app.core.config import settings
from app.core.errors import install_error_handlers

app = FastAPI(
    title=settings.app_name,
    description="Personal productivity and learning tracker API.",
    version="0.1.0",
)

install_error_handlers(app)

app.include_router(tasks_router.router, prefix=settings.api_v1_prefix)
app.include_router(tags_router.router, prefix=settings.api_v1_prefix)
app.include_router(tags_router.task_tags_router, prefix=settings.api_v1_prefix)
app.include_router(projects_router.router, prefix=settings.api_v1_prefix)
app.include_router(projects_router.milestones_router, prefix=settings.api_v1_prefix)
app.include_router(schedule_blocks_router.router, prefix=settings.api_v1_prefix)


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
