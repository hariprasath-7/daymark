# DAYMARK

A personal productivity and learning tracker: tasks, projects, timetable, learning
paths, DSA problem tracking, habits, focus sessions, notes, and analytics in one
premium-quality web app.

Status: **Phase 0 — Foundation (Task 0.1 scaffold only).** No application runtime
is implemented yet.

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS v4, shadcn/ui |
| Backend | Python, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2 |
| Database | PostgreSQL 16 |
| Testing | pytest (backend), Vitest + Testing Library (frontend) |
| Deployment | Docker + Docker Compose (nginx serving SPA, proxying `/api`) |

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

## Local development (planned)

Phase 0 tasks 0.2–0.6 install the toolchain. Once complete:

```powershell
cp .env.example .env
docker compose up -d db     # PostgreSQL
.\scripts\dev.ps1           # API on :8000, web on :5173
.\scripts\check.ps1         # lint, typecheck, tests
```

Until those tasks land, the commands above will fail by design.

## Requirements

- Node.js 20+ (verified on 24.18.0)
- Python 3.12+ (verified on 3.14.6)
- Docker Desktop with Compose v2 (required from Task 0.4 onward)
