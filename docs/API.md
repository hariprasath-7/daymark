# API

This document grows one phase at a time. It records conventions and the endpoint
catalog as each phase lands. Currently implemented: the meta routes (`GET /`,
`GET /health`), the Tasks CRUD API with search, filtering, sorting and
pagination, the Tags CRUD and task-tag assignment API, the Projects and
project-milestones API, and the Schedule Blocks API with the weekly Timetable
frontend integration.

## Base path

```
/api/v1
```

## Conventions

### Response shape for collections

```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "page_size": 25
}
```

### Query parameters for list endpoints

| Parameter | Meaning |
| --- | --- |
| `search` | Case-insensitive partial text search across the resource's searchable fields |
| `sort_by` | Sort field from the resource's allowlist |
| `sort_order` | Sort direction: `asc` or `desc` |
| `page` | 1-based page number, default `1` |
| `page_size` | Items per page, default `25`, max `100` |
| domain filters | e.g. `status`, `priority`, `tag`, `project_id`, `due_before` |

### Error envelope

```json
{
  "error": {
    "code": "not_found",
    "message": "Task does not exist.",
    "details": {}
  }
}
```

FastAPI validation errors (422) are normalized into this shape so the frontend
has a single error path.

### Time

All timestamps are ISO 8601 UTC (`2026-12-12T06:30:00Z`). Date-only fields use
`YYYY-MM-DD`. Clients convert to local time for display only.

Schedule block `start_time` is the exception: it is a browser-local wall-clock
time stored as `HH:MM` with no timezone or UTC conversion.

## Endpoint catalog

| Phase | Resource | Status |
| --- | --- | --- |
| 0.2 | `GET /`, `GET /health` (static liveness at the root path; no DB probe yet) | done |
| 1 | `POST/GET /api/v1/tasks`, `GET/PATCH/DELETE /api/v1/tasks/{task_id}` | done |
| 1 | Listing query support on `GET /api/v1/tasks`: pagination, `search`, `status`/`priority` filters, `sort_by`/`sort_order` | done |
| 1 | Tag CRUD (`/api/v1/tags`) and task-tag assignment (`/api/v1/tasks/{task_id}/tags`) | done |
| 1 | subtasks, checklists, recurrence | pending |
| 2 | Projects CRUD (`/api/v1/projects`) | done |
| 2 | Project milestones (`/api/v1/projects/{project_id}/milestones`) | done |
| 2 | Task-project linking (`project_id` on tasks) | done |
| 3 | `/schedule-blocks` | done — CRUD API and weekly timetable UI (create/edit/delete); drag-and-drop, unscheduled backlog, carry-over and recurrence configuration pending |
| 4 | `/learning-paths`, `/modules`, `/topics`, `/subtopics`, `/activities` | pending |
| 5 | `/dsa-problems`, `/dsa-problems/{id}/attempts` | pending |
| 6 | `/habits`, `/habit-logs`, `/focus-sessions` | pending |
| 7 | `/notes`, `/entity-links` | pending |
| 8 | `/analytics/*` | pending |
| 9 | `/settings`, `/export`, `/import` | pending |

## Tasks

Implemented in Phase 1. Fields: `id` (uuid), `title`, `description`, `status`
(`todo` \| `in_progress` \| `done`), `priority` (`low` \| `medium` \| `high`),
`due_date`, `due_time`, `project_id` (nullable project UUID), `created_at`,
`updated_at`.

```
POST   /api/v1/tasks            -> 201
GET    /api/v1/tasks            -> 200 {items, total, page, page_size}
GET    /api/v1/tasks/{id}       -> 200 | 404
PATCH  /api/v1/tasks/{id}       -> 200 | 404   (omitted fields are unchanged)
DELETE /api/v1/tasks/{id}       -> 204 | 404
```

`page` defaults to 1, `page_size` defaults to 25 and is capped at 100. A
malformed UUID returns 422; a missing task returns 404, both in the standard
error envelope.

