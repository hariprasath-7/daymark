"""Projects API: CRUD, milestones, progress and migration compatibility."""

import uuid
from datetime import UTC, date, datetime
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event, func, inspect, select
from sqlalchemy.orm import Session
from tests.conftest import ApiClient

from app.core.config import settings
from app.models.project import Project, ProjectMilestone, ProjectStatus
from app.models.task import Task, TaskPriority, TaskStatus

PROJECTS = "/api/v1/projects"
BACKEND_ROOT = Path(__file__).resolve().parents[1]


def project_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "title": "FastAPI Auth Service",
        "description": "Production-style auth microservice",
        "status": "active",
        "repo_url": "https://github.com/example/fastapi-auth-service",
        "tech_stack": ["FastAPI", "Postgres"],
        "deadline": "2026-12-31",
    }
    payload.update(overrides)
    return payload


def create_project(client: ApiClient, **overrides: object) -> dict[str, object]:
    response = client.post(PROJECTS, json=project_payload(**overrides))
    assert response.status_code == 201
    return response.json()


def create_milestone(
    client: ApiClient,
    project_id: str,
    **overrides: object,
) -> dict[str, object]:
    payload: dict[str, object] = {"title": "Define scope"}
    payload.update(overrides)
    response = client.post(f"{PROJECTS}/{project_id}/milestones", json=payload)
    assert response.status_code == 201
    return response.json()


def seed_project(
    db_session: Session,
    *,
    title: str,
    description: str | None = None,
    status: ProjectStatus = ProjectStatus.planning,
    repo_url: str | None = None,
    tech_stack: list[str] | None = None,
    deadline: date | None = None,
    milestones: list[dict[str, object]] | None = None,
    created_at: datetime | None = None,
    updated_at: datetime | None = None,
    project_id: uuid.UUID | None = None,
) -> Project:
    created = created_at or datetime(2026, 1, 1, tzinfo=UTC)
    project = Project(
        id=project_id or uuid.uuid4(),
        title=title,
        description=description,
        status=status,
        repo_url=repo_url,
        tech_stack=tech_stack if tech_stack is not None else [],
        deadline=deadline,
        created_at=created,
        updated_at=updated_at or created,
    )
    for index, milestone in enumerate(milestones or []):
        milestone_created = milestone.get("created_at", created)
        project.milestones.append(
            ProjectMilestone(
                id=milestone.get("id") or uuid.uuid4(),
                title=str(milestone.get("title", f"Milestone {index}")),
                is_completed=bool(milestone.get("is_completed", False)),
                position=int(milestone.get("position", index)),
                created_at=milestone_created,
                updated_at=milestone.get("updated_at", milestone_created),
            )
        )
    db_session.add(project)
    db_session.commit()
    return project


def list_titles(response: object) -> list[str]:
    assert response.status_code == 200
    return [item["title"] for item in response.json()["items"]]


def error_body(response: object) -> dict[str, object]:
    assert response.status_code in {404, 409, 422}
    return response.json()["error"]


# --- Project CRUD and validation -------------------------------------------------


def test_create_project(client: ApiClient, db_session: Session) -> None:
    response = client.post(
        PROJECTS,
        json=project_payload(
            title="  FastAPI Auth Service  ",
            tech_stack=["  FastAPI  ", "Postgres"],
        ),
    )

    assert response.status_code == 201
    body = response.json()
    assert uuid.UUID(body["id"])
    assert body["title"] == "FastAPI Auth Service"
    assert body["description"] == "Production-style auth microservice"
    assert body["status"] == "active"
    assert body["repo_url"] == "https://github.com/example/fastapi-auth-service"
    assert body["tech_stack"] == ["FastAPI", "Postgres"]
    assert body["deadline"] == "2026-12-31"
    assert body["milestones"] == []
    assert body["milestones_total"] == 0
    assert body["milestones_completed"] == 0
    assert body["progress_percent"] == 0
    assert body["created_at"]
    assert body["updated_at"]

    db_session.expire_all()
    stored = db_session.get(Project, uuid.UUID(body["id"]))
    assert stored is not None
    assert stored.title == "FastAPI Auth Service"
    assert stored.status is ProjectStatus.active
    assert stored.tech_stack == ["FastAPI", "Postgres"]
    assert stored.deadline == date(2026, 12, 31)


def test_create_project_applies_defaults(client: ApiClient) -> None:
    response = client.post(PROJECTS, json={"title": "Inbox project"})

    assert response.status_code == 201
    body = response.json()
    assert body["title"] == "Inbox project"
    assert body["description"] is None
    assert body["status"] == "planning"
    assert body["repo_url"] is None
    assert body["tech_stack"] == []
    assert body["deadline"] is None
    assert body["milestones_total"] == 0
    assert body["milestones_completed"] == 0
    assert body["progress_percent"] == 0


def test_create_project_accepts_http_and_https_repo_urls(client: ApiClient) -> None:
    http_project = create_project(client, title="HTTP", repo_url=" http://example.com/repo ")
    https_project = create_project(client, title="HTTPS", repo_url="https://example.com/repo")

    assert http_project["repo_url"] == "http://example.com/repo"
    assert https_project["repo_url"] == "https://example.com/repo"


