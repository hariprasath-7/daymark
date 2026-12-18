"""HTTP routes for tags and task-tag assignments."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.tag import Tag
from app.schemas.tag import (
    TagCreate,
    TagList,
    TagRead,
    TagUpdate,
    TaskTagsAssign,
    TaskTagsRead,
)
from app.services import tags as tag_service

router = APIRouter(prefix="/tags", tags=["tags"])
task_tags_router = APIRouter(prefix="/tasks/{task_id}/tags", tags=["tags"])

DbSession = Annotated[Session, Depends(get_db)]


def _task_tags_response(task_id: uuid.UUID, tags: list[Tag]) -> TaskTagsRead:
    items = [TagRead.model_validate(tag) for tag in tags]
    return TaskTagsRead(task_id=task_id, items=items, total=len(items))


@router.post("", response_model=TagRead, status_code=status.HTTP_201_CREATED)
def create_tag(payload: TagCreate, db: DbSession) -> TagRead:
    return tag_service.create_tag(db, payload)


@router.get("", response_model=TagList)
def list_tags(
    db: DbSession,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
) -> TagList:
    items, total = tag_service.list_tags(db, page=page, page_size=page_size)
    return TagList(items=items, total=total, page=page, page_size=page_size)


@router.get("/{tag_id}", response_model=TagRead)
def get_tag(tag_id: uuid.UUID, db: DbSession) -> TagRead:
    return tag_service.get_tag(db, tag_id)


@router.patch("/{tag_id}", response_model=TagRead)
def rename_tag(tag_id: uuid.UUID, payload: TagUpdate, db: DbSession) -> TagRead:
    return tag_service.rename_tag(db, tag_id, payload)


@router.delete("/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(tag_id: uuid.UUID, db: DbSession) -> Response:
    tag_service.delete_tag(db, tag_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@task_tags_router.get("", response_model=TaskTagsRead)
def list_task_tags(task_id: uuid.UUID, db: DbSession) -> TaskTagsRead:
    tags = tag_service.get_task_tags(db, task_id)
    return _task_tags_response(task_id, tags)


@task_tags_router.post("", response_model=TaskTagsRead)
def assign_tags(
    task_id: uuid.UUID,
    payload: TaskTagsAssign,
    db: DbSession,
) -> TaskTagsRead:
    tags = tag_service.assign_tags_to_task(db, task_id, payload.tag_ids)
    return _task_tags_response(task_id, tags)


@task_tags_router.delete("/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_tag_from_task(
    task_id: uuid.UUID,
    tag_id: uuid.UUID,
    db: DbSession,
) -> Response:
    tag_service.remove_tag_from_task(db, task_id, tag_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
