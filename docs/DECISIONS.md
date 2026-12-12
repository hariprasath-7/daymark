# Decisions

Architecture decision records, newest first. Each record states the decision, the
reason, and the consequence we accept.

## ADR-006 — Responsive web only in v1

**Decision.** Ship a responsive web app. No native clients, no offline PWA, no
team or multi-user support.

**Reason.** The product is a single-user personal tracker. Each of those extras
adds substantial surface area without improving the stated use case.

**Consequence.** Multi-device access means a browser. Offline work is out of
scope until a later decision explicitly adds it.

## ADR-005 — Timestamps in UTC, day buckets in dates

**Decision.** Store all timestamps as UTC. Use `date` columns for day-bucketed
data (habit logs, daily reviews). Timetable slots store a weekday and local
`HH:MM`, interpreted using the user's stored timezone preference.

**Reason.** Mixed local timestamps cause streaks and heatmaps to break across
DST shifts and travel. Separating instants from calendar days avoids that.

**Consequence.** Aggregation queries group on `date` columns, not on truncated
timestamps. The frontend owns display-time conversion.

## ADR-004 — No authentication in v1

**Decision.** Every endpoint operates on one implicit workspace. No login, no
user table, no tokens.

**Reason.** Authentication, session management, and account recovery are the
largest source of complexity in an app of this size and serve no requirement the
user stated. A local PIN gate can be added later without touching the data model.

**Consequence.** Do not deploy this publicly with personal data until access
control is added. This is recorded so it stays a conscious choice.

## ADR-003 — PostgreSQL in Docker, SQLite for tests

**Decision.** PostgreSQL 16 via Docker Compose is the development and production
database. The pytest suite runs against SQLite.

**Reason.** We want the real engine in front of users, but tests must run fast and
without a daemon. Keeping the schema portable makes both possible.

**Consequence.** Models must avoid Postgres-only column types (`JSONB`, `ARRAY`)
and use portable equivalents (`JSON`, link tables). Migrations are still verified
against real PostgreSQL, not SQLite.

## ADR-002 — Computed progress, never stored aggregates

**Decision.** Only leaf activities store completion status. Module, topic, and
path progress, habit streaks, and analytic rollups are computed in the service
layer on read.

**Reason.** Stored aggregates drift the moment any write path forgets to update
them. There is exactly one write path for the leaf, so computing upward from it
is always correct.

**Consequence.** Some reads do slightly more work. At single-user data volumes
this is invisible, and correctness is guaranteed.

## ADR-001 — Polymorphic `entity_links` for arbitrary attachment

**Decision.** Primary domain relations use real foreign keys. Anything-to-anything
attachment (notes or resources attached to a task, topic, problem, or project) uses
one polymorphic `entity_links` table.

**Reason.** Notes and resources genuinely need to attach to many entity types.
A join table per pair would multiply schema surface for no integrity gain.

**Consequence.** `entity_links` cannot enforce referential integrity in the
database. Deletion cleanup is handled in the service layer and covered by tests.
