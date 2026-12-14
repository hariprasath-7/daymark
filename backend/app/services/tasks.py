"""Task business rules. Routes must not touch the session directly."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models.task import Task
from app.schemas.task import TaskCreate, TaskUpdate


def create_task(db: Session, payload: TaskCreate) -> Task:
    task = Task(**payload.model_dump())
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


def list_tasks(db: Session, *, page: int, page_size: int) -> tuple[list[Task], int]:
    total = db.scalar(select(func.count()).select_from(Task)) or 0
    statement = (
        select(Task)
        .order_by(Task.created_at.desc(), Task.id)
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list(db.scalars(statement).all()), total


def get_task(db: Session, task_id: uuid.UUID) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise NotFoundError(f"Task {task_id} does not exist.", details={"task_id": str(task_id)})
    return task


def update_task(db: Session, task_id: uuid.UUID, payload: TaskUpdate) -> Task:
    task = get_task(db, task_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(task, field, value)
    db.commit()
    db.refresh(task)
    return task


def delete_task(db: Session, task_id: uuid.UUID) -> None:
    task = get_task(db, task_id)
    db.delete(task)
    db.commit()
