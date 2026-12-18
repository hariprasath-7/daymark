"""Tags API: tag CRUD, reuse, task assignment and association cleanup."""

import uuid
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, func, inspect, select
from sqlalchemy.orm import Session
from tests.conftest import ApiClient

from app.core.config import settings
from app.models.tag import Tag, TaskTag
from app.models.task import Task

TAGS = "/api/v1/tags"
TASKS = "/api/v1/tasks"
BACKEND_ROOT = Path(__file__).resolve().parents[1]


def create_task(client: ApiClient, title: str = "Task with tags") -> dict[str, object]:
    response = client.post(TASKS, json={"title": title})
    assert response.status_code == 201
    return response.json()


def create_tag(client: ApiClient, name: str) -> dict[str, object]:
    response = client.post(TAGS, json={"name": name})
    assert response.status_code == 201
    return response.json()


def assign_tags(
    client: ApiClient, task_id: str, tag_ids: list[str]
) -> dict[str, object]:
    response = client.post(f"{TASKS}/{task_id}/tags", json={"tag_ids": tag_ids})
    assert response.status_code == 200
    return response.json()


def task_tag_count(db_session: Session) -> int:
    return db_session.scalar(select(func.count()).select_from(TaskTag)) or 0


def test_create_tag(client: ApiClient, db_session: Session) -> None:
    response = client.post(TAGS, json={"name": "  Work  "})

    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Work"
    assert body["normalized_name"] == "work"
    assert uuid.UUID(body["id"])
    assert body["created_at"]
    assert body["updated_at"]

    db_session.expire_all()
    stored = db_session.get(Tag, uuid.UUID(body["id"]))
    assert stored is not None
    assert stored.name == "Work"
    assert stored.normalized_name == "work"


def test_create_tag_collapses_internal_whitespace(client: ApiClient) -> None:
    response = client.post(TAGS, json={"name": "  Home \t  Work  "})

    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Home Work"
    assert body["normalized_name"] == "home work"


def test_create_tag_accepts_maximum_length_name(client: ApiClient) -> None:
    response = client.post(TAGS, json={"name": "x" * 50})

    assert response.status_code == 201
    assert len(response.json()["name"]) == 50


def test_prevent_duplicate_normalized_tag_name(client: ApiClient) -> None:
    created = create_tag(client, "Work")

    response = client.post(TAGS, json={"name": "  WORK  "})

    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "conflict"
    assert error["details"]["normalized_name"] == "work"
    assert response.json()["error"]["message"]
    assert client.get(TAGS).json()["total"] == 1
    assert client.get(f"{TAGS}/{created['id']}").json()["name"] == "Work"


@pytest.mark.parametrize(
    "name",
    ["", "   ", "\t\n", "x" * 51],
)
def test_create_tag_rejects_invalid_names(client: ApiClient, name: str) -> None:
    response = client.post(TAGS, json={"name": name})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["details"]["errors"]


def test_create_tag_requires_name(client: ApiClient) -> None:
    response = client.post(TAGS, json={})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_list_tags_sorted_and_paginated(client: ApiClient) -> None:
    create_tag(client, "Work")
    create_tag(client, "alpha")
    create_tag(client, "Beta")

    default_response = client.get(TAGS)
    assert default_response.status_code == 200
    assert [item["name"] for item in default_response.json()["items"]] == [
        "alpha",
        "Beta",
        "Work",
    ]
    assert default_response.json()["total"] == 3
    assert default_response.json()["page"] == 1
    assert default_response.json()["page_size"] == 25

    first_page = client.get(TAGS, params={"page": 1, "page_size": 2})
    second_page = client.get(TAGS, params={"page": 2, "page_size": 2})
    assert [item["name"] for item in first_page.json()["items"]] == ["alpha", "Beta"]
    assert first_page.json()["total"] == 3
    assert [item["name"] for item in second_page.json()["items"]] == ["Work"]
    assert second_page.json()["page"] == 2
    assert second_page.json()["page_size"] == 2


def test_list_tags_rejects_invalid_pagination(client: ApiClient) -> None:
    assert client.get(TAGS, params={"page": 0}).status_code == 422
    assert client.get(TAGS, params={"page_size": 101}).status_code == 422


def test_get_tag(client: ApiClient) -> None:
    created = create_tag(client, "Work")

    response = client.get(f"{TAGS}/{created['id']}")

    assert response.status_code == 200
    assert response.json() == created


