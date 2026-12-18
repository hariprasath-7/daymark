"""Task-project integration: assignment, filtering, clearing and project deletion."""

import uuid

from sqlalchemy.orm import Session
from tests.conftest import ApiClient

from app.models.task import Task

TASKS = "/api/v1/tasks"
PROJECTS = "/api/v1/projects"
TAGS = "/api/v1/tags"


def create_project(client: ApiClient, title: str = "Auth service") -> dict[str, object]:
    response = client.post(PROJECTS, json={"title": title})
    assert response.status_code == 201
    return response.json()


def create_task(client: ApiClient, **overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {"title": "Linked task"}
    payload.update(overrides)
    response = client.post(TASKS, json=payload)
    assert response.status_code == 201
    return response.json()


def create_tag(client: ApiClient, name: str) -> dict[str, object]:
    response = client.post(TAGS, json={"name": name})
    assert response.status_code == 201
    return response.json()


def assert_task_fields_preserved(
    task: dict[str, object],
    *,
    title: str,
    description: str | None,
    priority: str,
    status: str,
) -> None:
    assert task["title"] == title
    assert task["description"] == description
    assert task["priority"] == priority
    assert task["status"] == status


def test_create_task_without_project_defaults_project_id_to_none(
    client: ApiClient, db_session: Session
) -> None:
    response = client.post(TASKS, json={"title": "Unassigned task"})

    assert response.status_code == 201
    body = response.json()
    assert body["project_id"] is None
    assert client.get(f"{TASKS}/{body['id']}").json()["project_id"] is None

    db_session.expire_all()
    stored = db_session.get(Task, uuid.UUID(body["id"]))
    assert stored is not None
    assert stored.project_id is None


def test_create_task_with_project(client: ApiClient, db_session: Session) -> None:
    project = create_project(client, "FastAPI Auth Service")

    task = create_task(
        client,
        title="Implement refresh rotation",
        description="Rotate tokens on refresh",
        priority="high",
        due_date="2026-12-31",
        project_id=project["id"],
    )

    assert task["project_id"] == project["id"]
    assert task["title"] == "Implement refresh rotation"
    fetched = client.get(f"{TASKS}/{task['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["project_id"] == project["id"]

    db_session.expire_all()
    stored = db_session.get(Task, uuid.UUID(str(task["id"])))
    assert stored is not None
    assert stored.project_id == uuid.UUID(str(project["id"]))


def test_create_task_with_explicit_null_project_id(client: ApiClient) -> None:
    task = create_task(client, project_id=None)

    assert task["project_id"] is None


def test_create_task_with_nonexistent_project_returns_404(
    client: ApiClient, db_session: Session
) -> None:
    missing_id = uuid.uuid4()

    response = client.post(
        TASKS,
        json={"title": "Orphan task", "project_id": str(missing_id)},
    )

    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "not_found"
    assert error["details"]["project_id"] == str(missing_id)
    assert client.get(TASKS).json()["total"] == 0
    db_session.expire_all()
    assert db_session.query(Task).count() == 0


def test_create_task_with_malformed_project_id_returns_validation_error(
    client: ApiClient,
) -> None:
    response = client.post(TASKS, json={"title": "Bad project", "project_id": "not-a-uuid"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_update_task_assigns_reassigns_and_clears_project(client: ApiClient) -> None:
    first_project = create_project(client, "First project")
    second_project = create_project(client, "Second project")
    task = create_task(
        client,
        title="Reassign me",
        description="Keep this description",
        priority="high",
    )
    task_url = f"{TASKS}/{task['id']}"

    assigned = client.patch(task_url, json={"project_id": first_project["id"]})
    assert assigned.status_code == 200
    assert assigned.json()["project_id"] == first_project["id"]
    assert_task_fields_preserved(
        assigned.json(), title="Reassign me", description="Keep this description",
        priority="high", status="todo",
    )

    reassigned = client.patch(task_url, json={"project_id": second_project["id"]})
    assert reassigned.status_code == 200
    assert reassigned.json()["project_id"] == second_project["id"]
    assert reassigned.json()["title"] == "Reassign me"

    other_field = client.patch(task_url, json={"title": "Renamed task"})
    assert other_field.status_code == 200
    assert other_field.json()["title"] == "Renamed task"
    assert other_field.json()["project_id"] == second_project["id"]

    cleared = client.patch(task_url, json={"project_id": None})
    assert cleared.status_code == 200
    assert cleared.json()["project_id"] is None
    assert cleared.json()["title"] == "Renamed task"
    assert cleared.json()["priority"] == "high"
    assert client.get(task_url).json()["project_id"] is None


def test_update_task_with_nonexistent_project_returns_404_and_preserves_task(
    client: ApiClient,
) -> None:
    project = create_project(client)
    task = create_task(client, project_id=project["id"])
    missing_id = uuid.uuid4()

    response = client.patch(f"{TASKS}/{task['id']}", json={"project_id": str(missing_id)})

    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "not_found"
    assert error["details"]["project_id"] == str(missing_id)
    assert client.get(f"{TASKS}/{task['id']}").json()["project_id"] == project["id"]


def test_update_task_with_malformed_project_id_returns_validation_error(
    client: ApiClient,
) -> None:
    task = create_task(client)

    response = client.patch(f"{TASKS}/{task['id']}", json={"project_id": "not-a-uuid"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_filter_tasks_by_project_id(client: ApiClient) -> None:
    first = create_project(client, "First project")
    second = create_project(client, "Second project")
    first_task = create_task(client, title="First project task", project_id=first["id"])
    second_task = create_task(client, title="Second project task", project_id=second["id"])
    create_task(client, title="Unassigned task")

    first_response = client.get(TASKS, params={"project_id": first["id"]})
    second_response = client.get(TASKS, params={"project_id": second["id"]})
    random_response = client.get(TASKS, params={"project_id": uuid.uuid4()})

    assert first_response.status_code == 200
    assert [item["id"] for item in first_response.json()["items"]] == [first_task["id"]]
    assert first_response.json()["total"] == 1
    assert [item["id"] for item in second_response.json()["items"]] == [second_task["id"]]
    assert second_response.json()["total"] == 1
    assert random_response.status_code == 200
    assert random_response.json()["items"] == []
    assert random_response.json()["total"] == 0
    assert client.get(TASKS).json()["total"] == 3


def test_filter_tasks_rejects_malformed_project_id(client: ApiClient) -> None:
    response = client.get(TASKS, params={"project_id": "not-a-uuid"})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert any(item["loc"][-1] == "project_id" for item in error["details"]["errors"])


def test_project_filter_combines_with_existing_query_features(client: ApiClient) -> None:
    project = create_project(client, "Auth project")
    other_project = create_project(client, "Other project")

    create_task(
        client,
        title="Beta auth",
        description="Token rotation notes",
        status="done",
        priority="high",
        project_id=project["id"],
    )
    alpha = create_task(
        client,
        title="Alpha auth",
        description="Token rotation checklist",
        status="todo",
        priority="high",
        project_id=project["id"],
    )
    gamma = create_task(
        client,
        title="Gamma auth",
        description="Token rotation cleanup",
        status="todo",
        priority="low",
        project_id=project["id"],
    )
    create_task(
        client,
        title="Alpha billing",
        description="Token rotation unrelated",
        status="todo",
        priority="high",
        project_id=other_project["id"],
    )
    create_task(client, title="Alpha unassigned", status="todo", priority="high")

    filtered = client.get(
        TASKS,
        params={
            "project_id": project["id"],
            "search": "auth",
            "status": "todo",
            "priority": "high",
            "sort_by": "title",
            "sort_order": "asc",
        },
    )

    assert filtered.status_code == 200
    assert [item["id"] for item in filtered.json()["items"]] == [alpha["id"]]
    assert filtered.json()["total"] == 1

    paged = client.get(
        TASKS,
        params={
            "project_id": project["id"],
            "search": "token rotation",
            "status": "todo",
            "sort_by": "title",
            "sort_order": "asc",
            "page": 1,
            "page_size": 1,
        },
    )
    second_page = client.get(
        TASKS,
        params={
            "project_id": project["id"],
            "search": "token rotation",
            "status": "todo",
            "sort_by": "title",
            "sort_order": "asc",
            "page": 2,
            "page_size": 1,
        },
    )

    assert paged.status_code == 200
    assert [item["id"] for item in paged.json()["items"]] == [alpha["id"]]
    assert paged.json()["total"] == 2
    assert paged.json()["page"] == 1
    assert paged.json()["page_size"] == 1
    assert [item["id"] for item in second_page.json()["items"]] == [gamma["id"]]
    assert second_page.json()["total"] == 2


def test_deleting_project_unlinks_tasks_without_deleting_them(
    client: ApiClient, db_session: Session
) -> None:
    first_project = create_project(client, "Delete me")
    second_project = create_project(client, "Keep me")
    tag = create_tag(client, "Work")

    linked = create_task(
        client,
        title="Linked task",
        description="Must remain after project deletion",
        priority="high",
        due_date="2026-12-31",
        due_time="09:30",
        project_id=first_project["id"],
    )
    unassigned = create_task(client, title="Unassigned task")
    other_linked = create_task(
        client, title="Other project task", project_id=second_project["id"]
    )
    assert client.post(
        f"{TASKS}/{linked['id']}/tags", json={"tag_ids": [tag["id"]]}
    ).status_code == 200

    response = client.delete(f"{PROJECTS}/{first_project['id']}")

    assert response.status_code == 204
    assert response.content == b""

    preserved = client.get(f"{TASKS}/{linked['id']}")
    assert preserved.status_code == 200
    preserved_body = preserved.json()
    assert preserved_body["project_id"] is None
    assert_task_fields_preserved(
        preserved_body,
        title="Linked task",
        description="Must remain after project deletion",
        priority="high",
        status="todo",
    )
    assert preserved_body["due_date"] == "2026-12-31"
    assert preserved_body["due_time"] == "09:30:00"

    assert client.get(f"{TASKS}/{unassigned['id']}").json()["project_id"] is None
    assert (
        client.get(f"{TASKS}/{other_linked['id']}").json()["project_id"]
        == second_project["id"]
    )
    assert client.get(TASKS).json()["total"] == 3
    assert client.get(TASKS, params={"project_id": first_project["id"]}).json()["total"] == 0
    assert client.get(f"{PROJECTS}/{second_project['id']}").status_code == 200

    tags_after_delete = client.get(f"{TASKS}/{linked['id']}/tags")
    assert tags_after_delete.status_code == 200
    assert tags_after_delete.json()["total"] == 1
    assert tags_after_delete.json()["items"][0]["id"] == tag["id"]

    db_session.expire_all()
    stored = db_session.get(Task, uuid.UUID(str(linked["id"])))
    assert stored is not None
    assert stored.project_id is None
    assert stored.title == "Linked task"
