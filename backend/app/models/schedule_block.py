"""Weekly timetable schedule block model.

Schedule blocks are recurring weekly entries keyed by weekday (Monday = 0) and
a browser-local wall-clock start time. They may optionally reference a task;
deleting a task leaves the block in place and clears the reference.
"""

import enum
import uuid
from datetime import UTC, datetime, time

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Time,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ScheduleBlockType(enum.StrEnum):
    deep = "deep"
    learning = "learning"
    routine = "routine"
    project = "project"


def _utcnow() -> datetime:
    return datetime.now(UTC)


class ScheduleBlock(Base):
    __tablename__ = "schedule_blocks"
    __table_args__ = (
        CheckConstraint("weekday >= 0 AND weekday <= 6", name="weekday_range"),
        CheckConstraint("duration_minutes > 0", name="duration_positive"),
        Index("ix_schedule_blocks_weekday_start_time", "weekday", "start_time"),
        Index("ix_schedule_blocks_task_id", "task_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    block_type: Mapped[ScheduleBlockType] = mapped_column(
        Enum(
            ScheduleBlockType,
            name="schedule_block_type",
            native_enum=False,
            create_constraint=True,
            values_callable=lambda members: [member.value for member in members],
            length=20,
        ),
        nullable=False,
    )
    weekday: Mapped[int] = mapped_column(Integer, nullable=False)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    task_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("tasks.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, onupdate=_utcnow
    )

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return (
            f"<ScheduleBlock id={self.id} title={self.title!r} "
            f"weekday={self.weekday} start_time={self.start_time}>"
        )
