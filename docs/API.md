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
| 0.2 | `GET /health` | planned |
| 1 | `/tasks`, `/tasks/{id}`, nested checklist items | pending |
| 1 | `/tags` | pending |
| 2 | `/projects`, `/projects/{id}/milestones` | pending |
| 3 | `/schedule-blocks` | pending |
| 4 | `/learning-paths`, `/modules`, `/topics`, `/subtopics`, `/activities` | pending |
| 5 | `/dsa-problems`, `/dsa-problems/{id}/attempts` | pending |
| 6 | `/habits`, `/habit-logs`, `/focus-sessions` | pending |
| 7 | `/notes`, `/entity-links` | pending |
| 8 | `/analytics/*` | pending |
| 9 | `/settings`, `/export`, `/import` | pending |
