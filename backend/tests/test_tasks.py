"""Tasks API: CRUD, validation, pagination and not-found behaviour.

Uses the isolated in-memory SQLite session from ``conftest``; the development
PostgreSQL database is never touched.
"""

import uuid
from datetime import UTC, date, datetime

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from tests.conftest import ApiClient

from app.models.task import Task, TaskPriority, TaskStatus
from app.schemas.task import TaskCreate, TaskUpdate
from app.services import tasks as task_service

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


def seed_task(
    db_session: Session,
    *,
    title: str,
    description: str | None = None,
    status: TaskStatus = TaskStatus.todo,
    priority: TaskPriority = TaskPriority.medium,
    due_date: date | None = None,
    created_at: datetime | None = None,
    updated_at: datetime | None = None,
    task_id: uuid.UUID | None = None,
) -> Task:
    created = created_at or datetime(2026, 1, 1, tzinfo=UTC)
    task = Task(
        id=task_id or uuid.uuid4(),
        title=title,
        description=description,
        status=status,
        priority=priority,
        due_date=due_date,
        created_at=created,
        updated_at=updated_at or created,
    )
    db_session.add(task)
    db_session.commit()
    return task


def list_titles(response: object) -> list[str]:
    assert response.status_code == 200
    return [item["title"] for item in response.json()["items"]]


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


@pytest.mark.parametrize("field", ["title", "status", "priority"])
def test_update_rejects_null_required_field(client: ApiClient, field: str) -> None:
    created = client.post(TASKS, json=task_payload()).json()

    response = client.patch(f"{TASKS}/{created['id']}", json={field: None})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert any(item["loc"][-1] == field for item in error["details"]["errors"])
    assert client.get(f"{TASKS}/{created['id']}").json()[field] == created[field]


def test_update_with_no_fields_leaves_task_unchanged(client: ApiClient) -> None:
    created = client.post(TASKS, json=task_payload()).json()

    response = client.patch(f"{TASKS}/{created['id']}", json={})

    assert response.status_code == 200
    assert response.json() == created


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("status", "blocked"),
        ("priority", "urgent"),
        ("title", "   "),
        ("title", "x" * 201),
        ("description", "x" * 2001),
        ("due_date", "not-a-date"),
        ("due_time", "25:00"),
    ],
)
def test_update_rejects_invalid_field_values(
    client: ApiClient, field: str, value: str
) -> None:
    created = client.post(TASKS, json=task_payload()).json()

    response = client.patch(f"{TASKS}/{created['id']}", json={field: value})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_failed_update_rolls_back_and_keeps_session_usable(db_session: Session) -> None:
    task = task_service.create_task(db_session, TaskCreate(title="Original"))
    task_id = task.id

    with pytest.raises(IntegrityError):
        # Bypass schema validation to simulate a database-level failure.
        task_service.update_task(
            db_session, task_id, TaskUpdate.model_construct(status=None)
        )

    db_session.expire_all()
    reloaded = db_session.get(Task, task_id)
    assert reloaded is not None
    assert reloaded.title == "Original"
    assert reloaded.status == TaskStatus.todo

    updated = task_service.update_task(
        db_session, task_id, TaskUpdate(status=TaskStatus.done)
    )
    assert updated.status == TaskStatus.done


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


def test_search_matches_exact_title(client: ApiClient, db_session: Session) -> None:
    seed_task(db_session, title="Alpha release")
    seed_task(db_session, title="Beta release")

    response = client.get(TASKS, params={"search": "Alpha release"})

    assert list_titles(response) == ["Alpha release"]
    assert response.json()["total"] == 1


def test_search_matches_partial_title(client: ApiClient, db_session: Session) -> None:
    seed_task(db_session, title="Implement search endpoint")
    seed_task(db_session, title="Unrelated task")

    response = client.get(TASKS, params={"search": "search"})

    assert list_titles(response) == ["Implement search endpoint"]


def test_search_is_case_insensitive(client: ApiClient, db_session: Session) -> None:
    seed_task(db_session, title="Deploy Release Notes")

    lower = client.get(TASKS, params={"search": "release"})
    upper = client.get(TASKS, params={"search": "RELEASE"})

    assert list_titles(lower) == ["Deploy Release Notes"]
    assert list_titles(upper) == ["Deploy Release Notes"]


