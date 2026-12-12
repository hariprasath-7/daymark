# Architecture

DAYMARK is a single-user personal productivity and learning tracker. One React SPA
talks to one FastAPI service backed by PostgreSQL. There is no authentication in
v1: every endpoint operates on one implicit workspace.

## Layers

```
Browser (React SPA)
  |  /api/v1/*  (JSON)
  v
FastAPI router        app/api/routers/<domain>.py   validation, status codes, pagination
  v
Service               app/services/<domain>.py      business rules: recurrence, rollups, streaks
  v
Model                 app/models/<domain>.py        SQLAlchemy 2.0 typed declarative
  v
PostgreSQL
```

Routers never contain business rules. Services never build HTTP responses. Models
never perform queries outside their own aggregate.

## Backend conventions

- Routes: `/api/v1/<resource>`, plural kebab-case (`/api/v1/dsa-problems`).
- List endpoints accept `q`, domain filters, `sort` (`-due_at` = descending),
  and `page` / `page_size`, returning `{ items, total, page, page_size }`.
- Payloads use separate Pydantic v2 `Create`, `Update`, and `Read` models. `Read`
  models may embed computed fields (progress, streak, next occurrence).
- Errors use one envelope: `{ "error": { "code", "message", "details" } }`.
  FastAPI's native 422 validation output is normalized to this shape.
- All timestamps are stored in UTC. Day-bucketed data (habit logs, daily reviews)
  uses `date` columns. Timetable slots store a weekday plus local `HH:MM` and are
  interpreted with the user's stored timezone preference.

## Cross-domain linking

Primary relations use real foreign keys, because they carry integrity guarantees
that matter (`task.project_id`, `task.topic_id`, `task.problem_id`,
`schedule_block.task_id`, `focus_session.task_id`, `focus_session.topic_id`).

Anything-to-anything attachment (a note on a project, a resource on a subtopic)
goes through a single polymorphic `entity_links` table. One mechanism, no
combinatorial join tables.

## Derived values

Learning progress is never stored. Only leaf activities hold a status; module,
topic, and path percentages are computed in the service layer from their
descendants, so they cannot drift out of sync. The same rule applies to habit
streaks (computed from `habit_logs`) and analytic rollups (computed on read).

## Recurrence

Recurring tasks and schedule blocks store a compact JSON rule (`freq`, `interval`,
`by_weekday`, `until`, `count`) limited to daily, weekly, and monthly. Occurrences
are materialized per instance: completing one spawns the next. No infinite
pre-generation.

## Frontend conventions

Feature-sliced. Each domain owns an `api.ts` (typed client functions) and a
`hooks.ts` (TanStack Query queries and mutations). Components never call `fetch`
directly and never build URLs inline. Shared primitives live in
`components/ui/`, shell chrome in `components/layout/`.

Server state lives in TanStack Query. Local UI state stays in component state.
Optimistic updates are used only where they are cheap and reversible: task
completion, checklist toggles, drag-and-drop ordering.

## Repository layout

```
backend/app/{core,models,schemas,services,api/routers}
backend/alembic/{env.py,versions}
backend/tests
frontend/src/{app,components/ui,components/layout,features,lib,styles}
docs/
scripts/
docker-compose.yml
```

## Quality gates

Every task must pass all of the following before it is considered done:

- Backend: `ruff check`, `pytest`
- Frontend: `eslint`, `tsc --noEmit`, `vitest`, `vite build`
- UI tasks additionally: manual check at 1280 px and 390 px
- Docs updated and one conventional commit per task
