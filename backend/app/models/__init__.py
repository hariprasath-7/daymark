"""Model package.

Importing a model module registers its table on ``Base.metadata``. Alembic's
``env.py`` imports this package, so every model must be re-exported here for
autogenerate to see it.
"""

from app.models.project import Project, ProjectMilestone, ProjectStatus
from app.models.schedule_block import ScheduleBlock, ScheduleBlockType
from app.models.tag import Tag, TaskTag
from app.models.task import Task, TaskPriority, TaskStatus

__all__ = [
    "Project",
    "ProjectMilestone",
    "ProjectStatus",
    "ScheduleBlock",
    "ScheduleBlockType",
    "Tag",
    "Task",
    "TaskPriority",
    "TaskStatus",
    "TaskTag",
]
