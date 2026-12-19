# Roadmap

Status legend: **done** | **partial** | **next** | pending

## Phase overview

| Phase | Scope | Exit criteria | Status |
| --- | --- | --- | --- |
| 0 | Foundation: scaffold, backend/DB/migrations, frontend shell, Docker, tooling | `docker compose up` serves the SPA proxying `/api/v1`; health reports DB ok; all gates green; tag `m0` | in progress |
| 1 | Tasks: CRUD, status, priority, due dates, subtasks, checklists, tags, ordering, recurrence | Full task lifecycle from the UI with filters, search, sort, pagination | in progress — tasks CRUD, search/filter/sort/pagination UI, tags backend and tag UI done; subtasks, checklists, ordering, recurrence pending |
| 2 | Projects and milestones, task-project linking, project detail view | Tasks grouped by project; milestone progress computed | done — Projects/milestones API and migrations, task-project linking/filtering, Projects UI with linked tasks, and Phase E integration QA complete |
| 3 | Timetable and calendar: weekly grid, slots, recurring activities, drag-and-drop, backlog reschedule | Schedule persists; DnD moves blocks; unfinished tasks carry over | partial — Schedule Blocks API, weekly timetable UI and create/edit/delete workflows done; drag-and-drop, backlog rescheduling, carry-over and recurrence configuration pending |
| 4 | Learning tracker: paths, modules, topics, subtopics, activities, progress rollups | Arbitrary nested content managed in the UI; progress correct at every level | pending |
| 5 | DSA tracker: problems, attempts, status, notes, links, revision dates | Filterable problem table plus revision queue | pending |
| 6 | Habits and focus: habit logs, streaks, Pomodoro, focus sessions | Timer survives reload; sessions produce tracked hours | pending |
| 7 | Notes and resources: markdown notes, snippets, URLs, attachment to any entity | Notes linkable to tasks/topics/problems/projects with backlinks | pending |
| 8 | Dashboard and analytics: today overview, KPIs, charts, heatmaps | Aggregations from real data, no N+1 | pending |
| 9 | Settings, export/import, backup/restore, polish, production compose | Round-trip export/restore verified; dark/light persisted; tag `m9` | pending |

The dashboard is intentionally last: it only aggregates data owned by earlier
phases, so it never needs rewriting. The current `/` dashboard is a demo-data
prototype and is not connected to the API.

## Phase 0 — Foundation

| # | Task | Verification | Status |
| --- | --- | --- | --- |
| 0.1 | Repo scaffold: directory tree, `.gitignore`, `.env.example`, `docs/` skeleton, README | Intended files only in `git status`; docs readable | done |
| 0.2 | Backend foundation: `pyproject.toml`, settings, DB engine/session, Alembic baseline, `/api/v1/health` with DB probe, pytest smoke test | `pytest` green, `ruff` clean, health JSON shown | partial — foundation, error envelope and tests done; `/health` is static at the root path and does not probe the DB yet |
| 0.3 | Frontend foundation: Vite + TS, Tailwind v4, shadcn base components, design tokens, theme toggle, responsive shell, router, Query provider, typed API client | `tsc`, `eslint`, `vitest`, `vite build` pass; manual 1280/390 check | partial — shell, router, Query provider, Midnight Pulse tokens, Button primitive, typed API client and tests done; theme toggle and remaining base primitives pending |
| 0.4 | PostgreSQL via Compose, backend wired to it, baseline migration applied | `alembic upgrade head` on Postgres; health reports `db: ok` | partial — Compose `db` service, settings wiring, tasks/tags migrations written; live apply and DB health check not verified |
| 0.5 | Dev tooling: `scripts/dev.ps1`, `scripts/check.ps1` | Both scripts run end-to-end green | pending |
| 0.6 | Docker images (api + web/nginx proxy), full stack verification, docs update, tag `m0` | App loads through nginx on one port; API proxy works | pending |

Task 0.4 requires Docker Desktop running. All other tasks run natively.

## Phase 1 — Tasks

| Slice | Verification | Status |
| --- | --- | --- |
| Tasks CRUD API: model, migration, schemas, service, routes, tests | `pytest` and `ruff` green; endpoints documented in `docs/API.md` | done |
| Tasks query API: `search`, `status`/`priority` filters, controlled `sort_by`/`sort_order`, pagination/count integration | Backend and frontend data-layer tests green; documented in `docs/API.md` | done |
| Tasks frontend: typed API client, list/create/edit/complete/delete UI, filters, search, sort, pagination | Full task lifecycle from the UI; all gates green | done — typed API client, list/create/edit/status/delete UI, search/filter/sort controls, pagination and empty states implemented |
| Task extras: tags, subtasks, checklists, ordering, recurrence | Covered by tests; documented in `docs/API.md` | partial — tags backend foundation and frontend integration (Tasks 3.5.1–3.5.2) done; subtasks, checklists, ordering, recurrence pending |

## Phase 3 — Timetable and Calendar