`project_id` is optional and nullable on `TaskCreate` and `TaskUpdate` and is
returned on `TaskRead`. `POST /api/v1/tasks` accepts `project_id` to link a new
task to an existing project. On `PATCH /api/v1/tasks/{id}`, omitting
`project_id` leaves the current link unchanged, sending a project UUID
reassigns it, and sending `null` clears it. Assigning a task to a nonexistent
project returns HTTP 404 with the standard error envelope and
`details.project_id`. A malformed project UUID returns HTTP 422 with the
standard `validation_error` envelope.

### Listing query parameters

`GET /api/v1/tasks` supports optional search, filter and sorting parameters in
addition to pagination:

| Parameter | Values | Default | Notes |
| --- | --- | --- | --- |
| `search` | text | omitted | Case-insensitive partial match on `title` and `description`. Leading/trailing whitespace is ignored; empty or whitespace-only values behave like no search. `NULL` descriptions are handled safely. |
| `status` | `todo`, `in_progress`, `done` | omitted | Exact status filter. |
| `priority` | `low`, `medium`, `high` | omitted | Exact priority filter. |
| `project_id` | UUID | omitted | Exact project filter. Tasks linked to that project are returned; unlinked tasks are excluded. Malformed UUIDs return 422. |
| `sort_by` | `created_at`, `updated_at`, `due_date`, `priority`, `status`, `title` | `created_at` | Allowlisted task field. |
| `sort_order` | `asc`, `desc` | `desc` | Sort direction. |
| `page` | integer >= 1 | `1` | 1-based page number. |
| `page_size` | integer 1-100 | `25` | Maximum 100. |

- Search and filters combine with AND semantics and are applied in SQL before
  counting and pagination; `total` is the count of matching rows.
- Sorting is applied before pagination with `id ASC` as a deterministic
  secondary tie-breaker. Null `due_date` values sort last for both directions.
- The default request (no query parameters) preserves the original
  `created_at DESC, id ASC` ordering.
- Invalid `status`, `priority`, `project_id`, `sort_by` or `sort_order` values,
  and invalid pagination values, return HTTP 422 with the standard
  `validation_error` envelope.
- Search text is matched literally with parameterized SQL; `%` and `_` are
  escaped rather than treated as wildcards.
- `project_id` combines with `search`, `status`, `priority`, sorting and
  pagination using AND semantics.

Example requests:

```
GET /api/v1/tasks?search=release&status=todo&priority=high&page=1&page_size=10
GET /api/v1/tasks?project_id=8c8f0c1f-7f9a-4b17-9c15-6a7f6f8d9a01
GET /api/v1/tasks?project_id=8c8f0c1f-7f9a-4b17-9c15-6a7f6f8d9a01&status=todo&search=auth&sort_by=title&sort_order=asc
GET /api/v1/tasks?sort_by=due_date&sort_order=asc&search=migration
GET /api/v1/tasks?sort_by=title&sort_order=desc&page=2&page_size=25
```

Search, filter and sort UI controls are implemented in the Tasks page.

## Tags

Implemented in Phase 1 (backend foundation). Tags are reusable labels shared
across tasks through the `task_tags` association table. Tag fields: `id`
(uuid), `name`, `normalized_name`, `created_at`, `updated_at`.

```
POST   /api/v1/tags                              -> 201 | 409 | 422
GET    /api/v1/tags                              -> 200 {items, total, page, page_size}
GET    /api/v1/tags/{tag_id}                     -> 200 | 404
PATCH  /api/v1/tags/{tag_id}                     -> 200 | 404 | 409 | 422
DELETE /api/v1/tags/{tag_id}                     -> 204 | 404
GET    /api/v1/tasks/{task_id}/tags              -> 200 {task_id, items, total} | 404
POST   /api/v1/tasks/{task_id}/tags              -> 200 {task_id, items, total} | 404 | 422
DELETE /api/v1/tasks/{task_id}/tags/{tag_id}     -> 204 | 404
```

### Tag validation and normalization

