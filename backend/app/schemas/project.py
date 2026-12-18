"""Pydantic schemas for Projects and project milestones."""

import enum
import uuid
from datetime import date, datetime
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

from app.models.project import ProjectStatus

PROJECT_TITLE_MAX_LENGTH = 200
PROJECT_DESCRIPTION_MAX_LENGTH = 2000
PROJECT_REPO_URL_MAX_LENGTH = 500
TECH_STACK_MAX_ITEMS = 30
TECH_STACK_ITEM_MAX_LENGTH = 50
MILESTONE_TITLE_MAX_LENGTH = 200


class ProjectSortField(enum.StrEnum):
    """Public allowlist of sortable project fields."""

    created_at = "created_at"
    updated_at = "updated_at"
    title = "title"
    status = "status"
    deadline = "deadline"


class ProjectSortOrder(enum.StrEnum):
    """Supported sort directions."""

    asc = "asc"
    desc = "desc"


def _strip_required_title(value: str) -> str:
    stripped = value.strip()
    if not stripped:
        raise ValueError("title must not be blank")
    return stripped


def _validate_repo_url(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    if not stripped:
        return None
    if any(character.isspace() for character in stripped):
        raise ValueError("repo_url must be a valid http or https URL")
    try:
        parsed = urlsplit(stripped)
        _ = parsed.hostname
    except ValueError as exc:
        raise ValueError("repo_url must be a valid http or https URL") from exc
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        raise ValueError("repo_url must be a valid http or https URL")
    return stripped


def _normalize_tech_stack(value: list[str]) -> list[str]:
    if len(value) > TECH_STACK_MAX_ITEMS:
        raise ValueError(f"tech_stack may contain at most {TECH_STACK_MAX_ITEMS} items")
    normalized: list[str] = []
    for item in value:
        stripped = item.strip()
        if not stripped:
            raise ValueError("tech_stack items must not be blank")
        if len(stripped) > TECH_STACK_ITEM_MAX_LENGTH:
            raise ValueError(
                f"tech_stack items must be {TECH_STACK_ITEM_MAX_LENGTH} characters or fewer"
            )
        normalized.append(stripped)
    return normalized


class ProjectBase(BaseModel):
    title: str = Field(min_length=1, max_length=PROJECT_TITLE_MAX_LENGTH)
    description: str | None = Field(default=None, max_length=PROJECT_DESCRIPTION_MAX_LENGTH)
    status: ProjectStatus = ProjectStatus.planning
    repo_url: str | None = Field(default=None, max_length=PROJECT_REPO_URL_MAX_LENGTH)
    tech_stack: list[str] = Field(default_factory=list)
    deadline: date | None = None

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str) -> str:
        return _strip_required_title(value)

    @field_validator("repo_url")
    @classmethod
    def _validate_url(cls, value: str | None) -> str | None:
        return _validate_repo_url(value)

    @field_validator("tech_stack")
    @classmethod
    def _validate_stack(cls, value: list[str]) -> list[str]:
        return _normalize_tech_stack(value)


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    """Every field is optional; omitted fields are left untouched.

    Required database fields (title, status, tech_stack) may be omitted but not
    explicitly set to ``null``. Clearable optional fields accept ``null``.
    """

    title: str | None = Field(default=None, min_length=1, max_length=PROJECT_TITLE_MAX_LENGTH)
    description: str | None = Field(default=None, max_length=PROJECT_DESCRIPTION_MAX_LENGTH)
    status: ProjectStatus | None = None
    repo_url: str | None = Field(default=None, max_length=PROJECT_REPO_URL_MAX_LENGTH)
    tech_stack: list[str] | None = None
    deadline: date | None = None

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("title must not be null")
        return _strip_required_title(value)

    @field_validator("status")
    @classmethod
    def _validate_status(cls, value: ProjectStatus | None) -> ProjectStatus:
        if value is None:
            raise ValueError("status must not be null")
        return value

    @field_validator("repo_url")
    @classmethod
    def _validate_url(cls, value: str | None) -> str | None:
        return _validate_repo_url(value)

    @field_validator("tech_stack")
    @classmethod
    def _validate_stack(cls, value: list[str] | None) -> list[str]:
        if value is None:
            raise ValueError("tech_stack must not be null")
        return _normalize_tech_stack(value)


class ProjectMilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=MILESTONE_TITLE_MAX_LENGTH)
    is_completed: bool = False
    position: int | None = Field(default=None, ge=0)

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str) -> str:
        return _strip_required_title(value)


class ProjectMilestoneUpdate(BaseModel):
    """Every field is optional; omitted fields are left untouched."""

    title: str | None = Field(default=None, min_length=1, max_length=MILESTONE_TITLE_MAX_LENGTH)
    is_completed: bool | None = None
    position: int | None = Field(default=None, ge=0)

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("title must not be null")
        return _strip_required_title(value)

    @field_validator("is_completed")
    @classmethod
    def _validate_completed(cls, value: bool | None) -> bool:
        if value is None:
            raise ValueError("is_completed must not be null")
        return value

    @field_validator("position")
    @classmethod
    def _validate_position(cls, value: int | None) -> int:
        if value is None:
            raise ValueError("position must not be null")
        return value


class ProjectMilestoneRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    project_id: uuid.UUID
    title: str
    is_completed: bool
    position: int
    created_at: datetime
    updated_at: datetime


class ProjectMilestoneList(BaseModel):
    project_id: uuid.UUID
    items: list[ProjectMilestoneRead]
    total: int


def _progress_percent(completed: int, total: int) -> int:
    """Return a half-up rounded completion percentage, or 0 with no milestones."""
    if total <= 0:
        return 0
    return (completed * 200 + total) // (2 * total)


class ProjectRead(ProjectBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    milestones: list[ProjectMilestoneRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    @computed_field
    @property
    def milestones_total(self) -> int:
        return len(self.milestones)

    @computed_field
    @property
    def milestones_completed(self) -> int:
        return sum(1 for milestone in self.milestones if milestone.is_completed)

    @computed_field
    @property
    def progress_percent(self) -> int:
        return _progress_percent(self.milestones_completed, self.milestones_total)


class ProjectList(BaseModel):
    items: list[ProjectRead]
    total: int
    page: int
    page_size: int