| Slice | Verification | Status |
| --- | --- | --- |
| 3A Schedule Blocks backend foundation: model, migration, schemas, service, CRUD API, validation, filters/sorting/pagination, tests | `pytest` and `ruff` green; migration upgrade/downgrade tested on isolated SQLite; documented in `docs/API.md` | done |
| 3B.1 Schedule Blocks frontend API and hooks: types, CRUD calls, query keys, all-pages loading, cache invalidation | Typecheck, lint, tests and build green | done |
| 3B.2 Weekly timetable UI: Monday–Sunday grid, local time positioning, durations, overlap layout, range extension, mobile day view, loading/empty/error states | Full suite green; browser verified across desktop/tablet/mobile | done |
| 3B.3 Schedule block creation: shared validation, task selector, pending/error handling, cache refresh | Creation tests and browser verification green | done |
| 3B.4 Schedule block editing and deletion: prefilled edit dialog, minimal PATCH payloads, delete confirmation, retry and cache consistency | Edit/delete tests and browser verification green | done |
| 3B.5 Final integration and quality audit: focus restoration and very-short-block action handling fixes, regression tests, docs reconciliation | All frontend/backend gates green; browser audit across five viewports; no live data writes | done |
| Drag-and-drop rescheduling, unscheduled-task backlog, unfinished-task carry-over, recurrence configuration beyond weekly weekday blocks, date occurrences | Not implemented | pending |

## Progress log

| Date | Task | Result |
| --- | --- | --- |
| 2026-12-12 | 0.1 | Directory scaffold, `.gitignore`, `.env.example`, README, docs skeleton created. No runtime code. |
| 2026-12-12 | 0.2 (partial) | Backend foundation, error envelope and smoke tests landed (`97ce228`, `5f976d6`). Health is a static `/health` route; DB probe still pending. |
| 2026-12-14 | 0.3 (partial) | Application shell and providers landed (`f9dfbe3`). Typed API client and theme toggle still pending. |
| 2026-12-14 | 0.4 (partial) | PostgreSQL Compose service, SQLAlchemy/Alembic foundation and `tasks` migration added (`a8208a2`). Live migration apply not verified in this environment. |
| 2026-12-15 | 0.3 (partial) | Dashboard and application shell redesigned (`b119c2c`). Typed API client and theme toggle still pending. |
| 2026-12-15 | 1 | Tasks CRUD API with validation, pagination, error envelope and tests implemented (`0bd60fe`). Tasks UI and list query features still pending. |
| 2026-12-15 | 0.3 | Midnight Pulse design tokens and dark `index.html` theme applied (`798f7c6`). |
| 2026-12-17 | Housekeeping | Removed unused `frontend/index.tsx` design mock; reconciled README, ROADMAP and API docs with the implemented state. |
| 2026-12-17 | 3.4.1 (complete) | Tasks listing API and frontend data layer extended with search, status/priority filters, controlled sorting and query-key support. |
| 2026-12-17 | 3.4.2 (complete) | Tasks search, filtering, sorting, pagination and filtered empty-state controls implemented and verified in tests and browser. |
| 2026-12-17 | 3.5.1 (complete) | Task tags backend foundation: Tag/TaskTag models, migration, tag CRUD and task-tag assignment API, tests and docs. |
| 2026-12-17 | 3.5.2 (complete) | Task tags frontend integration: typed tags API and hooks, create/edit tag selectors, task-row chips, tag management dialog, tests and browser verification. |
| 2026-12-18 | Phase 2 / Phase A | Projects and project-milestones backend foundation: models, schemas, services, CRUD/milestone endpoints, migration `a1c4e7f29b30`, tests and API docs. |
| 2026-12-18 | Phase 2 / Phase B | Task–project backend integration: nullable `tasks.project_id` with `ON DELETE SET NULL` and index, create/update/clear assignment, `project_id` task filter, migration `d4e8b2f6a1c3`, tests and API docs. |
| 2026-12-18 | Phase 2 / Phase C | Projects frontend: listing with filters/sort/pagination, create/edit dialogs, milestones management, project detail with linked tasks, route and navigation, tests and browser verification. |
| 2026-12-18 | Phase 2 / UI refinement | Projects container-width responsive card grid plus Tasks/Projects layout, filter, empty-state and shared design consistency refinement; verified across desktop/tablet/mobile viewports. |
| 2026-12-18 | Phase 2 / Phase D | Tasks ↔ Projects frontend integration: project selector in task create/edit dialogs, project task filter, task project badges/navigation, cross-module query invalidation, tests and browser verification. |
| 2026-12-18 | Phase 2 / Phase E | Final Projects integration QA and documentation: end-to-end workflow, edge-case and responsive browser audit, malformed project-ID route handled as not found, API/README/roadmap docs reconciled. |
| 2026-12-18 | Phase 3A | Schedule Blocks backend foundation: model, schemas, service, router, migration `e5a7c9d2f4b6`, validation/filter/sort/pagination tests and API docs. |
| 2026-12-18 | Phase 3B.1 | Schedule Blocks frontend API integration: TypeScript types, CRUD client functions, query keys/hooks, all-pages pagination and create/update/delete/task-delete cache invalidation with tests. |
| 2026-12-18 | Phase 3B.2 | Weekly timetable UI: seven-day grid, local time/duration positioning, overlap columns, extended day range, mobile day selector, totals, empty/loading/error states, tests and browser verification. |
| 2026-12-18 | Phase 3B.3 | Schedule block creation: accessible dialog, shared validation, optional task selector, pending/error handling, all-pages cache refresh, tests and browser verification. |
| 2026-12-18 | Phase 3B.4 | Schedule block edit/delete: keyed edit dialog with minimal PATCH payloads and explicit task clearing, delete confirmation with retry, mobile day handling, tests and browser verification. |
| 2026-12-19 | Phase 3B.5 | Final timetable integration and quality audit: verified API/cache/UI/workflows across viewports, fixed dialog focus restoration and very-short-block action clipping with regression tests, reconciled README/API/roadmap; deferred DnD, backlog, carry-over and recurrence remain pending. |
