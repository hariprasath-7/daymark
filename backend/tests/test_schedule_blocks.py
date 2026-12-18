"""Schedule block API: CRUD, validation, filtering, relationships and migration compatibility."""

import uuid
from datetime import UTC, datetime, time
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select
from sqlalchemy.orm import Session
from tests.conftest import ApiClient

from app.core.config import settings
from app.models.schedule_block import ScheduleBlock, ScheduleBlockType
from app.models.task import Task, TaskPriority, TaskStatus

BLOCKS = "/api/v1/schedule-blocks"
TASKS = "/api/v1/tasks"
BACKEND_ROOT = Path(__file__).resolve().parents[1]
SCHEDULE_BLOCK_REVISION = "e5a7c9d2f4b6"
PARENT_REVISION = "d4e8b2f6a1c3"


def block_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "title": "Deep work",
        "block_type": "deep",
        "weekday": 0,
        "start_time": "09:00",
        "duration_minutes": 60,
    }
    payload.update(overrides)
    return payload


def create_block(client: ApiClient, **overrides: object) -> dict[str, object]:
    response = client.post(BLOCKS, json=block_payload(**overrides))
    assert response.status_code == 201, response.text
    return response.json()


def create_task(client: ApiClient, title: str = "Linked task", **overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {"title": title}
    payload.update(overrides)
    response = client.post(TASKS, json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def error_body(response: object) -> dict[str, object]:
    return response.json()["error"]  # type: ignore[union-attr]


def list_titles(response: object) -> list[str]:
    assert response.status_code == 200  # type: ignore[union-attr]
    return [item["title"] for item in response.json()["items"]]  # type: ignore[union-attr]


# --- CRUD -----------------------------------------------------------------------


def test_create_standalone_schedule_block(client: ApiClient, db_session: Session) -> None:
    response = client.post(
        BLOCKS,
        json=block_payload(title="  Deep work  ", task_id=None),
    )

    assert response.status_code == 201
    body = response.json()
    assert uuid.UUID(body["id"])
    assert body["title"] == "Deep work"
    assert body["block_type"] == "deep"
    assert body["weekday"] == 0
    assert body["start_time"] == "09:00"
    assert body["duration_minutes"] == 60
    assert body["task_id"] is None
    assert body["created_at"]
    assert body["updated_at"]

    db_session.expire_all()
    stored = db_session.get(ScheduleBlock, uuid.UUID(body["id"]))
    assert stored is not None
    assert stored.title == "Deep work"
    assert stored.block_type is ScheduleBlockType.deep
    assert stored.weekday == 0
    assert stored.start_time == time(9, 0)
    assert stored.duration_minutes == 60
    assert stored.task_id is None


def test_create_block_applies_no_task_by_default(client: ApiClient) -> None:
    response = client.post(
        BLOCKS,
        json={
            "title": "Standalone block",
            "block_type": "routine",
            "weekday": 6,
            "start_time": "23:30",
            "duration_minutes": 30,
        },
    )

    assert response.status_code == 201
    body = response.json()
    assert body["task_id"] is None
    assert body["weekday"] == 6
    assert body["start_time"] == "23:30"
    assert body["duration_minutes"] == 30


def test_create_block_linked_to_existing_task(client: ApiClient, db_session: Session) -> None:
    task = create_task(client, title="Implement refresh rotation")

    block = create_block(client, title="Auth deep work", block_type="project", task_id=task["id"])

    assert block["task_id"] == task["id"]
    db_session.expire_all()
    stored = db_session.get(ScheduleBlock, uuid.UUID(str(block["id"])))
    assert stored is not None
    assert stored.task_id == uuid.UUID(str(task["id"]))


def test_list_and_retrieve_blocks(client: ApiClient) -> None:
    first = create_block(client, title="First", weekday=0)
    second = create_block(client, title="Second", weekday=2)

    listed = client.get(BLOCKS)
    assert listed.status_code == 200
    body = listed.json()
    assert body["total"] == 2
    assert body["page"] == 1
    assert body["page_size"] == 25
    assert {item["id"] for item in body["items"]} == {first["id"], second["id"]}

    retrieved = client.get(f"{BLOCKS}/{first['id']}")
    assert retrieved.status_code == 200
    assert retrieved.json()["title"] == "First"


def test_retrieve_missing_and_malformed_block_ids(client: ApiClient) -> None:
    missing_id = uuid.uuid4()
    response = client.get(f"{BLOCKS}/{missing_id}")
    assert response.status_code == 404
    error = error_body(response)
    assert error["code"] == "not_found"
    assert error["details"]["block_id"] == str(missing_id)

    malformed = client.get(f"{BLOCKS}/not-a-uuid")
    assert malformed.status_code == 422
    assert error_body(malformed)["code"] == "validation_error"


def test_update_block_partially(client: ApiClient, db_session: Session) -> None:
    block = create_block(client, title="Original", block_type="deep", weekday=0, start_time="09:00")

    response = client.patch(
        f"{BLOCKS}/{block['id']}",
        json={
            "title": "Updated",
            "block_type": "learning",
            "weekday": 4,
            "start_time": "10:15",
            "duration_minutes": 90,
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "Updated"
    assert body["block_type"] == "learning"
    assert body["weekday"] == 4
    assert body["start_time"] == "10:15"
    assert body["duration_minutes"] == 90
    assert body["task_id"] is None

    db_session.expire_all()
    stored = db_session.get(ScheduleBlock, uuid.UUID(str(block["id"])))
    assert stored is not None
    assert stored.start_time == time(10, 15)
    assert stored.block_type is ScheduleBlockType.learning


def test_update_preserves_omitted_fields_and_can_clear_task(client: ApiClient) -> None:
    task = create_task(client, title="Task to unlink")
    block = create_block(client, title="Keep title", task_id=task["id"])

    partial = client.patch(f"{BLOCKS}/{block['id']}", json={"weekday": 3})
    assert partial.status_code == 200
    assert partial.json()["weekday"] == 3
    assert partial.json()["title"] == "Keep title"
    assert partial.json()["start_time"] == "09:00"
    assert partial.json()["task_id"] == task["id"]

    cleared = client.patch(f"{BLOCKS}/{block['id']}", json={"task_id": None})
    assert cleared.status_code == 200
    assert cleared.json()["task_id"] is None
    assert cleared.json()["title"] == "Keep title"
    assert client.get(f"{TASKS}/{task['id']}").status_code == 200


def test_update_missing_block_returns_404(client: ApiClient) -> None:
    missing_id = uuid.uuid4()
    response = client.patch(f"{BLOCKS}/{missing_id}", json={"title": "Missing"})

    assert response.status_code == 404
    assert error_body(response)["details"]["block_id"] == str(missing_id)


def test_delete_block(client: ApiClient) -> None:
    block = create_block(client, title="Delete me")

    response = client.delete(f"{BLOCKS}/{block['id']}")
    assert response.status_code == 204
    assert client.get(f"{BLOCKS}/{block['id']}").status_code == 404
    assert client.get(BLOCKS).json()["total"] == 0

    missing = client.delete(f"{BLOCKS}/{block['id']}")
    assert missing.status_code == 404


# --- Validation -----------------------------------------------------------------


@pytest.mark.parametrize("title", ["", "   ", "\t\n"])
def test_rejects_blank_title(client: ApiClient, title: str) -> None:
    response = client.post(BLOCKS, json=block_payload(title=title))

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


def test_rejects_title_over_200_characters(client: ApiClient) -> None:
    response = client.post(BLOCKS, json=block_payload(title="x" * 201))

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


@pytest.mark.parametrize("block_type", ["invalid", "DEEP", "", None, 1])
def test_rejects_invalid_block_type(client: ApiClient, block_type: object) -> None:
    response = client.post(BLOCKS, json=block_payload(block_type=block_type))

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


@pytest.mark.parametrize("weekday", [-1, 7, 10, "monday", "0", 1.5, True, None])
def test_rejects_invalid_weekday(client: ApiClient, weekday: object) -> None:
    response = client.post(BLOCKS, json=block_payload(weekday=weekday))

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


@pytest.mark.parametrize(
    "start_time",
    [
        "9:00",
        "09:60",
        "24:00",
        "25:00",
        "09:00:00",
        "0900",
        " 09:00",
        "09:00 ",
        "ab:cd",
        "",
        None,
    ],
)
def test_rejects_invalid_start_time_formats(client: ApiClient, start_time: object) -> None:
    response = client.post(BLOCKS, json=block_payload(start_time=start_time))

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


@pytest.mark.parametrize("duration_minutes", [0, -1, -60, 1441, "60", 1.5, None])
def test_rejects_invalid_duration(client: ApiClient, duration_minutes: object) -> None:
    response = client.post(BLOCKS, json=block_payload(duration_minutes=duration_minutes))

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


@pytest.mark.parametrize(
    "start_time,duration_minutes",
    [
        ("23:30", 60),
        ("23:00", 61),
        ("23:59", 2),
        ("23:30", 1440),
    ],
)
def test_rejects_blocks_crossing_midnight(
    client: ApiClient,
    start_time: str,
    duration_minutes: int,
) -> None:
    response = client.post(
        BLOCKS,
        json=block_payload(start_time=start_time, duration_minutes=duration_minutes),
    )

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


def test_accepts_examples_at_day_edges(client: ApiClient) -> None:
    nine = create_block(client, start_time="09:00", duration_minutes=60)
    late = create_block(client, start_time="23:30", duration_minutes=30)

    assert nine["start_time"] == "09:00"
    assert late["start_time"] == "23:30"
    assert late["duration_minutes"] == 30


def test_patch_crossing_midnight_returns_422(client: ApiClient) -> None:
    block = create_block(client, start_time="23:00", duration_minutes=60)

    by_duration = client.patch(f"{BLOCKS}/{block['id']}", json={"duration_minutes": 90})
    assert by_duration.status_code == 422
    assert error_body(by_duration)["code"] == "validation_error"

    by_start = client.patch(f"{BLOCKS}/{block['id']}", json={"start_time": "23:30"})
    assert by_start.status_code == 422
    assert error_body(by_start)["code"] == "validation_error"

    combined = client.patch(
        f"{BLOCKS}/{block['id']}",
        json={"start_time": "23:45", "duration_minutes": 15},
    )
    assert combined.status_code == 200
    assert combined.json()["start_time"] == "23:45"


@pytest.mark.parametrize(
    "field,value",
    [
        ("title", None),
        ("block_type", None),
        ("weekday", None),
        ("start_time", None),
        ("duration_minutes", None),
    ],
)
def test_patch_rejects_explicit_null_for_required_fields(
    client: ApiClient,
    field: str,
    value: object,
) -> None:
    block = create_block(client)

    response = client.patch(f"{BLOCKS}/{block['id']}", json={field: value})

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


def test_create_with_nonexistent_task_returns_404(client: ApiClient, db_session: Session) -> None:
    missing_id = uuid.uuid4()
    response = client.post(BLOCKS, json=block_payload(task_id=str(missing_id)))

    assert response.status_code == 404
    error = error_body(response)
    assert error["code"] == "not_found"
    assert error["details"]["task_id"] == str(missing_id)
    assert client.get(BLOCKS).json()["total"] == 0


def test_patch_assigning_nonexistent_task_returns_404(client: ApiClient) -> None:
    block = create_block(client)
    missing_id = uuid.uuid4()

    response = client.patch(f"{BLOCKS}/{block['id']}", json={"task_id": str(missing_id)})

    assert response.status_code == 404
    assert error_body(response)["details"]["task_id"] == str(missing_id)
    assert client.get(f"{BLOCKS}/{block['id']}").json()["task_id"] is None


def test_rejects_malformed_task_uuid(client: ApiClient) -> None:
    response = client.post(BLOCKS, json=block_payload(task_id="not-a-uuid"))

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


# --- Filtering, sorting and pagination -----------------------------------------


def test_filters_by_weekday_task_id_block_type_and_search(client: ApiClient) -> None:
    task = create_task(client, title="Filter task")
    monday_deep = create_block(client, title="Monday Deep", weekday=0, block_type="deep", task_id=task["id"])
    create_block(client, title="Monday Learning", weekday=0, block_type="learning")
    create_block(client, title="Tuesday Deep", weekday=1, block_type="deep")
    create_block(client, title="Monday Routine", weekday=0, block_type="routine")

    by_weekday = client.get(BLOCKS, params={"weekday": 0})
    assert by_weekday.status_code == 200
    assert by_weekday.json()["total"] == 3

    by_task = client.get(BLOCKS, params={"task_id": task["id"]})
    assert by_task.status_code == 200
    assert [item["id"] for item in by_task.json()["items"]] == [monday_deep["id"]]

    by_type = client.get(BLOCKS, params={"block_type": "deep"})
    assert by_type.status_code == 200
    assert by_type.json()["total"] == 2

    by_search = client.get(
        BLOCKS,
        params={"search": "  monday  ", "sort_by": "title", "sort_order": "asc"},
    )
    assert list_titles(by_search) == ["Monday Deep", "Monday Learning", "Monday Routine"]
    assert monday_deep["id"]

    combined = client.get(
        BLOCKS,
        params={"weekday": 0, "block_type": "deep", "search": "deep", "task_id": task["id"]},
    )
    assert combined.status_code == 200
    assert combined.json()["total"] == 1
    assert combined.json()["items"][0]["id"] == monday_deep["id"]


def test_search_escapes_like_wildcards(client: ApiClient) -> None:
    create_block(client, title="100% planning")
    create_block(client, title="1000 planning")
    create_block(client, title="under_score")
    create_block(client, title="underXscore")

    percent = client.get(BLOCKS, params={"search": "100%"})
    assert list_titles(percent) == ["100% planning"]

    underscore = client.get(BLOCKS, params={"search": "under_score"})
    assert list_titles(underscore) == ["under_score"]


def test_sorting_and_pagination(client: ApiClient) -> None:
    create_block(client, title="Charlie", weekday=2, start_time="10:00")
    create_block(client, title="Alpha", weekday=0, start_time="12:00")
    create_block(client, title="Bravo", weekday=1, start_time="08:00")

    by_title = client.get(BLOCKS, params={"sort_by": "title", "sort_order": "asc"})
    assert list_titles(by_title) == ["Alpha", "Bravo", "Charlie"]

    by_weekday_desc = client.get(BLOCKS, params={"sort_by": "weekday", "sort_order": "desc"})
    assert list_titles(by_weekday_desc) == ["Charlie", "Bravo", "Alpha"]

    by_start = client.get(BLOCKS, params={"sort_by": "start_time", "sort_order": "asc"})
    assert list_titles(by_start) == ["Bravo", "Charlie", "Alpha"]

    page_one = client.get(BLOCKS, params={"sort_by": "title", "sort_order": "asc", "page": 1, "page_size": 2})
    assert page_one.status_code == 200
    body_one = page_one.json()
    assert body_one["total"] == 3
    assert body_one["page"] == 1
    assert body_one["page_size"] == 2
    assert [item["title"] for item in body_one["items"]] == ["Alpha", "Bravo"]

    page_two = client.get(BLOCKS, params={"sort_by": "title", "sort_order": "asc", "page": 2, "page_size": 2})
    assert page_two.status_code == 200
    assert [item["title"] for item in page_two.json()["items"]] == ["Charlie"]
    assert page_two.json()["total"] == 3


@pytest.mark.parametrize(
    "params",
    [
        {"weekday": -1},
        {"weekday": 7},
        {"weekday": "monday"},
        {"block_type": "invalid"},
        {"task_id": "not-a-uuid"},
        {"sort_by": "not_allowed"},
        {"sort_order": "sideways"},
        {"page": 0},
        {"page_size": 101},
    ],
)
def test_rejects_invalid_list_parameters(client: ApiClient, params: dict[str, object]) -> None:
    response = client.get(BLOCKS, params=params)

    assert response.status_code == 422
    assert error_body(response)["code"] == "validation_error"


# --- Relationship behavior ------------------------------------------------------


def test_multiple_blocks_can_reference_one_task(client: ApiClient) -> None:
    task = create_task(client, title="Shared task")
    first = create_block(client, title="Morning session", weekday=0, task_id=task["id"])
    second = create_block(client, title="Evening session", weekday=2, task_id=task["id"])

    assert first["task_id"] == task["id"]
    assert second["task_id"] == task["id"]
    listed = client.get(BLOCKS, params={"task_id": task["id"]})
    assert listed.status_code == 200
    assert listed.json()["total"] == 2


def test_deleting_task_preserves_blocks_and_clears_task_id(client: ApiClient, db_session: Session) -> None:
    task = create_task(client, title="Task to delete")
    block = create_block(client, title="Preserved block", task_id=task["id"])

    response = client.delete(f"{TASKS}/{task['id']}")
    assert response.status_code == 204

    fetched = client.get(f"{BLOCKS}/{block['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["task_id"] is None
    assert fetched.json()["title"] == "Preserved block"
    assert client.get(f"{TASKS}/{task['id']}").status_code == 404

    db_session.expire_all()
    stored = db_session.get(ScheduleBlock, uuid.UUID(str(block["id"])))
    assert stored is not None
    assert stored.task_id is None


def test_deleting_block_does_not_delete_associated_task(client: ApiClient) -> None:
    task = create_task(client, title="Keep my task")
    block = create_block(client, title="Temporary block", task_id=task["id"])

    response = client.delete(f"{BLOCKS}/{block['id']}")
    assert response.status_code == 204

    fetched = client.get(f"{TASKS}/{task['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["title"] == "Keep my task"


def test_standalone_blocks_remain_independent(client: ApiClient) -> None:
    standalone = create_block(client, title="Standalone")
    task = create_task(client, title="Other task")
    linked = create_block(client, title="Linked", task_id=task["id"])

    assert standalone["task_id"] is None
    assert client.get(f"{BLOCKS}/{standalone['id']}").status_code == 200
    assert client.delete(f"{BLOCKS}/{standalone['id']}").status_code == 204
    assert client.get(f"{BLOCKS}/{linked['id']}").status_code == 200
    assert client.get(f"{TASKS}/{task['id']}").status_code == 200


# --- Migration compatibility ----------------------------------------------------


def test_migration_upgrade_and_downgrade_isolated(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    db_file = tmp_path / "schedule-blocks-migration.db"
    database_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setattr(settings, "database_url", database_url)

    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))

    command.upgrade(config, PARENT_REVISION)
    engine = create_engine(database_url)
    task_id = uuid.uuid4()
    timestamp = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)
    try:
        with engine.begin() as connection:
            connection.execute(
                Task.__table__.insert().values(
                    id=task_id,
                    title="Preserved task",
                    description="Must survive schedule block migrations",
                    status=TaskStatus.todo,
                    priority=TaskPriority.medium,
                    due_date=None,
                    due_time=None,
                    project_id=None,
                    created_at=timestamp,
                    updated_at=timestamp,
                )
            )
    finally:
        engine.dispose()

    command.upgrade(config, SCHEDULE_BLOCK_REVISION)
    engine = create_engine(database_url)
    try:
        inspector = inspect(engine)
        assert "schedule_blocks" in inspector.get_table_names()

        columns = {column["name"]: column for column in inspector.get_columns("schedule_blocks")}
        assert set(columns) == {
            "id",
            "title",
            "block_type",
            "weekday",
            "start_time",
            "duration_minutes",
            "task_id",
            "created_at",
            "updated_at",
        }
        assert columns["title"]["type"].length == 200
        assert columns["title"]["nullable"] is False
        assert columns["weekday"]["nullable"] is False
        assert columns["start_time"]["nullable"] is False
        assert columns["duration_minutes"]["nullable"] is False
        assert columns["task_id"]["nullable"] is True
        assert columns["created_at"]["nullable"] is False
        assert columns["updated_at"]["nullable"] is False
        assert inspector.get_pk_constraint("schedule_blocks")["constrained_columns"] == ["id"]

        foreign_keys = inspector.get_foreign_keys("schedule_blocks")
        assert len(foreign_keys) == 1
        assert foreign_keys[0]["constrained_columns"] == ["task_id"]
        assert foreign_keys[0]["referred_table"] == "tasks"
        assert foreign_keys[0]["referred_columns"] == ["id"]
        assert foreign_keys[0]["options"].get("ondelete") == "SET NULL"

        indexes = {index["name"]: index for index in inspector.get_indexes("schedule_blocks")}
        assert indexes["ix_schedule_blocks_weekday_start_time"]["column_names"] == [
            "weekday",
            "start_time",
        ]
        assert indexes["ix_schedule_blocks_task_id"]["column_names"] == ["task_id"]

        checks = inspector.get_check_constraints("schedule_blocks")
        check_sql = " ".join(constraint["sqltext"] for constraint in checks)
        assert "weekday" in check_sql and "0" in check_sql and "6" in check_sql
        assert "duration_minutes" in check_sql
        assert all(word in check_sql for word in ("deep", "learning", "routine", "project"))

        block_id = uuid.uuid4()
        with engine.begin() as connection:
            connection.execute(
                ScheduleBlock.__table__.insert().values(
                    id=block_id,
                    title="Migrated block",
                    block_type=ScheduleBlockType.deep,
                    weekday=0,
                    start_time=time(9, 0),
                    duration_minutes=60,
                    task_id=task_id,
                    created_at=timestamp,
                    updated_at=timestamp,
                )
            )
        with engine.connect() as connection:
            row = connection.execute(
                select(ScheduleBlock.__table__).where(ScheduleBlock.__table__.c.id == block_id)
            ).one()
            assert row.title == "Migrated block"
            assert row.task_id == task_id
            preserved_title = connection.execute(
                select(Task.__table__.c.title).where(Task.__table__.c.id == task_id)
            ).scalar_one()
            assert preserved_title == "Preserved task"
    finally:
        engine.dispose()

    command.downgrade(config, PARENT_REVISION)
    engine = create_engine(database_url)
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert "schedule_blocks" not in tables
        assert {"tasks", "tags", "task_tags", "projects", "project_milestones"} <= tables
        with engine.connect() as connection:
            preserved_title = connection.execute(
                select(Task.__table__.c.title).where(Task.__table__.c.id == task_id)
            ).scalar_one()
            assert preserved_title == "Preserved task"
    finally:
        engine.dispose()

    command.upgrade(config, SCHEDULE_BLOCK_REVISION)
    engine = create_engine(database_url)
    try:
        assert "schedule_blocks" in inspect(engine).get_table_names()
    finally:
        engine.dispose()