- `name` is required on create and rename. Leading and trailing whitespace is
  trimmed and internal whitespace runs are collapsed to a single space in the
  stored `name`; the name must contain 1–50 characters after normalization.
- `normalized_name` is the case-insensitive uniqueness key (`casefold()` of the
  normalized name). Creating or renaming a tag to an existing normalized name
  returns HTTP 409 with the standard error envelope and
  `details.normalized_name`. Renaming a tag to its own name with different
  casing is allowed.
- Empty, whitespace-only, overlong, missing or malformed names return HTTP 422
  with the standard `validation_error` envelope.
- `GET /api/v1/tags` is ordered by `normalized_name ASC, id ASC`, with `page`
  defaulting to 1 and `page_size` defaulting to 25 (max 100). Invalid pagination
  values return 422.
- A malformed UUID returns 422; a missing tag or task returns 404 with
  `details.tag_id` or `details.task_id` in the standard error envelope.

### Task-tag assignment semantics

- `POST /api/v1/tasks/{task_id}/tags` accepts
  `{"tag_ids": ["<uuid>", ...]}` with at least one tag ID. All referenced tags
  and the task must exist; no tags are created automatically. A missing task or
  tag returns 404 and the operation is atomic (no partial assignment).
- Assignment is idempotent: duplicate IDs in the request and tags already
  associated with the task are ignored without creating duplicate association
  rows.
- `GET /api/v1/tasks/{task_id}/tags` and the `POST` response both return the
  task's complete associated tags as `{ "task_id", "items", "total" }`, ordered
  by `normalized_name ASC, id ASC`.
- `DELETE /api/v1/tasks/{task_id}/tags/{tag_id}` removes one association and
  returns 204; removing a tag that is not assigned to the task returns 404 with
  `details.task_id` and `details.tag_id`.
- Deleting a tag removes its task associations and leaves tasks intact. Deleting
  a task removes its task-tag associations and leaves the reusable tags intact.

Example requests and responses:

```
POST /api/v1/tags
{"name": "  Home   Work  "}
-> 201
{"id": "6f1c...", "name": "Home Work", "normalized_name": "home work",
 "created_at": "...", "updated_at": "..."}

GET /api/v1/tags?page=1&page_size=25
-> 200 {"items": [...], "total": 1, "page": 1, "page_size": 25}

PATCH /api/v1/tags/{tag_id}
{"name": "Work"}
-> 200 {"id": "...", "name": "Work", "normalized_name": "work", ...}

POST /api/v1/tasks/{task_id}/tags
{"tag_ids": ["6f1c...", "a82d..."]}
-> 200 {"task_id": "...", "items": [...], "total": 2}

DELETE /api/v1/tasks/{task_id}/tags/{tag_id}
-> 204
```

Frontend tag controls are implemented in the Tasks page (create/edit tag
selectors, task-row chips and the tag management dialog).

## Projects

Implemented across the Phase A–E Projects work (backend, database migrations and
frontend). Projects are containers for ordered milestones. Fields: `id` (uuid),
`title` (trimmed, 1–200 characters),
`description` (optional, max 2000 characters), `status` (`planning` \| `active`
\| `shipped`, default `planning`), `repo_url` (optional HTTP/HTTPS URL, max 500
characters), `tech_stack` (JSON list of up to 30 non-blank strings, each max 50
characters, default `[]`), `deadline` (optional `YYYY-MM-DD`), `created_at`,
`updated_at`, and embedded ordered `milestones`.

```
POST   /api/v1/projects                                      -> 201 | 422
GET    /api/v1/projects                                      -> 200 {items, total, page, page_size}
GET    /api/v1/projects/{project_id}                         -> 200 | 404 | 422
PATCH  /api/v1/projects/{project_id}                         -> 200 | 404 | 422
DELETE /api/v1/projects/{project_id}                         -> 204 | 404 | 422

GET    /api/v1/projects/{project_id}/milestones              -> 200 {project_id, items, total} | 404
POST   /api/v1/projects/{project_id}/milestones              -> 201 | 404 | 422
PATCH  /api/v1/projects/{project_id}/milestones/{milestone_id} -> 200 | 404 | 422
DELETE /api/v1/projects/{project_id}/milestones/{milestone_id} -> 204 | 404 | 422
```

