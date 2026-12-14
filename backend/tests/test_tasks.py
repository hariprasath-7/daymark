"""Tasks API: CRUD, validation, pagination and not-found behaviour.

Uses the isolated in-memory SQLite session from ``conftest``; the development
PostgreSQL database is never touched.
"""

import uuid

from sqlalchemy.orm import Session
from tests.conftest import ApiClient

from app.models.task import Task

TASKS = "/api/v1/tasks"


def task_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "title": "Write the migration",
        "description": "Add the tasks table",
        "status": "todo",
        "priority": "high",
        "due_date": "2026-12-20",
        "due_time": "09:30",
    }
    payload.update(overrides)
    return payload


def test_create_task(client: ApiClient) -> None:
    response = client.post(TASKS, json=task_payload())

    assert response.status_code == 201
    body = response.json()
    assert body["title"] == "Write the migration"
    assert body["description"] == "Add the tasks table"
    assert body["status"] == "todo"
    assert body["priority"] == "high"
    assert body["due_date"] == "2026-12-20"
    assert body["due_time"] == "09:30:00"
    assert uuid.UUID(body["id"])
    assert body["created_at"]
    assert body["updated_at"]


def test_create_applies_defaults(client: ApiClient) -> None:
    response = client.post(TASKS, json={"title": "Inbox zero"})

    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "todo"
    assert body["priority"] == "medium"
    assert body["description"] is None
    assert body["due_date"] is None
    assert body["due_time"] is None


def test_create_requires_title(client: ApiClient) -> None:
    response = client.post(TASKS, json={"description": "no title"})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["details"]["errors"]


def test_create_rejects_blank_title(client: ApiClient) -> None:
    assert client.post(TASKS, json={"title": "   "}).status_code == 422


def test_create_rejects_unknown_enum(client: ApiClient) -> None:
    response = client.post(TASKS, json={"title": "x", "status": "blocked"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_create_rejects_overlong_title(client: ApiClient) -> None:
    assert client.post(TASKS, json={"title": "x" * 201}).status_code == 422


def test_get_task(client: ApiClient) -> None:
    created = client.post(TASKS, json=task_payload()).json()

    response = client.get(f"{TASKS}/{created['id']}")

    assert response.status_code == 200
    assert response.json()["id"] == created["id"]


def test_get_missing_task_returns_404_envelope(client: ApiClient) -> None:
    response = client.get(f"{TASKS}/{uuid.uuid4()}")

    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "not_found"
    assert error["details"]["task_id"]


def test_get_invalid_uuid_returns_validation_error(client: ApiClient) -> None:
    response = client.get(f"{TASKS}/not-a-uuid")

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_list_tasks_paginates(client: ApiClient) -> None:
    for index in range(3):
        client.post(TASKS, json={"title": f"Task {index}"})

    first = client.get(TASKS, params={"page": 1, "page_size": 2})
    assert first.status_code == 200
    body = first.json()
    assert body["total"] == 3
    assert body["page"] == 1
    assert body["page_size"] == 2
    assert len(body["items"]) == 2

    second = client.get(TASKS, params={"page": 2, "page_size": 2})
    assert len(second.json()["items"]) == 1


def test_list_tasks_rejects_bad_pagination(client: ApiClient) -> None:
    assert client.get(TASKS, params={"page": 0}).status_code == 422
    assert client.get(TASKS, params={"page_size": 101}).status_code == 422


def test_update_task_changes_only_given_fields(client: ApiClient) -> None:
    created = client.post(TASKS, json=task_payload()).json()

    response = client.patch(
        f"{TASKS}/{created['id']}", json={"status": "in_progress", "priority": "low"}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "in_progress"
    assert body["priority"] == "low"
    assert body["title"] == created["title"]
    assert body["description"] == created["description"]


def test_update_can_clear_an_optional_field(client: ApiClient) -> None:
    created = client.post(TASKS, json=task_payload()).json()

    response = client.patch(f"{TASKS}/{created['id']}", json={"due_date": None})

    assert response.status_code == 200
    assert response.json()["due_date"] is None


def test_update_missing_task_returns_404(client: ApiClient) -> None:
    response = client.patch(f"{TASKS}/{uuid.uuid4()}", json={"status": "done"})

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_delete_task(client: ApiClient) -> None:
    created = client.post(TASKS, json=task_payload()).json()

    response = client.delete(f"{TASKS}/{created['id']}")

    assert response.status_code == 204
    assert response.content == b""
    assert client.get(f"{TASKS}/{created['id']}").status_code == 404


def test_delete_missing_task_returns_404(client: ApiClient) -> None:
    response = client.delete(f"{TASKS}/{uuid.uuid4()}")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_created_task_is_written_to_the_database(client: ApiClient, db_session: Session) -> None:
    created = client.post(TASKS, json={"title": "Persisted row"}).json()

    db_session.expire_all()  # force the next read to hit the database
    stored = db_session.get(Task, uuid.UUID(created["id"]))

    assert stored is not None
    assert stored.title == "Persisted row"