def test_create_project_treats_blank_repo_url_as_none(client: ApiClient) -> None:
    project = create_project(client, repo_url="   ")

    assert project["repo_url"] is None


@pytest.mark.parametrize(
    "repo_url",
    [
        "ftp://example.com/repo",
        "javascript:alert(1)",
        "example.com/repo",
        "http://",
        "https://exa mple.com/repo",
    ],
)
def test_create_project_rejects_invalid_repo_url(client: ApiClient, repo_url: str) -> None:
    response = client.post(PROJECTS, json={"title": "Bad URL", "repo_url": repo_url})

    assert response.status_code == 422
    error = error_body(response)
    assert error["code"] == "validation_error"
    assert error["details"]["errors"]


def test_create_project_rejects_missing_title(client: ApiClient) -> None:
    response = client.post(PROJECTS, json={"description": "no title"})

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


@pytest.mark.parametrize("title", ["", "   ", "\t\n", "x" * 201])
def test_create_project_rejects_invalid_titles(client: ApiClient, title: str) -> None:
    response = client.post(PROJECTS, json={"title": title})

    assert response.status_code == 422
    assert error_body(response)["details"]["errors"]


def test_create_project_accepts_maximum_title_and_description(client: ApiClient) -> None:
    title = "x" * 200
    description = "d" * 2000

    response = client.post(PROJECTS, json={"title": title, "description": description})

    assert response.status_code == 201
    assert response.json()["title"] == title
    assert response.json()["description"] == description


def test_create_project_rejects_overlong_description(client: ApiClient) -> None:
    response = client.post(PROJECTS, json={"title": "Long", "description": "d" * 2001})

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


def test_create_project_rejects_overlong_repo_url(client: ApiClient) -> None:
    response = client.post(
        PROJECTS,
        json={"title": "Long URL", "repo_url": "https://example.com/" + "a" * 500},
    )

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


def test_create_project_rejects_unknown_status(client: ApiClient) -> None:
    response = client.post(PROJECTS, json={"title": "x", "status": "archived"})

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


@pytest.mark.parametrize(
    "tech_stack",
    [
        ["FastAPI", "   "],
        ["FastAPI", "x" * 51],
        ["stack"] * 31,
        "FastAPI",
        None,
    ],
)
def test_create_project_rejects_invalid_tech_stack(
    client: ApiClient, tech_stack: object
) -> None:
    response = client.post(PROJECTS, json={"title": "Stack", "tech_stack": tech_stack})

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


def test_create_project_accepts_maximum_tech_stack(client: ApiClient) -> None:
    stack = [f"stack-{index}" for index in range(30)]

    response = client.post(PROJECTS, json={"title": "Stacked", "tech_stack": stack})

    assert response.status_code == 201
    assert response.json()["tech_stack"] == stack


def test_get_project(client: ApiClient) -> None:
    created = create_project(client)

    response = client.get(f"{PROJECTS}/{created['id']}")

    assert response.status_code == 200
    assert response.json() == created


def test_get_missing_project_returns_404_envelope(client: ApiClient) -> None:
    missing_id = uuid.uuid4()

    response = client.get(f"{PROJECTS}/{missing_id}")

    assert response.status_code == 404
    error = error_body(response)
    assert error["code"] == "not_found"
    assert error["details"]["project_id"] == str(missing_id)


def test_get_invalid_project_id_returns_validation_error(client: ApiClient) -> None:
    response = client.get(f"{PROJECTS}/not-a-uuid")

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