Project responses include computed read-only fields derived from the milestone
rows:

| Field | Meaning |
| --- | --- |
| `milestones` | Ordered milestones: `position ASC`, `created_at ASC`, `id ASC` |
| `milestones_total` | Number of milestones on the project |
| `milestones_completed` | Number of milestones with `is_completed = true` |
| `progress_percent` | `milestones_completed / milestones_total * 100`, rounded half-up to an integer; `0` when there are no milestones |

Progress and counts are never stored. The list endpoint loads the page of
projects and all of their milestones in a fixed number of queries (no per-project
queries).

### Project listing query parameters

`GET /api/v1/projects` supports optional search, filter, sort and pagination
parameters:

| Parameter | Values | Default | Notes |
| --- | --- | --- | --- |
| `search` | text | omitted | Case-insensitive partial match on `title` and `description`. Leading/trailing whitespace is ignored; empty or whitespace-only values behave like no search. `NULL` descriptions are handled safely. `%` and `_` are matched literally. |
| `status` | `planning`, `active`, `shipped` | omitted | Exact status filter. |
| `sort_by` | `created_at`, `updated_at`, `title`, `status`, `deadline` | `created_at` | Allowlisted project field. |
| `sort_order` | `asc`, `desc` | `desc` | Sort direction. |
| `page` | integer >= 1 | `1` | 1-based page number. |
| `page_size` | integer 1-100 | `25` | Maximum 100. |

- Search and status filters combine with AND semantics and are applied in SQL
  before counting and pagination.
- Sorting uses `id ASC` as a deterministic secondary tie-breaker. Null
  `deadline` values sort last for both directions.
- Invalid `status`, `sort_by`, `sort_order`, pagination values or malformed
  UUIDs return HTTP 422 with the standard `validation_error` envelope.
- A missing project returns HTTP 404 with `details.project_id`.

### Project update semantics

- `PATCH /api/v1/projects/{project_id}` accepts any subset of `title`,
  `description`, `status`, `repo_url`, `tech_stack` and `deadline`; omitted
  fields are unchanged.
- `title`, `status` and `tech_stack` may be omitted but may not be explicitly
  set to `null`.
- `description`, `repo_url` and `deadline` may be explicitly set to `null` to
  clear them. A blank/whitespace-only `repo_url` is normalized to `null`.
- A blank or overlong title, invalid status, invalid/non-HTTP(S) `repo_url`,
  invalid `tech_stack` item or invalid date returns HTTP 422.
- `DELETE /api/v1/projects/{project_id}` deletes the project, cascades to its
  milestones via `ON DELETE CASCADE`, and unlinks associated tasks by setting
  `tasks.project_id` to `NULL` (`ON DELETE SET NULL`). Tasks and their tags are
  preserved and remain available in `/api/v1/tasks` without a project.

### Milestones

Milestone fields: `id` (uuid), `project_id` (uuid), `title` (trimmed, 1–200
characters), `is_completed` (boolean, default `false`), `position` (integer >=
0), `created_at`, `updated_at`.

- `POST /api/v1/projects/{project_id}/milestones` accepts `title`, optional
  `is_completed` and optional non-negative `position`. When `position` is
  omitted, the milestone is appended at `max(existing position) + 1`, or `0`
  when the project has no milestones.
- `GET /api/v1/projects/{project_id}/milestones` returns
  `{"project_id", "items", "total"}` ordered by `position ASC`, `created_at
  ASC`, `id ASC`.
- `PATCH /api/v1/projects/{project_id}/milestones/{milestone_id}` accepts any
  subset of `title`, `is_completed` and `position`; omitted fields are
  unchanged. Explicit `null` for these fields returns HTTP 422.
