"""HTTP routes for projects and project milestones."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.project import ProjectMilestone, ProjectStatus
from app.schemas.project import (
    ProjectCreate,
    ProjectList,
    ProjectMilestoneCreate,
    ProjectMilestoneList,
    ProjectMilestoneRead,
    ProjectMilestoneUpdate,
    ProjectRead,
    ProjectSortField,
    ProjectSortOrder,
    ProjectUpdate,
)
from app.services import projects as project_service

router = APIRouter(prefix="/projects", tags=["projects"])
milestones_router = APIRouter(prefix="/projects/{project_id}/milestones", tags=["projects"])

DbSession = Annotated[Session, Depends(get_db)]


def _milestones_response(
    project_id: uuid.UUID,
    milestones: list[ProjectMilestone],
) -> ProjectMilestoneList:
    items = [ProjectMilestoneRead.model_validate(milestone) for milestone in milestones]
    return ProjectMilestoneList(project_id=project_id, items=items, total=len(items))


@router.post("", response_model=ProjectRead, status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate, db: DbSession) -> ProjectRead:
    return project_service.create_project(db, payload)


@router.get("", response_model=ProjectList)
def list_projects(
    db: DbSession,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
    search: Annotated[str | None, Query()] = None,
    status: Annotated[ProjectStatus | None, Query()] = None,
    sort_by: Annotated[ProjectSortField, Query()] = ProjectSortField.created_at,
    sort_order: Annotated[ProjectSortOrder, Query()] = ProjectSortOrder.desc,
) -> ProjectList:
    items, total = project_service.list_projects(
        db,
        page=page,
        page_size=page_size,
        search=search,
        status=status,
        sort_by=sort_by,
        sort_order=sort_order,
    )
    return ProjectList(items=items, total=total, page=page, page_size=page_size)


@router.get("/{project_id}", response_model=ProjectRead)
def get_project(project_id: uuid.UUID, db: DbSession) -> ProjectRead:
    return project_service.get_project(db, project_id)


@router.patch("/{project_id}", response_model=ProjectRead)
def update_project(project_id: uuid.UUID, payload: ProjectUpdate, db: DbSession) -> ProjectRead:
    return project_service.update_project(db, project_id, payload)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: uuid.UUID, db: DbSession) -> Response:
    project_service.delete_project(db, project_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@milestones_router.get("", response_model=ProjectMilestoneList)
def list_milestones(project_id: uuid.UUID, db: DbSession) -> ProjectMilestoneList:
    milestones = project_service.list_milestones(db, project_id)
    return _milestones_response(project_id, milestones)


@milestones_router.post(
    "",
    response_model=ProjectMilestoneRead,
    status_code=status.HTTP_201_CREATED,
)
def create_milestone(
    project_id: uuid.UUID,
    payload: ProjectMilestoneCreate,
    db: DbSession,
) -> ProjectMilestoneRead:
    return project_service.create_milestone(db, project_id, payload)


@milestones_router.patch("/{milestone_id}", response_model=ProjectMilestoneRead)
def update_milestone(
    project_id: uuid.UUID,
    milestone_id: uuid.UUID,
    payload: ProjectMilestoneUpdate,
    db: DbSession,
) -> ProjectMilestoneRead:
    return project_service.update_milestone(db, project_id, milestone_id, payload)


@milestones_router.delete("/{milestone_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_milestone(
    project_id: uuid.UUID,
    milestone_id: uuid.UUID,
    db: DbSession,
) -> Response:
    project_service.delete_milestone(db, project_id, milestone_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