def test_search_matches_description(client: ApiClient, db_session: Session) -> None:
    seed_task(db_session, title="Alpha", description="Contains release checklist")
    seed_task(db_session, title="Beta", description="Contains other notes")

    response = client.get(TASKS, params={"search": "checklist"})

    assert list_titles(response) == ["Alpha"]


def test_search_handles_null_descriptions(client: ApiClient, db_session: Session) -> None:
    seed_task(db_session, title="Findable null", description=None)
    seed_task(db_session, title="Hidden", description="migration notes")

    by_title = client.get(TASKS, params={"search": "Findable"})
    by_description = client.get(TASKS, params={"search": "migration"})

    assert list_titles(by_title) == ["Findable null"]
    assert list_titles(by_description) == ["Hidden"]


def test_search_ignores_empty_and_whitespace_only_values(
    client: ApiClient, db_session: Session
) -> None:
    seed_task(db_session, title="First")
    seed_task(db_session, title="Second")

    baseline = list_titles(client.get(TASKS))
    empty = list_titles(client.get(TASKS, params={"search": ""}))
    whitespace = list_titles(client.get(TASKS, params={"search": "   "}))

    assert empty == baseline
    assert whitespace == baseline


def test_search_trims_surrounding_whitespace(client: ApiClient, db_session: Session) -> None:
    seed_task(db_session, title="Write migration")
    seed_task(db_session, title="Other task")

    response = client.get(TASKS, params={"search": "  migration  "})

    assert list_titles(response) == ["Write migration"]


def test_search_returns_no_results(client: ApiClient, db_session: Session) -> None:
    seed_task(db_session, title="Existing task", description="Some details")

    response = client.get(TASKS, params={"search": "does-not-exist"})

    assert response.status_code == 200
    body = response.json()
    assert body["items"] == []
    assert body["total"] == 0


def test_search_escapes_like_wildcards(client: ApiClient, db_session: Session) -> None:
    seed_task(db_session, title="100% done")
    seed_task(db_session, title="1000 done")

    response = client.get(TASKS, params={"search": "100%"})

    assert list_titles(response) == ["100% done"]


def test_search_treats_suspicious_input_as_text(client: ApiClient, db_session: Session) -> None:
    seed_task(db_session, title="Safe task")

    injection = client.get(TASKS, params={"search": "%' OR 1=1 --"})

    assert injection.status_code == 200
    assert injection.json()["total"] == 0
    assert list_titles(client.get(TASKS)) == ["Safe task"]


@pytest.mark.parametrize(
    ("status", "expected"),
    [
        ("todo", "Todo task"),
        ("in_progress", "Active task"),
        ("done", "Done task"),
    ],
)
def test_filter_by_status(
    client: ApiClient, db_session: Session, status: str, expected: str
) -> None:
    seed_task(db_session, title="Todo task", status=TaskStatus.todo)
    seed_task(db_session, title="Active task", status=TaskStatus.in_progress)
    seed_task(db_session, title="Done task", status=TaskStatus.done)

    response = client.get(TASKS, params={"status": status})

    assert list_titles(response) == [expected]
    assert response.json()["total"] == 1


@pytest.mark.parametrize(
    ("priority", "expected"),
    [
        ("low", "Low priority"),
        ("medium", "Medium priority"),
        ("high", "High priority"),
    ],
)
def test_filter_by_priority(
    client: ApiClient, db_session: Session, priority: str, expected: str
) -> None:
    seed_task(db_session, title="Low priority", priority=TaskPriority.low)
    seed_task(db_session, title="Medium priority", priority=TaskPriority.medium)
    seed_task(db_session, title="High priority", priority=TaskPriority.high)

    response = client.get(TASKS, params={"priority": priority})

    assert list_titles(response) == [expected]
    assert response.json()["total"] == 1


def test_combine_status_and_priority_filters(client: ApiClient, db_session: Session) -> None:
    seed_task(
        db_session,
        title="Todo high",
        status=TaskStatus.todo,
        priority=TaskPriority.high,
    )
    seed_task(
        db_session,
        title="Todo low",
        status=TaskStatus.todo,
        priority=TaskPriority.low,
    )
    seed_task(
        db_session,
        title="Done high",
        status=TaskStatus.done,
        priority=TaskPriority.high,
    )

    response = client.get(TASKS, params={"status": "todo", "priority": "high"})

    assert list_titles(response) == ["Todo high"]
    assert response.json()["total"] == 1