- Milestone ownership is enforced: a milestone ID belonging to another project
  is treated as missing and returns HTTP 404 with `details.project_id` and
  `details.milestone_id`.
- `DELETE /api/v1/projects/{project_id}/milestones/{milestone_id}` returns 204
  and removes only that milestone. Missing milestones return 404 with the
  standard error envelope.

Tasks link to projects through the nullable `tasks.project_id` foreign key
(`ON DELETE SET NULL`). Use `project_id` on task create/update to assign,
reassign or clear a project, and use `GET /api/v1/tasks?project_id=<UUID>` to
list a project's tasks. Project responses contain milestone counts and progress;
task counts are derived separately from the Tasks API.

### Projects ↔ Tasks frontend integration

- **Task create/edit dialogs** include a Project selector loaded from
  `GET /api/v1/projects` (first 100 projects ordered by title). Selecting
  **No project** omits `project_id` on create and sends explicit
  `project_id: null` on update when clearing an existing assignment. Editing
  unrelated task fields without changing the selector omits `project_id` so the
  existing link is preserved. If the project lookup fails while editing an
  assigned task, the selector keeps the task's current project and saving other
  fields still preserves it.
- **Tasks filtering** uses `GET /api/v1/tasks?project_id=<UUID>` and combines
  with `search`, `status`, `priority`, sorting and pagination. The filter panel
  lists **All projects** plus real projects by title. The backend currently
  supports exact `project_id` filtering only; filtering tasks whose
  `project_id IS NULL` is not supported, so the UI intentionally has no
  "Unassigned" option.
- **Task rows** show the linked project title as a badge linking to
  `/projects/{project_id}`. Unassigned tasks show no project badge. Project
  titles are resolved from the projects list query; if that query fails, task
  rows remain usable without badges and the filter shows a retry action.
- **Project cards and detail** show linked tasks through the same Tasks API
  (`project_id` filter), and completion checkboxes update tasks through
  `PATCH /api/v1/tasks/{task_id}`. Creating, editing, reassigning or clearing a
  task refreshes task lists and affected project detail views through the
  existing TanStack Query task/project keys. Deleting a project removes its
  milestones and refreshes project lists/details and task lists; linked tasks
  remain and display as unassigned after the backend `ON DELETE SET NULL`
  behavior.
- **Project detail route** treats both a missing project (`404`) and a malformed
  project ID (`422` validation error) as **Project not found** without offering
  a retry that cannot succeed.

## Schedule Blocks

Schedule blocks power the weekly Timetable (`/timetable`). Blocks are recurring
weekly entries keyed by weekday and local wall-clock time; there are no date
occurrences, timezone conversions, automatic carry-over or automatic
rescheduling.

Fields: `id` (uuid), `title` (trimmed, 1–200 characters), `block_type`,
`weekday` (integer), `start_time` (`HH:MM`), `duration_minutes` (integer),
`task_id` (nullable task UUID), `created_at`, `updated_at`.

### Enum values

`block_type` is one of:

| Value | Meaning |
| --- | --- |
| `deep` | Deep work |
| `learning` | Learning |
| `routine` | Routine |
| `project` | Project work |

### Weekday and time semantics

- `weekday` maps Monday = `0`, Tuesday = `1`, Wednesday = `2`, Thursday = `3`,
  Friday = `4`, Saturday = `5`, Sunday = `6`. Allowed values are `0` through
  `6`; values outside the range return HTTP 422.
- `start_time` is browser-local wall-clock time in strict 24-hour `HH:MM`
  format (`00:00`–`23:59`). Inputs such as `9:00`, `09:00:00`, `24:00`,
  `09:60` or strings with surrounding whitespace return HTTP 422. Responses
  return `HH:MM` only.
- No timezone is stored and no UTC conversion is applied.
- `duration_minutes` must be a positive integer (JSON integer, not a numeric
  string). A block must satisfy `start_time + duration_minutes <= 24:00`:
  `09:00` + `60` and `23:30` + `30` are valid; `23:30` + `60` is invalid and
  returns HTTP 422. PATCH requests that create a crossing by changing only one
  of `start_time` or `duration_minutes` against the existing stored value also
  return HTTP 422.