def test_get_missing_tag_returns_404_envelope(client: ApiClient) -> None:
    missing_id = uuid.uuid4()

    response = client.get(f"{TAGS}/{missing_id}")

    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "not_found"
    assert error["details"]["tag_id"] == str(missing_id)


def test_get_invalid_tag_id_returns_validation_error(client: ApiClient) -> None:
    response = client.get(f"{TAGS}/not-a-uuid")

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_rename_tag(client: ApiClient) -> None:
    created = create_tag(client, "Work")

    response = client.patch(
        f"{TAGS}/{created['id']}", json={"name": "  Personal   Notes  "}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["id"] == created["id"]
    assert body["name"] == "Personal Notes"
    assert body["normalized_name"] == "personal notes"
    assert body["created_at"] == created["created_at"]
    assert client.get(f"{TAGS}/{created['id']}").json()["name"] == "Personal Notes"


def test_rename_tag_allows_case_only_change(client: ApiClient) -> None:
    created = create_tag(client, "Work")

    response = client.patch(f"{TAGS}/{created['id']}", json={"name": "WORK"})

    assert response.status_code == 200
    assert response.json()["name"] == "WORK"
    assert response.json()["normalized_name"] == "work"


def test_rename_rejects_duplicate_and_preserves_original(client: ApiClient) -> None:
    work = create_tag(client, "Work")
    personal = create_tag(client, "Personal")

    response = client.patch(f"{TAGS}/{personal['id']}", json={"name": "  WORK  "})

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflict"
    assert response.json()["error"]["details"]["normalized_name"] == "work"
    assert client.get(f"{TAGS}/{personal['id']}").json()["name"] == "Personal"
    assert client.get(f"{TAGS}/{work['id']}").json()["name"] == "Work"


@pytest.mark.parametrize("name", ["", "  ", "x" * 51])
def test_rename_rejects_invalid_names(client: ApiClient, name: str) -> None:
    created = create_tag(client, "Work")

    response = client.patch(f"{TAGS}/{created['id']}", json={"name": name})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_rename_missing_tag_returns_404(client: ApiClient) -> None:
    missing_id = uuid.uuid4()

    response = client.patch(f"{TAGS}/{missing_id}", json={"name": "Personal"})

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
    assert response.json()["error"]["details"]["tag_id"] == str(missing_id)


def test_delete_tag(client: ApiClient) -> None:
    created = create_tag(client, "Work")

    response = client.delete(f"{TAGS}/{created['id']}")

    assert response.status_code == 204
    assert response.content == b""
    assert client.get(f"{TAGS}/{created['id']}").status_code == 404


def test_delete_missing_tag_returns_404(client: ApiClient) -> None:
    missing_id = uuid.uuid4()

    response = client.delete(f"{TAGS}/{missing_id}")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
    assert response.json()["error"]["details"]["tag_id"] == str(missing_id)


def test_assign_tag_to_task(client: ApiClient, db_session: Session) -> None:
    task = create_task(client)
    tag = create_tag(client, "Work")

    initial = client.get(f"{TASKS}/{task['id']}/tags")
    assert initial.status_code == 200
    assert initial.json() == {"task_id": task["id"], "items": [], "total": 0}

    response = client.post(f"{TASKS}/{task['id']}/tags", json={"tag_ids": [tag["id"]]})

    assert response.status_code == 200
    body = response.json()
    assert body["task_id"] == task["id"]
    assert body["total"] == 1
    assert body["items"][0]["id"] == tag["id"]
    assert body["items"][0]["name"] == "Work"
    assert task_tag_count(db_session) == 1

    fetched = client.get(f"{TASKS}/{task['id']}/tags")
    assert fetched.status_code == 200
    assert fetched.json() == body


def test_assign_multiple_tags_and_prevent_duplicates(
    client: ApiClient, db_session: Session
) -> None:
    task = create_task(client)
    work = create_tag(client, "Work")
    personal = create_tag(client, "Personal")

    first = assign_tags(
        client,
        str(task["id"]),
        [str(work["id"]), str(personal["id"]), str(work["id"])],
    )
    assert first["total"] == 2
    assert [item["name"] for item in first["items"]] == ["Personal", "Work"]
    assert task_tag_count(db_session) == 2

    second = assign_tags(client, str(task["id"]), [str(work["id"])])
    assert second["total"] == 2
    assert task_tag_count(db_session) == 2


def test_tag_can_be_shared_by_multiple_tasks(client: ApiClient) -> None:
    first_task = create_task(client, "First task")
    second_task = create_task(client, "Second task")
    work = create_tag(client, "Work")

    assign_tags(client, str(first_task["id"]), [str(work["id"])])
    assign_tags(client, str(second_task["id"]), [str(work["id"])])

    assert client.get(f"{TASKS}/{first_task['id']}/tags").json()["total"] == 1
    assert client.get(f"{TASKS}/{second_task['id']}/tags").json()["total"] == 1


def test_assign_requires_existing_task_and_tags_atomically(
    client: ApiClient, db_session: Session
) -> None:
    task = create_task(client)
    tag = create_tag(client, "Work")
    missing_tag_id = uuid.uuid4()
    missing_task_id = uuid.uuid4()

    missing_task = client.post(
        f"{TASKS}/{missing_task_id}/tags", json={"tag_ids": [tag["id"]]}
    )
    assert missing_task.status_code == 404
    assert missing_task.json()["error"]["code"] == "not_found"
    assert missing_task.json()["error"]["details"]["task_id"] == str(missing_task_id)

    missing_tag = client.post(
        f"{TASKS}/{task['id']}/tags",
        json={"tag_ids": [tag["id"], str(missing_tag_id)]},
    )
    assert missing_tag.status_code == 404
    assert missing_tag.json()["error"]["code"] == "not_found"
    assert missing_tag.json()["error"]["details"]["tag_id"] == str(missing_tag_id)
    assert task_tag_count(db_session) == 0


def test_assign_tags_validates_payload(client: ApiClient) -> None:
    task = create_task(client)

    empty = client.post(f"{TASKS}/{task['id']}/tags", json={"tag_ids": []})
    missing = client.post(f"{TASKS}/{task['id']}/tags", json={})
    invalid = client.post(
        f"{TASKS}/{task['id']}/tags", json={"tag_ids": ["not-a-uuid"]}
    )

    assert empty.status_code == 422
    assert missing.status_code == 422
    assert invalid.status_code == 422
    assert empty.json()["error"]["code"] == "validation_error"


def test_get_task_tags_missing_task_returns_404(client: ApiClient) -> None:
    missing_task_id = uuid.uuid4()

    response = client.get(f"{TASKS}/{missing_task_id}/tags")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
    assert response.json()["error"]["details"]["task_id"] == str(missing_task_id)


def test_get_task_tags_invalid_task_id_returns_validation_error(client: ApiClient) -> None:
    response = client.get(f"{TASKS}/not-a-uuid/tags")

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_remove_tag_from_task(client: ApiClient, db_session: Session) -> None:
    task = create_task(client)
    work = create_tag(client, "Work")
    personal = create_tag(client, "Personal")
    assign_tags(client, str(task["id"]), [str(work["id"]), str(personal["id"])])

    response = client.delete(f"{TASKS}/{task['id']}/tags/{work['id']}")

    assert response.status_code == 204
    assert response.content == b""
    remaining = client.get(f"{TASKS}/{task['id']}/tags")
    assert remaining.status_code == 200
    assert [item["name"] for item in remaining.json()["items"]] == ["Personal"]
    assert remaining.json()["total"] == 1
    assert task_tag_count(db_session) == 1


def test_remove_missing_or_unassigned_tag_returns_404(client: ApiClient) -> None:
    task = create_task(client)
    assigned = create_tag(client, "Work")
    unassigned = create_tag(client, "Personal")
    assign_tags(client, str(task["id"]), [str(assigned["id"])])

    unassigned_response = client.delete(
        f"{TASKS}/{task['id']}/tags/{unassigned['id']}"
    )
    missing_tag_id = uuid.uuid4()
    missing_tag_response = client.delete(
        f"{TASKS}/{task['id']}/tags/{missing_tag_id}"
    )
    missing_task_id = uuid.uuid4()
    missing_task_response = client.delete(
        f"{TASKS}/{missing_task_id}/tags/{assigned['id']}"
    )

    assert unassigned_response.status_code == 404
    assert unassigned_response.json()["error"]["code"] == "not_found"
    assert unassigned_response.json()["error"]["details"] == {
        "task_id": str(task["id"]),
        "tag_id": str(unassigned["id"]),
    }
    assert missing_tag_response.status_code == 404
    assert missing_tag_response.json()["error"]["details"]["tag_id"] == str(
        missing_tag_id
    )
    assert missing_task_response.status_code == 404
    assert missing_task_response.json()["error"]["details"]["task_id"] == str(
        missing_task_id
    )


def test_delete_task_removes_associations_and_keeps_tags(
    client: ApiClient, db_session: Session
) -> None:
    task = create_task(client, "Delete me")
    other_task = create_task(client, "Keep me")
    tag = create_tag(client, "Work")
    assign_tags(client, str(task["id"]), [str(tag["id"])])
    assign_tags(client, str(other_task["id"]), [str(tag["id"])])
    assert task_tag_count(db_session) == 2

    response = client.delete(f"{TASKS}/{task['id']}")

    assert response.status_code == 204
    db_session.expire_all()
    assert db_session.get(Task, uuid.UUID(str(task["id"]))) is None
    assert task_tag_count(db_session) == 1
    remaining = db_session.scalar(
        select(TaskTag).where(TaskTag.task_id == uuid.UUID(str(other_task["id"])))
    )
    assert remaining is not None
    assert client.get(f"{TAGS}/{tag['id']}").status_code == 200


def test_delete_tag_removes_associations_and_keeps_task(
    client: ApiClient, db_session: Session
) -> None:
    task = create_task(client)
    work = create_tag(client, "Work")
    personal = create_tag(client, "Personal")
    assign_tags(client, str(task["id"]), [str(work["id"]), str(personal["id"])])
    assert task_tag_count(db_session) == 2

    response = client.delete(f"{TAGS}/{work['id']}")

    assert response.status_code == 204
    db_session.expire_all()
    assert task_tag_count(db_session) == 1
    assert client.get(f"{TASKS}/{task['id']}").status_code == 200
    remaining = client.get(f"{TASKS}/{task['id']}/tags").json()
    assert remaining["total"] == 1
    assert remaining["items"][0]["id"] == personal["id"]


def test_migration_upgrade_downgrade_and_existing_schema_compatibility(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "migration.db"
    database_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setattr(settings, "database_url", database_url)

    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))

    command.upgrade(config, "head")

    engine = create_engine(database_url)
    try:
        inspector = inspect(engine)
        assert {"tasks", "tags", "task_tags"} <= set(inspector.get_table_names())

        task_columns = {column["name"] for column in inspector.get_columns("tasks")}
        assert task_columns == {
            "id",
            "title",
            "description",
            "status",
            "priority",
            "due_date",
            "due_time",
            "project_id",
            "created_at",
            "updated_at",
        }

        tag_columns = {column["name"]: column for column in inspector.get_columns("tags")}
        assert set(tag_columns) == {
            "id",
            "name",
            "normalized_name",
            "created_at",
            "updated_at",
        }
        assert tag_columns["name"]["type"].length == 50
        assert tag_columns["normalized_name"]["type"].length == 50
        assert tag_columns["normalized_name"]["nullable"] is False
        assert inspector.get_pk_constraint("tags")["constrained_columns"] == ["id"]
        assert any(
            constraint["column_names"] == ["normalized_name"]
            for constraint in inspector.get_unique_constraints("tags")
        )

        task_tag_pk = inspector.get_pk_constraint("task_tags")
        assert set(task_tag_pk["constrained_columns"]) == {"task_id", "tag_id"}
        foreign_keys = inspector.get_foreign_keys("task_tags")
        by_column = {
            foreign_key["constrained_columns"][0]: foreign_key
            for foreign_key in foreign_keys
        }
        assert by_column["task_id"]["referred_table"] == "tasks"
        assert by_column["task_id"]["options"].get("ondelete") == "CASCADE"
        assert by_column["tag_id"]["referred_table"] == "tags"
        assert by_column["tag_id"]["options"].get("ondelete") == "CASCADE"
        assert any(
            index["column_names"] == ["tag_id"]
            for index in inspector.get_indexes("task_tags")
        )
    finally:
        engine.dispose()

    command.downgrade(config, "86fab090056d")
    engine = create_engine(database_url)
    try:
        tables_after_downgrade = set(inspect(engine).get_table_names())
        assert "tags" not in tables_after_downgrade
        assert "task_tags" not in tables_after_downgrade
        assert "tasks" in tables_after_downgrade
    finally:
        engine.dispose()

    command.upgrade(config, "head")
    engine = create_engine(database_url)
    try:
        assert {"tasks", "tags", "task_tags"} <= set(inspect(engine).get_table_names())
    finally:
        engine.dispose()
