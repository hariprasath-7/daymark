"""Task business rules. Routes must not touch the session directly."""

import uuid

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models.project import Project
from app.models.schedule_block import ScheduleBlock
from app.models.tag import TaskTag
from app.models.task import Task, TaskPriority, TaskStatus
from app.schemas.task import TaskCreate, TaskSortField, TaskSortOrder, TaskUpdate

SORT_COLUMNS = {
    TaskSortField.created_at: Task.created_at,
    TaskSortField.updated_at: Task.updated_at,
    TaskSortField.due_date: Task.due_date,
    TaskSortField.priority: Task.priority,
    TaskSortField.status: Task.status,
    TaskSortField.title: Task.title,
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


def _ensure_project_exists(db: Session, project_id: uuid.UUID) -> None:
    project = db.scalar(select(Project.id).where(Project.id == project_id))
    if project is None:
        raise NotFoundError(
            f"Project {project_id} does not exist.",
            details={"project_id": str(project_id)},
        )


def create_task(db: Session, payload: TaskCreate) -> Task:
    data = payload.model_dump()
    if data["project_id"] is not None:
        _ensure_project_exists(db, data["project_id"])
    task = Task(**data)
    db.add(task)
    _commit(db)
    db.refresh(task)
    return task


def list_tasks(
    db: Session,
    *,
    page: int,
    page_size: int,
    search: str | None = None,
    status: TaskStatus | None = None,
    priority: TaskPriority | None = None,
    project_id: uuid.UUID | None = None,
    sort_by: TaskSortField = TaskSortField.created_at,
    sort_order: TaskSortOrder = TaskSortOrder.desc,
) -> tuple[list[Task], int]:
    filters = []

    term = search.strip() if search else ""
    if term:
        pattern = f"%{_escape_like(term)}%"
        filters.append(
            or_(
                Task.title.ilike(pattern, escape="\\"),
                Task.description.ilike(pattern, escape="\\"),
            )
        )

    if status is not None:
        filters.append(Task.status == status)
    if priority is not None:
        filters.append(Task.priority == priority)
    if project_id is not None:
        filters.append(Task.project_id == project_id)

    total_statement = select(func.count()).select_from(Task)
    if filters:
        total_statement = total_statement.where(*filters)
    total = db.scalar(total_statement) or 0

    column = SORT_COLUMNS[sort_by]
    ordering = column.asc() if sort_order == TaskSortOrder.asc else column.desc()
    if sort_by == TaskSortField.due_date:
        ordering = ordering.nulls_last()

    statement = select(Task)
    if filters:
        statement = statement.where(*filters)
    statement = (
        statement.order_by(ordering, Task.id.asc())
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
    data = payload.model_dump(exclude_unset=True)
    if data.get("project_id") is not None:
        _ensure_project_exists(db, data["project_id"])
    for field, value in data.items():
        setattr(task, field, value)
    _commit(db)
    db.refresh(task)
    return task


def delete_task(db: Session, task_id: uuid.UUID) -> None:
    task = get_task(db, task_id)
    db.execute(delete(TaskTag).where(TaskTag.task_id == task.id))
    db.execute(
        update(ScheduleBlock)
        .where(ScheduleBlock.task_id == task.id)
        .values(task_id=None)
        .execution_options(synchronize_session="fetch")
    )
    db.delete(task)
    _commit(db)
