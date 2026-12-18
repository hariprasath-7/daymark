"""Schedule block business rules.

Routes validate and serialize; all schedule block queries and writes live here
so route handlers never touch the session directly.
"""

import uuid
from datetime import time

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ApiError, NotFoundError
from app.models.schedule_block import ScheduleBlock, ScheduleBlockType
from app.models.task import Task
from app.schemas.schedule_block import (
    ScheduleBlockCreate,
    ScheduleBlockSortField,
    ScheduleBlockSortOrder,
    ScheduleBlockUpdate,
)

SORT_COLUMNS = {
    ScheduleBlockSortField.created_at: ScheduleBlock.created_at,
    ScheduleBlockSortField.updated_at: ScheduleBlock.updated_at,
    ScheduleBlockSortField.weekday: ScheduleBlock.weekday,
    ScheduleBlockSortField.start_time: ScheduleBlock.start_time,
    ScheduleBlockSortField.title: ScheduleBlock.title,
    ScheduleBlockSortField.block_type: ScheduleBlock.block_type,
    ScheduleBlockSortField.duration_minutes: ScheduleBlock.duration_minutes,
}


def _escape_like(term: str) -> str:
    """Escape LIKE wildcards so search text matches literally."""
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _commit(db: Session) -> None:
    """Commit the transaction, rolling back if the database rejects it."""
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise


def _block_not_found(block_id: uuid.UUID) -> NotFoundError:
    return NotFoundError(
        f"Schedule block {block_id} does not exist.",
        details={"block_id": str(block_id)},
    )


def _ensure_task_exists(db: Session, task_id: uuid.UUID) -> None:
    task = db.scalar(select(Task.id).where(Task.id == task_id))
    if task is None:
        raise NotFoundError(
            f"Task {task_id} does not exist.",
            details={"task_id": str(task_id)},
        )


def _ensure_inside_day(start_time: time, duration_minutes: int) -> None:
    """Validate combined time values, including PATCH changes to one field."""
    if start_time.hour * 60 + start_time.minute + duration_minutes > 24 * 60:
        raise ApiError(
            "Request validation failed.",
            code="validation_error",
            status_code=422,
            details={
                "errors": [
                    {
                        "loc": ["body"],
                        "msg": "Value error, schedule block must not cross midnight",
                        "type": "value_error",
                    }
                ]
            },
        )


def create_schedule_block(db: Session, payload: ScheduleBlockCreate) -> ScheduleBlock:
    if payload.task_id is not None:
        _ensure_task_exists(db, payload.task_id)
    _ensure_inside_day(payload.start_time, payload.duration_minutes)

    block = ScheduleBlock(**payload.model_dump())
    db.add(block)
    _commit(db)
    db.refresh(block)
    return block


def list_schedule_blocks(
    db: Session,
    *,
    page: int,
    page_size: int,
    search: str | None = None,
    weekday: int | None = None,
    task_id: uuid.UUID | None = None,
    block_type: ScheduleBlockType | None = None,
    sort_by: ScheduleBlockSortField = ScheduleBlockSortField.created_at,
    sort_order: ScheduleBlockSortOrder = ScheduleBlockSortOrder.desc,
) -> tuple[list[ScheduleBlock], int]:
    filters = []

    term = search.strip() if search else ""
    if term:
        pattern = f"%{_escape_like(term)}%"
        filters.append(ScheduleBlock.title.ilike(pattern, escape="\\"))

    if weekday is not None:
        filters.append(ScheduleBlock.weekday == weekday)
    if task_id is not None:
        filters.append(ScheduleBlock.task_id == task_id)
    if block_type is not None:
        filters.append(ScheduleBlock.block_type == block_type)

    total_statement = select(func.count()).select_from(ScheduleBlock)
    if filters:
        total_statement = total_statement.where(*filters)
    total = db.scalar(total_statement) or 0

    column = SORT_COLUMNS[sort_by]
    ordering = column.asc() if sort_order == ScheduleBlockSortOrder.asc else column.desc()

    statement = select(ScheduleBlock)
    if filters:
        statement = statement.where(*filters)
    statement = (
        statement.order_by(ordering, ScheduleBlock.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list(db.scalars(statement).all()), total


def get_schedule_block(db: Session, block_id: uuid.UUID) -> ScheduleBlock:
    block = db.get(ScheduleBlock, block_id)
    if block is None:
        raise _block_not_found(block_id)
    return block


def update_schedule_block(
    db: Session,
    block_id: uuid.UUID,
    payload: ScheduleBlockUpdate,
) -> ScheduleBlock:
    block = get_schedule_block(db, block_id)
    data = payload.model_dump(exclude_unset=True)
    if data.get("task_id") is not None:
        _ensure_task_exists(db, data["task_id"])

    effective_start = data.get("start_time", block.start_time)
    effective_duration = data.get("duration_minutes", block.duration_minutes)
    _ensure_inside_day(effective_start, effective_duration)

    for field, value in data.items():
        setattr(block, field, value)
    _commit(db)
    db.refresh(block)
    return block


def delete_schedule_block(db: Session, block_id: uuid.UUID) -> None:
    block = get_schedule_block(db, block_id)
    db.delete(block)
    _commit(db)
