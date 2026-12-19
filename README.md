# DAYMARK

A personal productivity and learning tracker: tasks, projects, timetable, learning
paths, DSA problem tracking, habits, focus sessions, notes, and analytics in one
premium-quality web app.

Status: **Phase 3 Schedule Blocks and Weekly Timetable implemented through Phase 3B.5; Phase 2 Projects complete (Phases A–E); Phase 1 Tasks and Tags implemented; remaining modules planned.** The repository contains a working FastAPI + PostgreSQL backend and a React application using the Midnight Pulse visual direction. Tasks, Tags, Projects and the weekly Timetable are connected to real API data; the dashboard still uses demo data, and learning, DSA, habits, notes and analytics modules are not implemented yet. Timetable drag-and-drop rescheduling, an unscheduled-task backlog, unfinished-task carry-over and recurrence beyond weekly weekday blocks are not implemented yet.

## Current implementation

- **Backend foundation** — FastAPI app, settings, SQLAlchemy engine/session,
  shared error envelope, and meta routes (`GET /`, `GET /health`). `/health` is
  a static liveness probe.
- **Tasks API** — CRUD at `/api/v1/tasks` with validation, pagination,
  not-found handling, search, status/priority/project filters, allowlisted
  sorting, and task-tag assignment. Subtasks, checklists, ordering and
  recurrence are not implemented yet.
- **Tags API** — Tag CRUD at `/api/v1/tags` and task-tag assignment at
  `/api/v1/tasks/{task_id}/tags`, with standard error envelopes and tests.
- **Projects API** — Projects and milestone CRUD at `/api/v1/projects` with
  search, status filter, allowlisted sorting, pagination, computed milestone
  progress, milestone ownership checks, and `ON DELETE SET NULL` task linking.
- **Schedule Blocks API** — Weekly recurring timetable blocks at
  `/api/v1/schedule-blocks` with strict weekday/time/duration validation,
  midnight-crossing prevention, optional linked tasks, allowlisted sorting,
  filters, search and pagination. Deleting a task clears linked block
  `task_id` values while preserving the blocks.
- **Database foundation** — PostgreSQL 16 via Docker Compose and Alembic
  migrations for tasks, tags/task_tags, projects/project_milestones,
  `tasks.project_id` and `schedule_blocks` (current head `e5a7c9d2f4b6`).
- **Frontend foundation** — Vite + React + TypeScript, Tailwind CSS v4,
  Tailwind design tokens for Midnight Pulse, responsive app shell, routing,
  TanStack Query provider, typed API client, and a demo-data dashboard. The
  dashboard is not connected to the API yet.
- **Tasks frontend** — `/tasks` provides task create/edit/delete dialogs,
  search/status/priority/project filters, sorting, pagination, tag selection,
  tag management, and project badges linking to project details.
- **Projects frontend** — `/projects` provides a responsive project card grid
  with search/status filters, sorting, pagination, create/edit/delete dialogs,
  technology chips, deadlines and milestone progress; `/projects/:projectId`
  shows project details, milestone management and linked tasks.
- **Timetable frontend** — `/timetable` renders a weekly Monday–Sunday grid
  with local-time positioning, duration-based block heights, side-by-side
  overlap layout, mobile day selector, block-type totals, and create/edit/delete
  dialogs with optional linked tasks. Standalone blocks, server validation
  errors and pending/retry states are supported; linked task titles navigate
  to `/tasks`.
- **Other modules** — Learning, DSA, Habits, Notes and Settings render
  placeholder routes. Analytics is planned but does not have its own route yet.

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS v4, Radix Dialog, shared Button/Panel/form primitives, Lucide icons |
| Backend | Python, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2 |
| Database | PostgreSQL 16 |
| Testing | pytest (backend), Vitest + Testing Library (frontend) |
| Deployment | Docker + Docker Compose (PostgreSQL service currently; nginx/API web services planned) |

## Repository layout

```
daymark/
  backend/            FastAPI service
    app/
      api/routers/    HTTP routers, one module per domain
      core/           settings, database engine, shared dependencies
      models/         SQLAlchemy ORM models
      schemas/        Pydantic request/response models
      services/       Business logic (recurrence, rollups, streaks)
    alembic/          Migration environment and versions
    tests/            pytest suite
  frontend/           React SPA
    src/
      app/            Router, providers, app shell
      components/ui/  shadcn/ui primitives
      components/layout/  Sidebar, topbar, navigation
      features/       One folder per domain (api, hooks, components)
      lib/            API client, formatters, query keys
      styles/         Design tokens and global styles
    public/           Static assets
  docs/               Architecture, roadmap, API, decision records
  scripts/            Developer helper scripts (dev, check)
  docker-compose.yml  Local/production service definitions
  .env.example        Environment template
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system design, layers, data model, conventions
- [docs/ROADMAP.md](docs/ROADMAP.md) — phases, tasks, exit criteria, progress log
- [docs/API.md](docs/API.md) — API conventions and endpoint catalog (grows per phase)
- [docs/DECISIONS.md](docs/DECISIONS.md) — architecture decision records

## Local development

Commands (run from the listed directory):

Before starting the database, create `.env` from the template and configure the
placeholder values with your local settings. Do not overwrite an existing
`.env` file.

```powershell
# Repository root — skip if .env already exists
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env and replace the placeholder credentials before starting services.

# Database (requires Docker Desktop)
docker compose up -d db

# Backend — from backend/
uv run alembic upgrade head
uv run uvicorn app.main:app --reload   # http://127.0.0.1:8000
uv run pytest                           # excludes the PostgreSQL integration test
uv run ruff check app tests

# Frontend — from frontend/
npm run dev                             # http://localhost:5173, proxies /api to :8000
npm run test
npm run lint
npm run typecheck
```

Helper scripts (`scripts/dev.ps1`, `scripts/check.ps1`) and the Docker images
for the API/web proxy are not implemented yet (Roadmap tasks 0.5–0.6).

## Requirements

- Node.js 20+ (verified on 24.18.0)
- Python 3.12+ (verified on 3.14.6)
- Docker Desktop with Compose v2 (required from Task 0.4 onward)