def test_update_project_changes_only_given_fields(client: ApiClient) -> None:
    created = create_project(client)

    response = client.patch(
        f"{PROJECTS}/{created['id']}",
        json={
            "title": "  Renamed project  ",
            "description": "Updated description",
            "status": "shipped",
            "deadline": "2027-01-15",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "Renamed project"
    assert body["description"] == "Updated description"
    assert body["status"] == "shipped"
    assert body["deadline"] == "2027-01-15"
    assert body["repo_url"] == created["repo_url"]
    assert body["tech_stack"] == created["tech_stack"]
    assert body["created_at"] == created["created_at"]
    assert body["updated_at"] >= created["updated_at"]
    assert client.get(f"{PROJECTS}/{created['id']}").json() == body


def test_update_project_can_clear_optional_fields(client: ApiClient) -> None:
    created = create_project(client)

    response = client.patch(
        f"{PROJECTS}/{created['id']}",
        json={"description": None, "repo_url": None, "deadline": None},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["description"] is None
    assert body["repo_url"] is None
    assert body["deadline"] is None
    assert body["title"] == created["title"]


def test_update_project_can_replace_tech_stack(client: ApiClient) -> None:
    created = create_project(client)

    response = client.patch(
        f"{PROJECTS}/{created['id']}",
        json={"tech_stack": []},
    )

    assert response.status_code == 200
    assert response.json()["tech_stack"] == []

    replaced = client.patch(
        f"{PROJECTS}/{created['id']}", json={"tech_stack": ["Go", "Redis"]}
    )
    assert replaced.status_code == 200
    assert replaced.json()["tech_stack"] == ["Go", "Redis"]


@pytest.mark.parametrize("field", ["title", "status", "tech_stack"])
def test_update_project_rejects_null_required_fields(client: ApiClient, field: str) -> None:
    created = create_project(client)

    response = client.patch(f"{PROJECTS}/{created['id']}", json={field: None})

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


@pytest.mark.parametrize(
    "payload",
    [
        {"title": "   "},
        {"title": "x" * 201},
        {"status": "archived"},
        {"description": "d" * 2001},
        {"repo_url": "ftp://example.com/repo"},
        {"tech_stack": ["  "]},
        {"deadline": "not-a-date"},
    ],
)
def test_update_project_rejects_invalid_values(
    client: ApiClient, payload: dict[str, object]
) -> None:
    created = create_project(client)

    response = client.patch(f"{PROJECTS}/{created['id']}", json=payload)

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


def test_update_project_with_no_fields_leaves_project_unchanged(client: ApiClient) -> None:
    created = create_project(client)

    response = client.patch(f"{PROJECTS}/{created['id']}", json={})

    assert response.status_code == 200
    body = response.json()
    assert body["title"] == created["title"]
    assert body["description"] == created["description"]
    assert body["status"] == created["status"]
    assert body["tech_stack"] == created["tech_stack"]


def test_update_missing_project_returns_404(client: ApiClient) -> None:
    missing_id = uuid.uuid4()

    response = client.patch(f"{PROJECTS}/{missing_id}", json={"title": "New title"})

    assert response.status_code == 404
    assert error_body(response)["details"]["project_id"] == str(missing_id)


def test_delete_project_cascades_milestones(client: ApiClient, db_session: Session) -> None:
    project = create_project(client, title="Delete me")
    create_milestone(client, str(project["id"]), title="First")
    create_milestone(client, str(project["id"]), title="Second")
    other = create_project(client, title="Keep me")
    create_milestone(client, str(other["id"]), title="Keep milestone")

    response = client.delete(f"{PROJECTS}/{project['id']}")

    assert response.status_code == 204
    assert response.content == b""
    assert client.get(f"{PROJECTS}/{project['id']}").status_code == 404
    assert client.get(f"{PROJECTS}/{project['id']}/milestones").status_code == 404

    db_session.expire_all()
    deleted_id = uuid.UUID(str(project["id"]))
    assert db_session.get(Project, deleted_id) is None
    remaining_milestones = db_session.scalar(
        select(func.count())
        .select_from(ProjectMilestone)
        .where(ProjectMilestone.project_id == deleted_id)
    )
    assert remaining_milestones == 0
    assert client.get(f"{PROJECTS}/{other['id']}").status_code == 200
    other_milestones = client.get(f"{PROJECTS}/{other['id']}/milestones").json()
    assert other_milestones["total"] == 1
    assert other_milestones["items"][0]["title"] == "Keep milestone"


def test_delete_missing_project_returns_404(client: ApiClient) -> None:
    missing_id = uuid.uuid4()

    response = client.delete(f"{PROJECTS}/{missing_id}")

    assert response.status_code == 404
    assert error_body(response)["details"]["project_id"] == str(missing_id)


# --- Project listing: search, filtering, sorting and pagination -----------------


def test_list_projects_paginates(client: ApiClient) -> None:
    for title in ["Alpha", "Bravo", "Charlie"]:
        create_project(client, title=title)

    default_response = client.get(PROJECTS)
    assert default_response.status_code == 200
    default_body = default_response.json()
    assert default_body["total"] == 3
    assert default_body["page"] == 1
    assert default_body["page_size"] == 25
    assert len(default_body["items"]) == 3

    first_page = client.get(PROJECTS, params={"page": 1, "page_size": 2})
    second_page = client.get(PROJECTS, params={"page": 2, "page_size": 2})
    assert first_page.status_code == 200
    assert first_page.json()["total"] == 3
    assert len(first_page.json()["items"]) == 2
    assert second_page.json()["total"] == 3
    assert len(second_page.json()["items"]) == 1

    beyond = client.get(PROJECTS, params={"page": 5, "page_size": 2})
    assert beyond.status_code == 200
    assert beyond.json()["items"] == []
    assert beyond.json()["total"] == 3


def test_list_projects_rejects_invalid_pagination(client: ApiClient) -> None:
    assert client.get(PROJECTS, params={"page": 0}).status_code == 422
    assert client.get(PROJECTS, params={"page_size": 0}).status_code == 422
    assert client.get(PROJECTS, params={"page_size": 101}).status_code == 422
    assert client.get(PROJECTS, params={"page": "abc"}).status_code == 422


def test_search_matches_title_and_description(client: ApiClient, db_session: Session) -> None:
    seed_project(db_session, title="Auth service", description="Tokens and sessions")
    seed_project(db_session, title="Snip", description="URL shortener auth")
    seed_project(db_session, title="Other", description="Unrelated")

    by_title = client.get(PROJECTS, params={"search": "AUTH"})
    by_description = client.get(PROJECTS, params={"search": "shortener"})

    assert set(list_titles(by_title)) == {"Auth service", "Snip"}
    assert list_titles(by_description) == ["Snip"]


def test_search_handles_null_descriptions(client: ApiClient, db_session: Session) -> None:
    seed_project(db_session, title="Findable null", description=None)
    seed_project(db_session, title="Hidden", description="migration notes")

    by_title = client.get(PROJECTS, params={"search": "Findable"})
    by_description = client.get(PROJECTS, params={"search": "migration"})

    assert list_titles(by_title) == ["Findable null"]
    assert list_titles(by_description) == ["Hidden"]


def test_search_trims_and_ignores_blank_values(client: ApiClient, db_session: Session) -> None:
    seed_project(db_session, title="First")
    seed_project(db_session, title="Second")

    baseline = list_titles(client.get(PROJECTS))
    assert list_titles(client.get(PROJECTS, params={"search": "   "})) == baseline
    assert list_titles(client.get(PROJECTS, params={"search": "  First  "})) == ["First"]


def test_search_escapes_like_wildcards(client: ApiClient, db_session: Session) -> None:
    seed_project(db_session, title="100% complete")
    seed_project(db_session, title="1000 complete")

    response = client.get(PROJECTS, params={"search": "100%"})

    assert list_titles(response) == ["100% complete"]


def test_search_treats_suspicious_input_as_text(
    client: ApiClient, db_session: Session
) -> None:
    seed_project(db_session, title="Safe project")

    injection = client.get(PROJECTS, params={"search": "%' OR 1=1 --"})

    assert injection.status_code == 200
    assert injection.json()["total"] == 0
    assert list_titles(client.get(PROJECTS)) == ["Safe project"]


@pytest.mark.parametrize(
    ("status", "expected"),
    [
        ("planning", "Planning project"),
        ("active", "Active project"),
        ("shipped", "Shipped project"),
    ],
)
def test_filter_by_status(
    client: ApiClient, db_session: Session, status: str, expected: str
) -> None:
    seed_project(db_session, title="Planning project", status=ProjectStatus.planning)
    seed_project(db_session, title="Active project", status=ProjectStatus.active)
    seed_project(db_session, title="Shipped project", status=ProjectStatus.shipped)

    response = client.get(PROJECTS, params={"status": status})

    assert list_titles(response) == [expected]
    assert response.json()["total"] == 1


def test_combine_search_and_status_filters(client: ApiClient, db_session: Session) -> None:
    seed_project(
        db_session,
        title="Active auth",
        description="Token service",
        status=ProjectStatus.active,
    )
    seed_project(
        db_session,
        title="Shipped auth",
        description="Old service",
        status=ProjectStatus.shipped,
    )
    seed_project(
        db_session,
        title="Active blog",
        description="Personal site",
        status=ProjectStatus.active,
    )

    response = client.get(PROJECTS, params={"search": "auth", "status": "active"})

    assert list_titles(response) == ["Active auth"]
    assert response.json()["total"] == 1


def test_rejects_invalid_status_filter(client: ApiClient) -> None:
    response = client.get(PROJECTS, params={"status": "archived"})

    assert response.status_code == 422
    error = error_body(response)
    assert error["code"] == "validation_error"
    assert error["details"]["errors"]


@pytest.mark.parametrize(
    ("sort_order", "expected"),
    [
        ("asc", ["Alpha", "Bravo", "Charlie"]),
        ("desc", ["Charlie", "Bravo", "Alpha"]),
    ],
)
def test_sort_by_title(
    client: ApiClient, db_session: Session, sort_order: str, expected: list[str]
) -> None:
    seed_project(db_session, title="Bravo")
    seed_project(db_session, title="Alpha")
    seed_project(db_session, title="Charlie")

    response = client.get(PROJECTS, params={"sort_by": "title", "sort_order": sort_order})

    assert list_titles(response) == expected


def test_default_sort_is_created_at_desc_with_id_tiebreak(
    client: ApiClient, db_session: Session
) -> None:
    old = datetime(2026, 1, 1, tzinfo=UTC)
    new = datetime(2026, 1, 2, tzinfo=UTC)
    second = seed_project(
        db_session, title="Newer second id", created_at=new, project_id=uuid.UUID(int=2)
    )
    first = seed_project(
        db_session, title="Newer first id", created_at=new, project_id=uuid.UUID(int=1)
    )
    older = seed_project(
        db_session, title="Older", created_at=old, project_id=uuid.UUID(int=3)
    )

    default_response = client.get(PROJECTS)
    explicit_desc = client.get(PROJECTS, params={"sort_by": "created_at", "sort_order": "desc"})
    explicit_asc = client.get(PROJECTS, params={"sort_by": "created_at", "sort_order": "asc"})

    assert list_titles(default_response) == ["Newer first id", "Newer second id", "Older"]
    assert list_titles(explicit_desc) == list_titles(default_response)
    assert list_titles(explicit_asc) == ["Older", "Newer first id", "Newer second id"]
    assert [item["id"] for item in default_response.json()["items"]] == [
        str(first.id),
        str(second.id),
        str(older.id),
    ]


def test_sort_by_updated_at(client: ApiClient, db_session: Session) -> None:
    created = datetime(2026, 1, 1, tzinfo=UTC)
    seed_project(
        db_session,
        title="Middle updated",
        created_at=created,
        updated_at=datetime(2026, 1, 2, tzinfo=UTC),
    )
    seed_project(
        db_session,
        title="Newest updated",
        created_at=created,
        updated_at=datetime(2026, 1, 3, tzinfo=UTC),
    )
    seed_project(
        db_session,
        title="Oldest updated",
        created_at=created,
        updated_at=datetime(2026, 1, 1, tzinfo=UTC),
    )

    asc = client.get(PROJECTS, params={"sort_by": "updated_at", "sort_order": "asc"})
    desc = client.get(PROJECTS, params={"sort_by": "updated_at", "sort_order": "desc"})

    assert list_titles(asc) == ["Oldest updated", "Middle updated", "Newest updated"]
    assert list_titles(desc) == ["Newest updated", "Middle updated", "Oldest updated"]


@pytest.mark.parametrize(
    ("sort_order", "expected"),
    [
        ("asc", ["active", "planning", "shipped"]),
        ("desc", ["shipped", "planning", "active"]),
    ],
)
def test_sort_by_status(
    client: ApiClient, db_session: Session, sort_order: str, expected: list[str]
) -> None:
    seed_project(db_session, title="Planning", status=ProjectStatus.planning)
    seed_project(db_session, title="Active", status=ProjectStatus.active)
    seed_project(db_session, title="Shipped", status=ProjectStatus.shipped)

    response = client.get(PROJECTS, params={"sort_by": "status", "sort_order": sort_order})

    assert [item["status"] for item in response.json()["items"]] == expected


def test_sort_by_deadline_places_nulls_last(
    client: ApiClient, db_session: Session
) -> None:
    seed_project(db_session, title="Due two", deadline=date(2026, 2, 1))
    seed_project(db_session, title="No deadline", deadline=None)
    seed_project(db_session, title="Due one", deadline=date(2026, 1, 1))

    asc = client.get(PROJECTS, params={"sort_by": "deadline", "sort_order": "asc"})
    desc = client.get(PROJECTS, params={"sort_by": "deadline", "sort_order": "desc"})

    assert list_titles(asc) == ["Due one", "Due two", "No deadline"]
    assert list_titles(desc) == ["Due two", "Due one", "No deadline"]


def test_rejects_invalid_sort_field_and_order(client: ApiClient) -> None:
    invalid_field = client.get(PROJECTS, params={"sort_by": "description"})
    invalid_order = client.get(PROJECTS, params={"sort_order": "sideways"})

    assert invalid_field.status_code == 422
    assert error_body(invalid_field)["code"] == "validation_error"
    assert any(
        item["loc"][-1] == "sort_by"
        for item in error_body(invalid_field)["details"]["errors"]
    )
    assert invalid_order.status_code == 422
    assert error_body(invalid_order)["code"] == "validation_error"


def test_list_projects_avoids_n_plus_one_queries(
    client: ApiClient, db_session: Session
) -> None:
    for index in range(4):
        seed_project(
            db_session,
            title=f"Project {index}",
            milestones=[
                {"title": f"Milestone {index}-a", "position": 0},
                {"title": f"Milestone {index}-b", "position": 1, "is_completed": True},
            ],
        )

    statements: list[str] = []

    def capture_selects(
        _conn: object,
        _cursor: object,
        statement: str,
        _parameters: object,
        _context: object,
        _executemany: bool,
    ) -> None:
        if statement.lstrip().upper().startswith("SELECT"):
            statements.append(statement)

    engine = db_session.get_bind()
    event.listen(engine, "before_cursor_execute", capture_selects)
    try:
        response = client.get(PROJECTS)
    finally:
        event.remove(engine, "before_cursor_execute", capture_selects)

    assert response.status_code == 200
    assert response.json()["total"] == 4
    assert all(item["milestones_total"] == 2 for item in response.json()["items"])
    # Count query + projects query + one batched milestone query.
    assert len(statements) == 3


# --- Milestones ----------------------------------------------------------------


def test_create_milestones_defaults_and_auto_position(client: ApiClient) -> None:
    project = create_project(client)

    first = create_milestone(client, str(project["id"]), title="  Define scope  ")
    second = create_milestone(
        client, str(project["id"]), title="Token rotation", is_completed=True
    )
    third = create_milestone(client, str(project["id"]), title="Ship", position=10)

    assert first["title"] == "Define scope"
    assert first["project_id"] == project["id"]
    assert first["is_completed"] is False
    assert first["position"] == 0
    assert uuid.UUID(str(first["id"]))
    assert first["created_at"]
    assert first["updated_at"]
    assert second["position"] == 1
    assert second["is_completed"] is True
    assert third["position"] == 10


def test_create_milestone_appends_after_explicit_maximum_position(client: ApiClient) -> None:
    project = create_project(client)

    create_milestone(client, str(project["id"]), title="Explicit", position=5)
    appended = create_milestone(client, str(project["id"]), title="Appended")

    assert appended["position"] == 6


@pytest.mark.parametrize("field", ["title", "is_completed", "position"])
def test_update_milestone_rejects_null_required_fields(client: ApiClient, field: str) -> None:
    project = create_project(client)
    milestone = create_milestone(client, str(project["id"]))

    response = client.patch(
        f"{PROJECTS}/{project['id']}/milestones/{milestone['id']}",
        json={field: None},
    )

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


@pytest.mark.parametrize(
    "payload",
    [
        {"title": "   "},
        {"title": "x" * 201},
        {"position": -1},
        {"is_completed": "maybe"},
    ],
)
def test_create_milestone_rejects_invalid_values(
    client: ApiClient, payload: dict[str, object]
) -> None:
    project = create_project(client)

    response = client.post(f"{PROJECTS}/{project['id']}/milestones", json=payload)

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


def test_create_milestone_missing_project_returns_404(client: ApiClient) -> None:
    missing_id = uuid.uuid4()

    response = client.post(f"{PROJECTS}/{missing_id}/milestones", json={"title": "First"})

    assert response.status_code == 404
    assert error_body(response)["details"]["project_id"] == str(missing_id)


def test_list_milestones_returns_ordered_items(client: ApiClient, db_session: Session) -> None:
    same_time = datetime(2026, 1, 1, tzinfo=UTC)
    project = seed_project(
        db_session,
        title="Ordered milestones",
        milestones=[
            {"title": "Third", "position": 2, "created_at": same_time},
            {"title": "First", "position": 0, "created_at": same_time},
            {
                "title": "Second later id",
                "position": 1,
                "created_at": datetime(2026, 1, 2, tzinfo=UTC),
                "id": uuid.UUID(int=2),
            },
            {
                "title": "Second earlier id",
                "position": 1,
                "created_at": datetime(2026, 1, 2, tzinfo=UTC),
                "id": uuid.UUID(int=1),
            },
        ],
    )

    response = client.get(f"{PROJECTS}/{project.id}/milestones")

    assert response.status_code == 200
    body = response.json()
    assert body["project_id"] == str(project.id)
    assert body["total"] == 4
    assert [item["title"] for item in body["items"]] == [
        "First",
        "Second earlier id",
        "Second later id",
        "Third",
    ]


def test_list_milestones_missing_project_returns_404(client: ApiClient) -> None:
    missing_id = uuid.uuid4()

    response = client.get(f"{PROJECTS}/{missing_id}/milestones")

    assert response.status_code == 404
    assert error_body(response)["details"]["project_id"] == str(missing_id)


def test_update_milestone_partial_fields(client: ApiClient) -> None:
    project = create_project(client)
    milestone = create_milestone(client, str(project["id"]), title="Old title")

    response = client.patch(
        f"{PROJECTS}/{project['id']}/milestones/{milestone['id']}",
        json={"title": "  New title  ", "is_completed": True, "position": 4},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "New title"
    assert body["is_completed"] is True
    assert body["position"] == 4
    assert body["created_at"] == milestone["created_at"]
    assert body["updated_at"] >= milestone["updated_at"]

    partial = client.patch(
        f"{PROJECTS}/{project['id']}/milestones/{milestone['id']}",
        json={"is_completed": False},
    )
    assert partial.status_code == 200
    assert partial.json()["title"] == "New title"
    assert partial.json()["position"] == 4
    assert partial.json()["is_completed"] is False

    empty = client.patch(f"{PROJECTS}/{project['id']}/milestones/{milestone['id']}", json={})
    assert empty.status_code == 200
    assert empty.json()["title"] == "New title"


def test_milestone_ownership_is_enforced(client: ApiClient) -> None:
    first_project = create_project(client, title="First")
    second_project = create_project(client, title="Second")
    milestone = create_milestone(client, str(first_project["id"]), title="Owned by first")

    patch_response = client.patch(
        f"{PROJECTS}/{second_project['id']}/milestones/{milestone['id']}",
        json={"title": "Hijacked", "is_completed": True},
    )
    delete_response = client.delete(
        f"{PROJECTS}/{second_project['id']}/milestones/{milestone['id']}"
    )

    for response in (patch_response, delete_response):
        assert response.status_code == 404
        error = error_body(response)
        assert error["code"] == "not_found"
        assert error["details"] == {
            "project_id": second_project["id"],
            "milestone_id": milestone["id"],
        }

    first_list = client.get(f"{PROJECTS}/{first_project['id']}/milestones").json()
    assert first_list["total"] == 1
    assert first_list["items"][0]["title"] == "Owned by first"
    assert first_list["items"][0]["is_completed"] is False
    assert client.get(f"{PROJECTS}/{second_project['id']}/milestones").json()["items"] == []


def test_milestone_missing_or_invalid_ids_return_errors(client: ApiClient) -> None:
    project = create_project(client)
    random_milestone = uuid.uuid4()

    missing_project = client.patch(
        f"{PROJECTS}/{uuid.uuid4()}/milestones/{random_milestone}", json={"title": "x"}
    )
    missing_milestone = client.patch(
        f"{PROJECTS}/{project['id']}/milestones/{random_milestone}", json={"title": "x"}
    )
    missing_delete = client.delete(
        f"{PROJECTS}/{project['id']}/milestones/{random_milestone}"
    )
    invalid_id = client.patch(
        f"{PROJECTS}/{project['id']}/milestones/not-a-uuid", json={"title": "x"}
    )

    assert missing_project.status_code == 404
    assert error_body(missing_project)["details"]["project_id"]
    assert missing_milestone.status_code == 404
    assert error_body(missing_milestone)["details"]["milestone_id"] == str(random_milestone)
    assert missing_delete.status_code == 404
    assert invalid_id.status_code == 422
    assert error_body(invalid_id)["code"] == "validation_error"


def test_delete_milestone(client: ApiClient) -> None:
    project = create_project(client)
    milestone = create_milestone(client, str(project["id"]), title="Delete me")
    other = create_milestone(client, str(project["id"]), title="Keep me")

    response = client.delete(
        f"{PROJECTS}/{project['id']}/milestones/{milestone['id']}"
    )

    assert response.status_code == 204
    assert response.content == b""
    remaining = client.get(f"{PROJECTS}/{project['id']}/milestones").json()
    assert remaining["total"] == 1
    assert remaining["items"][0]["id"] == other["id"]


# --- Computed progress and counts ----------------------------------------------


def test_progress_updates_as_milestones_change(client: ApiClient) -> None:
    project = create_project(client)
    project_id = str(project["id"])

    empty = client.get(f"{PROJECTS}/{project_id}").json()
    assert empty["milestones_total"] == 0
    assert empty["milestones_completed"] == 0
    assert empty["progress_percent"] == 0

    first = create_milestone(client, project_id, title="First")
    create_milestone(client, project_id, title="Second")
    create_milestone(client, project_id, title="Third")

    unchanged = client.get(f"{PROJECTS}/{project_id}").json()
    assert unchanged["milestones_total"] == 3
    assert unchanged["milestones_completed"] == 0
    assert unchanged["progress_percent"] == 0

    client.patch(
        f"{PROJECTS}/{project_id}/milestones/{first['id']}", json={"is_completed": True}
    )
    one_done = client.get(f"{PROJECTS}/{project_id}").json()
    assert one_done["milestones_total"] == 3
    assert one_done["milestones_completed"] == 1
    assert one_done["progress_percent"] == 33
    assert [item["title"] for item in one_done["milestones"]] == [
        "First",
        "Second",
        "Third",
    ]

    listed = client.get(PROJECTS).json()["items"][0]
    assert listed["milestones_completed"] == 1
    assert listed["progress_percent"] == 33

    for milestone in one_done["milestones"][1:]:
        client.patch(
            f"{PROJECTS}/{project_id}/milestones/{milestone['id']}",
            json={"is_completed": True},
        )

    complete = client.get(f"{PROJECTS}/{project_id}").json()
    assert complete["milestones_completed"] == 3
    assert complete["progress_percent"] == 100


def test_progress_rounds_half_up(client: ApiClient, db_session: Session) -> None:
    milestones = [
        {"title": f"Milestone {index}", "position": index, "is_completed": index == 0}
        for index in range(8)
    ]
    project = seed_project(db_session, title="Rounding", milestones=milestones)

    response = client.get(f"{PROJECTS}/{project.id}")

    assert response.status_code == 200
    body = response.json()
    assert body["milestones_total"] == 8
    assert body["milestones_completed"] == 1
    assert body["progress_percent"] == 13


def test_progress_reflects_milestone_deletion(client: ApiClient) -> None:
    project = create_project(client)
    project_id = str(project["id"])
    first = create_milestone(client, project_id, title="Done", is_completed=True)
    create_milestone(client, project_id, title="Todo")

    assert client.get(f"{PROJECTS}/{project_id}").json()["progress_percent"] == 50

    client.delete(f"{PROJECTS}/{project_id}/milestones/{first['id']}")

    body = client.get(f"{PROJECTS}/{project_id}").json()
    assert body["milestones_total"] == 1
    assert body["milestones_completed"] == 0
    assert body["progress_percent"] == 0


# --- Migration compatibility ----------------------------------------------------


def test_migration_upgrade_downgrade_is_isolated_and_compatible(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "projects-migration.db"
    database_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setattr(settings, "database_url", database_url)

    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))

    command.upgrade(config, "head")

    engine = create_engine(database_url)
    preserved_id = uuid.uuid4()
    timestamp = datetime(2026, 12, 18, 10, 0, tzinfo=UTC)
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert {"tasks", "tags", "task_tags", "projects", "project_milestones"} <= tables

        task_columns = {column["name"]: column for column in inspector.get_columns("tasks")}
        assert "project_id" in task_columns
        assert task_columns["project_id"]["nullable"] is True
        task_foreign_keys = inspector.get_foreign_keys("tasks")
        project_fk = next(
            foreign_key
            for foreign_key in task_foreign_keys
            if foreign_key["constrained_columns"] == ["project_id"]
        )
        assert project_fk["referred_table"] == "projects"
        assert project_fk["options"].get("ondelete") == "SET NULL"
        assert any(
            index["name"] == "ix_tasks_project_id"
            and index["column_names"] == ["project_id"]
            for index in inspector.get_indexes("tasks")
        )
        task_checks = inspector.get_check_constraints("tasks")
        assert any(
            "todo" in constraint["sqltext"] and "done" in constraint["sqltext"]
            for constraint in task_checks
        )
        assert any(
            "low" in constraint["sqltext"] and "high" in constraint["sqltext"]
            for constraint in task_checks
        )

        with engine.begin() as connection:
            connection.execute(
                Task.__table__.insert().values(
                    id=preserved_id,
                    title="Preserved task",
                    description="Must survive migrations",
                    status=TaskStatus.todo,
                    priority=TaskPriority.medium,
                    due_date=None,
                    due_time=None,
                    project_id=None,
                    created_at=timestamp,
                    updated_at=timestamp,
                )
            )

        project_columns = {column["name"]: column for column in inspector.get_columns("projects")}
        assert set(project_columns) == {
            "id",
            "title",
            "description",
            "status",
            "repo_url",
            "tech_stack",
            "deadline",
            "created_at",
            "updated_at",
        }
        assert project_columns["title"]["type"].length == 200
        assert project_columns["title"]["nullable"] is False
        assert project_columns["description"]["nullable"] is True
        assert project_columns["repo_url"]["type"].length == 500
        assert project_columns["tech_stack"]["nullable"] is False
        assert project_columns["deadline"]["nullable"] is True
        assert project_columns["created_at"]["nullable"] is False
        assert project_columns["updated_at"]["nullable"] is False
        assert inspector.get_pk_constraint("projects")["constrained_columns"] == ["id"]
        check_constraints = inspector.get_check_constraints("projects")
        assert any(
            "planning" in constraint["sqltext"] and "shipped" in constraint["sqltext"]
            for constraint in check_constraints
        )

        milestone_columns = {
            column["name"]: column
            for column in inspector.get_columns("project_milestones")
        }
        assert set(milestone_columns) == {
            "id",
            "project_id",
            "title",
            "is_completed",
            "position",
            "created_at",
            "updated_at",
        }
        assert milestone_columns["project_id"]["nullable"] is False
        assert milestone_columns["title"]["type"].length == 200
        assert milestone_columns["is_completed"]["nullable"] is False
        assert milestone_columns["position"]["nullable"] is False
        assert inspector.get_pk_constraint("project_milestones")["constrained_columns"] == [
            "id"
        ]
        foreign_keys = inspector.get_foreign_keys("project_milestones")
        assert len(foreign_keys) == 1
        assert foreign_keys[0]["constrained_columns"] == ["project_id"]
        assert foreign_keys[0]["referred_table"] == "projects"
        assert foreign_keys[0]["options"].get("ondelete") == "CASCADE"
        assert any(
            index["name"] == "ix_project_milestones_project_id"
            and index["column_names"] == ["project_id"]
            for index in inspector.get_indexes("project_milestones")
        )
    finally:
        engine.dispose()

    command.downgrade(config, "a1c4e7f29b30")
    engine = create_engine(database_url)
    try:
        inspector = inspect(engine)
        task_columns = {column["name"] for column in inspector.get_columns("tasks")}
        assert "project_id" not in task_columns
        assert not any(
            index["name"] == "ix_tasks_project_id" for index in inspector.get_indexes("tasks")
        )
        tables_after_downgrade = set(inspector.get_table_names())
        assert {"tasks", "tags", "task_tags", "projects", "project_milestones"} <= (
            tables_after_downgrade
        )
        with engine.connect() as connection:
            preserved = connection.execute(
                select(Task.__table__.c.title).where(Task.__table__.c.id == preserved_id)
            ).scalar_one()
        assert preserved == "Preserved task"
    finally:
        engine.dispose()

    command.upgrade(config, "head")
    engine = create_engine(database_url)
    try:
        with engine.connect() as connection:
            preserved_row = connection.execute(
                select(Task.__table__).where(Task.__table__.c.id == preserved_id)
            ).one()
        assert preserved_row.title == "Preserved task"
        assert preserved_row.project_id is None
    finally:
        engine.dispose()

    command.downgrade(config, "7b1c9d5e2a4f")
    engine = create_engine(database_url)
    try:
        inspector = inspect(engine)
        tables_after_downgrade = set(inspector.get_table_names())
        assert "projects" not in tables_after_downgrade
        assert "project_milestones" not in tables_after_downgrade
        assert {"tasks", "tags", "task_tags"} <= tables_after_downgrade
        with engine.connect() as connection:
            preserved = connection.execute(
                select(Task.__table__.c.title).where(Task.__table__.c.id == preserved_id)
            ).scalar_one()
        assert preserved == "Preserved task"
    finally:
        engine.dispose()

    command.upgrade(config, "head")
    engine = create_engine(database_url)
    try:
        inspector = inspect(engine)
        assert {"projects", "project_milestones"} <= set(inspector.get_table_names())
        assert any(
            column["name"] == "project_id" for column in inspector.get_columns("tasks")
        )
        assert any(
            foreign_key["constrained_columns"] == ["project_id"]
            and foreign_key["referred_table"] == "projects"
            and foreign_key["options"].get("ondelete") == "SET NULL"
            for foreign_key in inspector.get_foreign_keys("tasks")
        )
        assert any(
            index["name"] == "ix_tasks_project_id"
            and index["column_names"] == ["project_id"]
            for index in inspector.get_indexes("tasks")
        )
        restored_checks = inspector.get_check_constraints("tasks")
        assert any(
            "todo" in constraint["sqltext"] and "done" in constraint["sqltext"]
            for constraint in restored_checks
        )
        assert any(
            "low" in constraint["sqltext"] and "high" in constraint["sqltext"]
            for constraint in restored_checks
        )
        with engine.connect() as connection:
            preserved = connection.execute(
                select(Task.__table__.c.title).where(Task.__table__.c.id == preserved_id)
            ).scalar_one()
        assert preserved == "Preserved task"
    finally:
        engine.dispose()
