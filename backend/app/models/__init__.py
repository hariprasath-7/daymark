"""Model package.

Importing a model module registers its table on ``Base.metadata``. Alembic's
``env.py`` imports this package, so every model must be re-exported here for
autogenerate to see it.
"""

from app.models.task import Task, TaskPriority, TaskStatus

__all__ = ["Task", "TaskPriority", "TaskStatus"]
