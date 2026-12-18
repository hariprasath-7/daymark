"""Pydantic schemas for the Tasks domain."""

import enum
import uuid
from datetime import date, datetime, time

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.task import TaskPriority, TaskStatus


class TaskSortField(enum.StrEnum):
    """Public allowlist of sortable task fields."""

    created_at = "created_at"
    updated_at = "updated_at"
    due_date = "due_date"
    priority = "priority"
    status = "status"
    title = "title"


class TaskSortOrder(enum.StrEnum):
    """Supported sort directions."""

    asc = "asc"
    desc = "desc"


def _strip_required_title(value: str) -> str:
    stripped = value.strip()
    if not stripped:
        raise ValueError("title must not be blank")
    return stripped


class TaskBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    status: TaskStatus = TaskStatus.todo
    priority: TaskPriority = TaskPriority.medium
    due_date: date | None = None
    due_time: time | None = None
    project_id: uuid.UUID | None = None

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str) -> str:
        return _strip_required_title(value)


class TaskCreate(TaskBase):
    pass


class TaskUpdate(BaseModel):
    """Every field is optional; omitted fields are left untouched.

    Required database fields (title, status, priority) may be omitted but not
    explicitly set to ``null``.
    """

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    due_date: date | None = None
    due_time: time | None = None
    project_id: uuid.UUID | None = None

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("title must not be null")
        return _strip_required_title(value)

    @field_validator("status")
    @classmethod
    def _validate_status(cls, value: TaskStatus | None) -> TaskStatus:
        if value is None:
            raise ValueError("status must not be null")
        return value

    @field_validator("priority")
    @classmethod
    def _validate_priority(cls, value: TaskPriority | None) -> TaskPriority:
        if value is None:
            raise ValueError("priority must not be null")
        return value


class TaskRead(TaskBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime
    updated_at: datetime


class TaskList(BaseModel):
    items: list[TaskRead]
    total: int
    page: int
    page_size: int