def test_rejects_invalid_status_filter(client: ApiClient) -> None:
    response = client.get(TASKS, params={"status": "blocked"})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["details"]["errors"]


def test_rejects_invalid_priority_filter(client: ApiClient) -> None:
    response = client.get(TASKS, params={"priority": "urgent"})

    assert response.status_code == 422
    error = response.json()["error"]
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
    seed_task(db_session, title="Bravo")
    seed_task(db_session, title="Alpha")
    seed_task(db_session, title="Charlie")

    response = client.get(
        TASKS, params={"sort_by": "title", "sort_order": sort_order}
    )

    assert list_titles(response) == expected


def test_default_sort_preserves_created_at_desc_and_id_tiebreak(
    client: ApiClient, db_session: Session
) -> None:
    old = datetime(2026, 1, 1, tzinfo=UTC)
    new = datetime(2026, 1, 2, tzinfo=UTC)
    second = seed_task(
        db_session, title="Newer second id", created_at=new, task_id=uuid.UUID(int=2)
    )
    first = seed_task(
        db_session, title="Newer first id", created_at=new, task_id=uuid.UUID(int=1)
    )
    older = seed_task(db_session, title="Older", created_at=old, task_id=uuid.UUID(int=3))

    default_response = client.get(TASKS)
    explicit_desc = client.get(
        TASKS, params={"sort_by": "created_at", "sort_order": "desc"}
    )
    explicit_asc = client.get(
        TASKS, params={"sort_by": "created_at", "sort_order": "asc"}
    )

    assert list_titles(default_response) == ["Newer first id", "Newer second id", "Older"]
    assert list_titles(explicit_desc) == list_titles(default_response)
    assert list_titles(explicit_asc) == ["Older", "Newer first id", "Newer second id"]
    assert [task["id"] for task in default_response.json()["items"]] == [
        str(first.id),
        str(second.id),
        str(older.id),
    ]


def test_sort_by_updated_at(client: ApiClient, db_session: Session) -> None:
    created = datetime(2026, 1, 1, tzinfo=UTC)
    seed_task(
        db_session,
        title="Middle updated",
        created_at=created,
        updated_at=datetime(2026, 1, 2, tzinfo=UTC),
    )
    seed_task(
        db_session,
        title="Newest updated",
        created_at=created,
        updated_at=datetime(2026, 1, 3, tzinfo=UTC),
    )
    seed_task(
        db_session,
        title="Oldest updated",
        created_at=created,
        updated_at=datetime(2026, 1, 1, tzinfo=UTC),
    )

    asc = client.get(TASKS, params={"sort_by": "updated_at", "sort_order": "asc"})
    desc = client.get(TASKS, params={"sort_by": "updated_at", "sort_order": "desc"})

    assert list_titles(asc) == ["Oldest updated", "Middle updated", "Newest updated"]
    assert list_titles(desc) == ["Newest updated", "Middle updated", "Oldest updated"]


@pytest.mark.parametrize(
    ("sort_order", "expected"),
    [
        ("asc", ["high", "low", "medium"]),
        ("desc", ["medium", "low", "high"]),
    ],
)
def test_sort_by_priority(
    client: ApiClient, db_session: Session, sort_order: str, expected: list[str]
) -> None:
    seed_task(db_session, title="Medium", priority=TaskPriority.medium)
    seed_task(db_session, title="High", priority=TaskPriority.high)
    seed_task(db_session, title="Low", priority=TaskPriority.low)

    response = client.get(TASKS, params={"sort_by": "priority", "sort_order": sort_order})

    assert [item["priority"] for item in response.json()["items"]] == expected


@pytest.mark.parametrize(
    ("sort_order", "expected"),
    [
        ("asc", ["done", "in_progress", "todo"]),
        ("desc", ["todo", "in_progress", "done"]),
    ],
)
def test_sort_by_status(
    client: ApiClient, db_session: Session, sort_order: str, expected: list[str]
) -> None:
    seed_task(db_session, title="Todo", status=TaskStatus.todo)
    seed_task(db_session, title="Active", status=TaskStatus.in_progress)
    seed_task(db_session, title="Done", status=TaskStatus.done)

    response = client.get(TASKS, params={"sort_by": "status", "sort_order": sort_order})

    assert [item["status"] for item in response.json()["items"]] == expected


