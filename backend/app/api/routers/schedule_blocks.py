"""HTTP routes for weekly timetable schedule blocks."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.schedule_block import ScheduleBlockType
from app.schemas.schedule_block import (
    ScheduleBlockCreate,
    ScheduleBlockList,
    ScheduleBlockRead,
    ScheduleBlockSortField,
    ScheduleBlockSortOrder,
    ScheduleBlockUpdate,
)
from app.services import schedule_blocks as schedule_block_service

router = APIRouter(prefix="/schedule-blocks", tags=["schedule-blocks"])

DbSession = Annotated[Session, Depends(get_db)]


@router.post("", response_model=ScheduleBlockRead, status_code=status.HTTP_201_CREATED)
def create_schedule_block(payload: ScheduleBlockCreate, db: DbSession) -> ScheduleBlockRead:
    return schedule_block_service.create_schedule_block(db, payload)


@router.get("", response_model=ScheduleBlockList)
def list_schedule_blocks(
    db: DbSession,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
    search: Annotated[str | None, Query()] = None,
    weekday: Annotated[int | None, Query(ge=0, le=6)] = None,
    task_id: Annotated[uuid.UUID | None, Query()] = None,
    block_type: Annotated[ScheduleBlockType | None, Query()] = None,
    sort_by: Annotated[ScheduleBlockSortField, Query()] = ScheduleBlockSortField.created_at,
    sort_order: Annotated[ScheduleBlockSortOrder, Query()] = ScheduleBlockSortOrder.desc,
) -> ScheduleBlockList:
    items, total = schedule_block_service.list_schedule_blocks(
        db,
        page=page,
        page_size=page_size,
        search=search,
        weekday=weekday,
        task_id=task_id,
        block_type=block_type,
        sort_by=sort_by,
        sort_order=sort_order,
    )
    return ScheduleBlockList(items=items, total=total, page=page, page_size=page_size)


@router.get("/{block_id}", response_model=ScheduleBlockRead)
def get_schedule_block(block_id: uuid.UUID, db: DbSession) -> ScheduleBlockRead:
    return schedule_block_service.get_schedule_block(db, block_id)


@router.patch("/{block_id}", response_model=ScheduleBlockRead)
def update_schedule_block(
    block_id: uuid.UUID,
    payload: ScheduleBlockUpdate,
    db: DbSession,
) -> ScheduleBlockRead:
    return schedule_block_service.update_schedule_block(db, block_id, payload)


@router.delete("/{block_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_schedule_block(block_id: uuid.UUID, db: DbSession) -> Response:
    schedule_block_service.delete_schedule_block(db, block_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
