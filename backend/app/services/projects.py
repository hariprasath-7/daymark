"""Project and milestone business rules.

Routes validate and serialize; all project and milestone queries and writes
live here so route handlers never touch the session directly.
"""

import uuid

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.errors import NotFoundError
from app.models.project import Project, ProjectMilestone, ProjectStatus
from app.models.task import Task
from app.schemas.project import (
    ProjectCreate,
    ProjectMilestoneCreate,
    ProjectMilestoneUpdate,
    ProjectSortField,
    ProjectSortOrder,
    ProjectUpdate,
)

SORT_COLUMNS = {
    ProjectSortField.created_at: Project.created_at,
    ProjectSortField.updated_at: Project.updated_at,
    ProjectSortField.title: Project.title,
    ProjectSortField.status: Project.status,
    ProjectSortField.deadline: Project.deadline,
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


def _project_not_found(project_id: uuid.UUID) -> NotFoundError:
    return NotFoundError(
        f"Project {project_id} does not exist.",
        details={"project_id": str(project_id)},
    )


def _load_project(db: Session, project_id: uuid.UUID) -> Project:
    """Load a project and its milestones in one eager relationship query."""
    statement = (
        select(Project)
        .options(selectinload(Project.milestones))
        .where(Project.id == project_id)
        .execution_options(populate_existing=True)
    )
    project = db.scalar(statement)
    if project is None:
        raise _project_not_found(project_id)
    return project


def _require_project(db: Session, project_id: uuid.UUID) -> None:
    exists = db.scalar(select(Project.id).where(Project.id == project_id))
    if exists is None:
        raise _project_not_found(project_id)


def create_project(db: Session, payload: ProjectCreate) -> Project:
    project = Project(**payload.model_dump())
    db.add(project)
    _commit(db)
    return _load_project(db, project.id)


def list_projects(
    db: Session,
    *,
    page: int,
    page_size: int,
    search: str | None = None,
    status: ProjectStatus | None = None,
    sort_by: ProjectSortField = ProjectSortField.created_at,
    sort_order: ProjectSortOrder = ProjectSortOrder.desc,
) -> tuple[list[Project], int]:
    filters = []

    term = search.strip() if search else ""
    if term:
        pattern = f"%{_escape_like(term)}%"
        filters.append(
            or_(
                Project.title.ilike(pattern, escape="\\"),
                Project.description.ilike(pattern, escape="\\"),
            )
        )

    if status is not None:
        filters.append(Project.status == status)

    total_statement = select(func.count()).select_from(Project)
    if filters:
        total_statement = total_statement.where(*filters)
    total = db.scalar(total_statement) or 0

    column = SORT_COLUMNS[sort_by]
    ordering = column.asc() if sort_order == ProjectSortOrder.asc else column.desc()
    if sort_by == ProjectSortField.deadline:
        ordering = ordering.nulls_last()

    statement = select(Project).options(selectinload(Project.milestones))
    if filters:
        statement = statement.where(*filters)
    statement = (
        statement.execution_options(populate_existing=True)
        .order_by(ordering, Project.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list(db.scalars(statement).unique().all()), total


def get_project(db: Session, project_id: uuid.UUID) -> Project:
    return _load_project(db, project_id)


def update_project(db: Session, project_id: uuid.UUID, payload: ProjectUpdate) -> Project:
    project = _load_project(db, project_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(project, field, value)
    _commit(db)
    return _load_project(db, project_id)


def delete_project(db: Session, project_id: uuid.UUID) -> None:
    project = _load_project(db, project_id)
    db.execute(
        update(Task)
        .where(Task.project_id == project.id)
        .values(project_id=None)
        .execution_options(synchronize_session="fetch")
    )
    db.delete(project)
    _commit(db)


def list_milestones(db: Session, project_id: uuid.UUID) -> list[ProjectMilestone]:
    _require_project(db, project_id)
    statement = (
        select(ProjectMilestone)
        .where(ProjectMilestone.project_id == project_id)
        .order_by(
            ProjectMilestone.position.asc(),
            ProjectMilestone.created_at.asc(),
            ProjectMilestone.id.asc(),
        )
        .execution_options(populate_existing=True)
    )
    return list(db.scalars(statement).all())


def _get_milestone(
    db: Session,
    project_id: uuid.UUID,
    milestone_id: uuid.UUID,
) -> ProjectMilestone:
    _require_project(db, project_id)
    statement = select(ProjectMilestone).where(
        ProjectMilestone.id == milestone_id,
        ProjectMilestone.project_id == project_id,
    )
    milestone = db.scalar(statement)
    if milestone is None:
        raise NotFoundError(
            f"Milestone {milestone_id} does not exist on project {project_id}.",
            details={"project_id": str(project_id), "milestone_id": str(milestone_id)},
        )
    return milestone


def create_milestone(
    db: Session,
    project_id: uuid.UUID,
    payload: ProjectMilestoneCreate,
) -> ProjectMilestone:
    _require_project(db, project_id)
    position = payload.position
    if position is None:
        max_position = db.scalar(
            select(func.max(ProjectMilestone.position)).where(
                ProjectMilestone.project_id == project_id
            )
        )
        position = 0 if max_position is None else max_position + 1

    milestone = ProjectMilestone(
        project_id=project_id,
        title=payload.title,
        is_completed=payload.is_completed,
        position=position,
    )
    db.add(milestone)
    _commit(db)
    db.refresh(milestone)
    return milestone


def update_milestone(
    db: Session,
    project_id: uuid.UUID,
    milestone_id: uuid.UUID,
    payload: ProjectMilestoneUpdate,
) -> ProjectMilestone:
    milestone = _get_milestone(db, project_id, milestone_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(milestone, field, value)
    _commit(db)
    db.refresh(milestone)
    return milestone


def delete_milestone(
    db: Session,
    project_id: uuid.UUID,
    milestone_id: uuid.UUID,
) -> None:
    milestone = _get_milestone(db, project_id, milestone_id)
    db.delete(milestone)
    _commit(db)
