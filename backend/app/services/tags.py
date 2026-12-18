"""Tag business rules and task-tag assignment services.

Routes validate and serialize; all tag queries and association changes live
here so route handlers never touch the session directly.
"""

import uuid

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.models.tag import Tag, TaskTag, normalized_tag_key
from app.schemas.tag import TagCreate, TagUpdate
from app.services import tasks as task_service


def _commit(db: Session) -> None:
    """Commit the transaction, rolling back if the database rejects it."""
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise


def _commit_tag_change(db: Session, name: str, normalized_name: str) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(
            f"Tag '{name}' already exists.",
            details={"normalized_name": normalized_name},
        ) from exc


def _duplicate_error(normalized_name: str) -> ConflictError:
    return ConflictError(
        f"Tag '{normalized_name}' already exists.",
        details={"normalized_name": normalized_name},
    )


def create_tag(db: Session, payload: TagCreate) -> Tag:
    normalized_name = normalized_tag_key(payload.name)
    existing = db.scalar(select(Tag).where(Tag.normalized_name == normalized_name))
    if existing is not None:
        raise _duplicate_error(normalized_name)

    tag = Tag(name=payload.name, normalized_name=normalized_name)
    db.add(tag)
    _commit_tag_change(db, payload.name, normalized_name)
    db.refresh(tag)
    return tag


def list_tags(
    db: Session,
    *,
    page: int,
    page_size: int,
) -> tuple[list[Tag], int]:
    total = db.scalar(select(func.count()).select_from(Tag)) or 0
    statement = (
        select(Tag)
        .order_by(Tag.normalized_name.asc(), Tag.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list(db.scalars(statement).all()), total


def get_tag(db: Session, tag_id: uuid.UUID) -> Tag:
    tag = db.get(Tag, tag_id)
    if tag is None:
        raise NotFoundError(f"Tag {tag_id} does not exist.", details={"tag_id": str(tag_id)})
    return tag


def rename_tag(db: Session, tag_id: uuid.UUID, payload: TagUpdate) -> Tag:
    tag = get_tag(db, tag_id)
    normalized_name = normalized_tag_key(payload.name)
    existing = db.scalar(
        select(Tag).where(Tag.normalized_name == normalized_name, Tag.id != tag.id)
    )
    if existing is not None:
        raise _duplicate_error(normalized_name)

    tag.name = payload.name
    tag.normalized_name = normalized_name
    _commit_tag_change(db, payload.name, normalized_name)
    db.refresh(tag)
    return tag


def delete_tag(db: Session, tag_id: uuid.UUID) -> None:
    tag = get_tag(db, tag_id)
    db.execute(delete(TaskTag).where(TaskTag.tag_id == tag.id))
    db.delete(tag)
    _commit(db)


def get_task_tags(db: Session, task_id: uuid.UUID) -> list[Tag]:
    task = task_service.get_task(db, task_id)
    statement = (
        select(Tag)
        .join(TaskTag, TaskTag.tag_id == Tag.id)
        .where(TaskTag.task_id == task.id)
        .order_by(Tag.normalized_name.asc(), Tag.id.asc())
    )
    return list(db.scalars(statement).all())


def assign_tags_to_task(
    db: Session,
    task_id: uuid.UUID,
    tag_ids: list[uuid.UUID],
) -> list[Tag]:
    task = task_service.get_task(db, task_id)
    unique_tag_ids = list(dict.fromkeys(tag_ids))
    tags = list(db.scalars(select(Tag).where(Tag.id.in_(unique_tag_ids))).all())
    tags_by_id = {tag.id: tag for tag in tags}
    missing = [tag_id for tag_id in unique_tag_ids if tag_id not in tags_by_id]
    if missing:
        raise NotFoundError(
            f"Tag {missing[0]} does not exist.",
            details={
                "tag_id": str(missing[0]),
                "missing_tag_ids": [str(tag_id) for tag_id in missing],
            },
        )

    existing_ids = set(
        db.scalars(select(TaskTag.tag_id).where(TaskTag.task_id == task.id)).all()
    )
    added = False
    for tag_id in unique_tag_ids:
        if tag_id not in existing_ids:
            db.add(TaskTag(task_id=task.id, tag_id=tag_id))
            existing_ids.add(tag_id)
            added = True
    if added:
        _commit(db)
    return get_task_tags(db, task.id)


def remove_tag_from_task(
    db: Session,
    task_id: uuid.UUID,
    tag_id: uuid.UUID,
) -> None:
    task = task_service.get_task(db, task_id)
    tag = get_tag(db, tag_id)
    association = db.scalar(
        select(TaskTag).where(TaskTag.task_id == task.id, TaskTag.tag_id == tag.id)
    )
    if association is None:
        raise NotFoundError(
            f"Tag {tag_id} is not assigned to task {task_id}.",
            details={"task_id": str(task_id), "tag_id": str(tag_id)},
        )
    db.delete(association)
    _commit(db)
