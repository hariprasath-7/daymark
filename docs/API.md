# API

This document grows one phase at a time. It records conventions now and endpoint
catalogs as each phase lands. No endpoints exist yet beyond the health probe
planned for Task 0.2.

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
| `q` | Free-text search across the resource's searchable fields |
| `sort` | Sort key, `-` prefix for descending (`-due_at`) |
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

## Endpoint catalog

| Phase | Resource | Status |
| --- | --- | --- |
| 0.2 | `GET /health`, `GET /` | done |
| 1 | `POST/GET /api/v1/tasks`, `GET/PATCH/DELETE /api/v1/tasks/{task_id}` | done |
| 1 | `PATCH` validation, pagination (`page`, `page_size`) | done |
| 1 | `/tags`, subtasks, checklists, recurrence | pending |
| 2 | `/projects`, `/projects/{id}/milestones` | pending |
| 3 | `/schedule-blocks` | pending |
| 4 | `/learning-paths`, `/modules`, `/topics`, `/subtopics`, `/activities` | pending |
| 5 | `/dsa-problems`, `/dsa-problems/{id}/attempts` | pending |
| 6 | `/habits`, `/habit-logs`, `/focus-sessions` | pending |
| 7 | `/notes`, `/entity-links` | pending |
| 8 | `/analytics/*` | pending |
| 9 | `/settings`, `/export`, `/import` | pending |

## Tasks

Implemented in Phase 1. Fields: `id` (uuid), `title`, `description`, `status`
(`todo` \| `in_progress` \| `done`), `priority` (`low` \| `medium` \| `high`),
`due_date`, `due_time`, `created_at`, `updated_at`.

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
