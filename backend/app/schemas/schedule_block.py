"""Pydantic schemas for weekly timetable schedule blocks."""

import enum
import re
import uuid
from datetime import datetime, time

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_serializer,
    field_validator,
    model_validator,
)

from app.models.schedule_block import ScheduleBlockType

SCHEDULE_BLOCK_TITLE_MAX_LENGTH = 200
SCHEDULE_BLOCK_DURATION_MAX_MINUTES = 24 * 60
_HHMM_PATTERN = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")


class ScheduleBlockSortField(enum.StrEnum):
    """Public allowlist of sortable schedule block fields."""

    created_at = "created_at"
    updated_at = "updated_at"
    weekday = "weekday"
    start_time = "start_time"
    title = "title"
    block_type = "block_type"
    duration_minutes = "duration_minutes"


class ScheduleBlockSortOrder(enum.StrEnum):
    """Supported sort directions."""

    asc = "asc"
    desc = "desc"


def _strip_required_title(value: str) -> str:
    stripped = value.strip()
    if not stripped:
        raise ValueError("title must not be blank")
    return stripped


def _parse_start_time(value: object) -> time:
    if not isinstance(value, str) or _HHMM_PATTERN.fullmatch(value) is None:
        raise ValueError("start_time must be a valid HH:MM time")
    hour, minute = (int(part) for part in value.split(":"))
    return time(hour=hour, minute=minute)


def _ensure_inside_day(start_time: time, duration_minutes: int) -> None:
    if start_time.hour * 60 + start_time.minute + duration_minutes > 24 * 60:
        raise ValueError("schedule block must not cross midnight")


class ScheduleBlockCreate(BaseModel):
    title: str = Field(min_length=1, max_length=SCHEDULE_BLOCK_TITLE_MAX_LENGTH)
    block_type: ScheduleBlockType
    weekday: int = Field(strict=True, ge=0, le=6)
    start_time: time
    duration_minutes: int = Field(
        strict=True,
        gt=0,
        le=SCHEDULE_BLOCK_DURATION_MAX_MINUTES,
    )
    task_id: uuid.UUID | None = None

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str) -> str:
        return _strip_required_title(value)

    @field_validator("start_time", mode="before")
    @classmethod
    def _validate_start_time(cls, value: object) -> time:
        return _parse_start_time(value)

    @model_validator(mode="after")
    def _validate_duration_fits_day(self) -> "ScheduleBlockCreate":
        _ensure_inside_day(self.start_time, self.duration_minutes)
        return self


class ScheduleBlockUpdate(BaseModel):
    """Every field is optional; omitted fields are left untouched.

    Non-nullable fields may be omitted but not explicitly set to ``null``.
    ``task_id`` may be explicitly set to ``null`` to clear the task link.
    """

    title: str | None = Field(default=None, min_length=1, max_length=SCHEDULE_BLOCK_TITLE_MAX_LENGTH)
    block_type: ScheduleBlockType | None = None
    weekday: int | None = Field(default=None, strict=True, ge=0, le=6)
    start_time: time | None = None
    duration_minutes: int | None = Field(
        default=None,
        strict=True,
        gt=0,
        le=SCHEDULE_BLOCK_DURATION_MAX_MINUTES,
    )
    task_id: uuid.UUID | None = None

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("title must not be null")
        return _strip_required_title(value)

    @field_validator("block_type")
    @classmethod
    def _validate_block_type(cls, value: ScheduleBlockType | None) -> ScheduleBlockType:
        if value is None:
            raise ValueError("block_type must not be null")
        return value

    @field_validator("weekday")
    @classmethod
    def _validate_weekday(cls, value: int | None) -> int:
        if value is None:
            raise ValueError("weekday must not be null")
        return value

    @field_validator("start_time", mode="before")
    @classmethod
    def _validate_start_time(cls, value: object) -> time:
        if value is None:
            raise ValueError("start_time must not be null")
        return _parse_start_time(value)

    @field_validator("duration_minutes")
    @classmethod
    def _validate_duration_minutes(cls, value: int | None) -> int:
        if value is None:
            raise ValueError("duration_minutes must not be null")
        return value

    @model_validator(mode="after")
    def _validate_duration_fits_day(self) -> "ScheduleBlockUpdate":
        if self.start_time is not None and self.duration_minutes is not None:
            _ensure_inside_day(self.start_time, self.duration_minutes)
        return self


class ScheduleBlockRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    block_type: ScheduleBlockType
    weekday: int
    start_time: time
    duration_minutes: int
    task_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime

    @field_serializer("start_time")
    def _serialize_start_time(self, value: time) -> str:
        return value.strftime("%H:%M")


class ScheduleBlockList(BaseModel):
    items: list[ScheduleBlockRead]
    total: int
    page: int
    page_size: int