### Endpoints

```
POST   /api/v1/schedule-blocks                 -> 201 | 404 | 422
GET    /api/v1/schedule-blocks                 -> 200 {items, total, page, page_size}
GET    /api/v1/schedule-blocks/{block_id}      -> 200 | 404 | 422
PATCH  /api/v1/schedule-blocks/{block_id}      -> 200 | 404 | 422
DELETE /api/v1/schedule-blocks/{block_id}      -> 204 | 404 | 422
```

- `POST` requires `title`, `block_type`, `weekday`, `start_time` and
  `duration_minutes`; `task_id` is optional and defaults to `null`.
- `PATCH` accepts any subset of the fields. Omitted fields are unchanged;
  `task_id: null` clears the task association. Explicit `null` for `title`,
  `block_type`, `weekday`, `start_time` or `duration_minutes` returns HTTP 422.
- A missing block returns HTTP 404 with `details.block_id`. Malformed UUID path
  or query parameters return HTTP 422 with the standard `validation_error`
  envelope.
- A nonexistent `task_id` on create or update returns HTTP 404 with
  `details.task_id`. Multiple schedule blocks may reference the same task.
- A schedule block may exist without a linked task. Project information is not
  stored on schedule blocks; it is derived through the linked task.

### Listing query parameters

`GET /api/v1/schedule-blocks` supports:

| Parameter | Values | Default | Notes |
| --- | --- | --- | --- |
| `search` | text | omitted | Case-insensitive partial match on `title`; leading/trailing whitespace is ignored and empty/whitespace-only values behave like no search. `%` and `_` are matched literally. |
| `weekday` | integer `0`–`6` | omitted | Exact weekday filter. |
| `task_id` | UUID | omitted | Exact linked-task filter; malformed UUIDs return 422. |
| `block_type` | `deep`, `learning`, `routine`, `project` | omitted | Exact block type filter. |
| `sort_by` | `created_at`, `updated_at`, `weekday`, `start_time`, `title`, `block_type`, `duration_minutes` | `created_at` | Allowlisted block field. |
| `sort_order` | `asc`, `desc` | `desc` | Sort direction. |
| `page` | integer >= 1 | `1` | 1-based page number. |
| `page_size` | integer 1–100 | `25` | Maximum 100. |

- Search and filters combine with AND semantics and are applied before counting
  and pagination.
- Sorting uses `id ASC` as the deterministic secondary tie-breaker.
- Invalid filter, sort or pagination values return HTTP 422 with the standard
  `validation_error` envelope.

### Task deletion behavior

`tasks.id` is referenced by `schedule_blocks.task_id` with
`ON DELETE SET NULL`. Deleting a task sets the linked blocks' `task_id` to
`NULL` and preserves the schedule blocks. Deleting a schedule block does not
delete or modify its associated task.

### Timetable frontend integration

The `/timetable` page loads every schedule-block page sorted by weekday and
start time, then renders a Monday–Sunday weekly grid using browser-local wall
clock times. Block height represents duration, overlapping blocks are placed
side by side, and the visible time axis extends to include blocks outside the
default 6 AM–11 PM range. A mobile day selector switches the visible weekday.

The frontend provides create, edit and delete dialogs, shows loading, empty and
error/retry states, displays block-type totals, and uses the existing Tasks
query for the optional linked-task selector. Linked task titles navigate to
`/tasks`; standalone blocks have no task link. Editing sends only changed
fields, including explicit `task_id: null` when clearing an association, and
create/update/delete refresh both normal and weekly `allPages` schedule-block
caches. Deleting a task also invalidates schedule-block caches because linked
blocks become standalone.

Deferred features (not implemented): drag-and-drop rescheduling, an
unscheduled-task backlog, unfinished-block/task carry-over, recurrence rules
beyond the weekly weekday block, and calendar date occurrences.
