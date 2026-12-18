"""Pydantic schemas for reusable task tags and task-tag assignments."""

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.tag import TAG_NAME_MAX_LENGTH, normalize_tag_name


class _TagNameMixin(BaseModel):
    name: str = Field(min_length=1, max_length=TAG_NAME_MAX_LENGTH)

    @field_validator("name", mode="before")
    @classmethod
    def _normalize_whitespace(cls, value: object) -> object:
        if isinstance(value, str):
            return normalize_tag_name(value)
        return value


class TagCreate(_TagNameMixin):
    pass


class TagUpdate(_TagNameMixin):
    pass


class TagRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    normalized_name: str
    created_at: datetime
    updated_at: datetime


class TagList(BaseModel):
    items: list[TagRead]
    total: int
    page: int
    page_size: int


class TaskTagsAssign(BaseModel):
    tag_ids: list[uuid.UUID] = Field(min_length=1)


class TaskTagsRead(BaseModel):
    task_id: uuid.UUID
    items: list[TagRead]
    total: int