def test_sort_by_due_date_places_nulls_last(
    client: ApiClient, db_session: Session
) -> None:
    seed_task(db_session, title="Due two", due_date=date(2026, 1, 2))
    seed_task(db_session, title="No due date", due_date=None)
    seed_task(db_session, title="Due one", due_date=date(2026, 1, 1))

    asc = client.get(TASKS, params={"sort_by": "due_date", "sort_order": "asc"})
    desc = client.get(TASKS, params={"sort_by": "due_date", "sort_order": "desc"})

    assert list_titles(asc) == ["Due one", "Due two", "No due date"]
    assert list_titles(desc) == ["Due two", "Due one", "No due date"]


def test_rejects_invalid_sort_field(client: ApiClient) -> None:
    response = client.get(TASKS, params={"sort_by": "description"})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert any(item["loc"][-1] == "sort_by" for item in error["details"]["errors"])


def test_rejects_invalid_sort_order(client: ApiClient) -> None:
    response = client.get(TASKS, params={"sort_order": "sideways"})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert any(item["loc"][-1] == "sort_order" for item in error["details"]["errors"])


def test_sort_uses_task_id_as_deterministic_tiebreaker(
    client: ApiClient, db_session: Session
) -> None:
    seed_task(
        db_session,
        title="Third id",
        priority=TaskPriority.medium,
        task_id=uuid.UUID(int=3),
    )
    seed_task(
        db_session,
        title="First id",
        priority=TaskPriority.medium,
        task_id=uuid.UUID(int=1),
    )
    seed_task(
        db_session,
        title="Second id",
        priority=TaskPriority.medium,
        task_id=uuid.UUID(int=2),
    )

    response = client.get(TASKS, params={"sort_by": "priority", "sort_order": "asc"})

    assert list_titles(response) == ["First id", "Second id", "Third id"]


def test_filtered_total_reflects_all_matching_rows(
    client: ApiClient, db_session: Session
) -> None:
    for index in range(3):
        seed_task(
            db_session,
            title=f"Release task {index}",
            status=TaskStatus.todo,
            priority=TaskPriority.high,
        )
    seed_task(db_session, title="Done release task", status=TaskStatus.done)

    response = client.get(
        TASKS,
        params={
            "search": "release",
            "status": "todo",
            "priority": "high",
            "page": 1,
            "page_size": 2,
        },
    )

    body = response.json()
    assert body["total"] == 3
    assert body["page"] == 1
    assert body["page_size"] == 2
    assert len(body["items"]) == 2


def test_search_and_filters_work_across_pages(
    client: ApiClient, db_session: Session
) -> None:
    for index in range(5):
        seed_task(
            db_session,
            title=f"Release task {index}",
            status=TaskStatus.todo,
            priority=TaskPriority.high,
        )
    seed_task(db_session, title="Other task", status=TaskStatus.done)
    seed_task(
        db_session,
        title="Low priority release",
        status=TaskStatus.todo,
        priority=TaskPriority.low,
    )

    collected_titles: list[str] = []
    for page in (1, 2, 3):
        response = client.get(
            TASKS,
            params={
                "search": "release",
                "status": "todo",
                "priority": "high",
                "sort_by": "title",
                "sort_order": "asc",
                "page": page,
                "page_size": 2,
            },
        )
        body = response.json()
        assert body["total"] == 5
        assert body["page"] == page
        collected_titles.extend(item["title"] for item in body["items"])

    assert collected_titles == [f"Release task {index}" for index in range(5)]


def test_sorting_remains_consistent_across_pages(
    client: ApiClient, db_session: Session
) -> None:
    for title in ["Charlie", "Alpha", "Echo", "Bravo", "Delta"]:
        seed_task(db_session, title=title)

    collected_titles: list[str] = []
    for page in (1, 2, 3):
        response = client.get(
            TASKS,
            params={
                "sort_by": "title",
                "sort_order": "asc",
                "page": page,
                "page_size": 2,
            },
        )
        body = response.json()
        assert body["total"] == 5
        collected_titles.extend(item["title"] for item in body["items"])

    assert collected_titles == ["Alpha", "Bravo", "Charlie", "Delta", "Echo"]
