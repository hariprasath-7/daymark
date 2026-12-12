# Roadmap

Status legend: **done** | **next** | pending

## Phase overview

| Phase | Scope | Exit criteria | Status |
| --- | --- | --- | --- |
| 0 | Foundation: scaffold, backend/DB/migrations, frontend shell, Docker, tooling | `docker compose up` serves the SPA proxying `/api/v1`; health reports DB ok; all gates green; tag `m0` | in progress |
| 1 | Tasks: CRUD, status, priority, due dates, subtasks, checklists, tags, ordering, recurrence | Full task lifecycle from the UI with filters, search, sort, pagination | pending |
| 2 | Projects and milestones, task-project linking, project detail view | Tasks grouped by project; milestone progress computed | pending |
| 3 | Timetable and calendar: weekly grid, slots, recurring activities, drag-and-drop, backlog reschedule | Schedule persists; DnD moves blocks; unfinished tasks carry over | pending |
| 4 | Learning tracker: paths, modules, topics, subtopics, activities, progress rollups | Arbitrary nested content managed in the UI; progress correct at every level | pending |
| 5 | DSA tracker: problems, attempts, status, notes, links, revision dates | Filterable problem table plus revision queue | pending |
| 6 | Habits and focus: habit logs, streaks, Pomodoro, focus sessions | Timer survives reload; sessions produce tracked hours | pending |
| 7 | Notes and resources: markdown notes, snippets, URLs, attachment to any entity | Notes linkable to tasks/topics/problems/projects with backlinks | pending |
| 8 | Dashboard and analytics: today overview, KPIs, charts, heatmaps | Aggregations from real data, no N+1 | pending |
| 9 | Settings, export/import, backup/restore, polish, production compose | Round-trip export/restore verified; dark/light persisted; tag `m9` | pending |

The dashboard is intentionally last: it only aggregates data owned by earlier
phases, so it never needs rewriting.

## Phase 0 — Foundation

| # | Task | Verification | Status |
| --- | --- | --- | --- |
| 0.1 | Repo scaffold: directory tree, `.gitignore`, `.env.example`, `docs/` skeleton, README | Intended files only in `git status`; docs readable | done |
| 0.2 | Backend foundation: `pyproject.toml`, settings, DB engine/session, Alembic baseline, `/api/v1/health` with DB probe, pytest smoke test | `pytest` green, `ruff` clean, health JSON shown | next |
| 0.3 | Frontend foundation: Vite + TS, Tailwind v4, shadcn base components, design tokens, theme toggle, responsive shell, router, Query provider, typed API client | `tsc`, `eslint`, `vitest`, `vite build` pass; manual 1280/390 check | pending |
| 0.4 | PostgreSQL via Compose, backend wired to it, baseline migration applied | `alembic upgrade head` on Postgres; health reports `db: ok` | pending |
| 0.5 | Dev tooling: `scripts/dev.ps1`, `scripts/check.ps1` | Both scripts run end-to-end green | pending |
| 0.6 | Docker images (api + web/nginx proxy), full stack verification, docs update, tag `m0` | App loads through nginx on one port; API proxy works | pending |

Task 0.4 requires Docker Desktop running. All other tasks run natively.

## Progress log

| Date | Task | Result |
| --- | --- | --- |
| 2026-12-12 | 0.1 | Directory scaffold, `.gitignore`, `.env.example`, README, docs skeleton created. No runtime code. |
