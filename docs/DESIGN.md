# Design — University Course Enrollment Cycle

Decisions for the architecture stage. Each records what was chosen, why, the rejected alternatives and the cost. Components, constraints (`CON-*`), invariants (`INV-*`) and data scale live in `.ab/arch.json`; the API contract in `_contracts/api-routes.json`; the schema in `_contracts/schema.prisma`; runtime, layout, tests and environments in `.ab/platform.json`.

## DEC-001 TypeScript in one pnpm monorepo (apps/web, apps/api, packages/shared)

**Chosen**: TypeScript everywhere; pnpm workspace with `apps/web`, `apps/api`, `packages/shared` (state machines, validation rules + copy, API types).

**Why**: One language for the 17-page web app and the API lets validation copy and state machines be shared (INV-002, INV-006); agb's compile/build/audit gates all run on ts. Approved by the user with the full stack table (Q-039).

**Rejected alternatives**: Python (FastAPI) or Go backend with a TS frontend — two toolchains and duplicated validation; separate repos per app — contract drift between web and API.

**Cost**: Node-only runtime; CPU-heavy work (the decision run) shares the event loop with requests unless offloaded (see DEC-008).

## DEC-002 Frontend: React Router v7 as a client-rendered SPA built with Vite

**Chosen**: React Router v7 in SPA (client-rendered) mode, Vite build, served as static files; routes exactly as the PRD Route Inventory (PAGE-001..017).

**Why**: All pages are behind sign-in workbenches; no SEO or first-paint SSR need. React Router has a dedicated agb conventions pack. (Q-039)

**Rejected alternatives**: Next.js App Router — SSR/RSC machinery buys nothing for authenticated workbenches and adds a Node server to operate; Vue/Svelte/Angular — no agb conventions pack.

**Cost**: No server rendering: first load shows a loading state until /api/auth/me resolves.

## DEC-003 Backend: Fastify REST API

**Chosen**: Fastify (Node 22 LTS) serving JSON under `/api`, one plugin per domain (auth, catalog, academic, cycles, enrollment, audit), request/response schemas from packages/shared.

**Why**: Lightweight, schema-first validation, first-class cookie/helmet/rate-limit plugins needed by DEC-005 and DEC-014. All backend frameworks have equal agb support, so the choice is fit, not tooling. (Q-039)

**Rejected alternatives**: NestJS — heavier DI/decorator layer than a 33-endpoint API needs; Express — no built-in schema validation, older plugin ecosystem.

**Cost**: Fewer conventions out of the box than Nest; module structure must be enforced by the platform.json module convention.

## DEC-004 Data: PostgreSQL with Prisma ORM and migrations

**Chosen**: PostgreSQL 16; Prisma schema at `_contracts/schema.prisma`; schema changes only via `prisma migrate dev`; partial unique indexes added as raw SQL in migrations (DEC-009, DEC-010).

**Why**: Relational data with transactional audit writes (DEC-011), case-insensitive and partial unique constraints, and decimals for grade average. Prisma's migration workflow is fully supported by agb's data-layer gates. (Q-039)

**Rejected alternatives**: Drizzle — equally supported but younger migration tooling; MongoDB — no multi-document transactions by default, relational data; SQLite — no partial-index-based concurrency guarantees across processes.

**Cost**: Prisma cannot express partial unique indexes or expression indexes; they live in hand-edited migration SQL and must not be lost when migrations are regenerated.

## DEC-005 Authentication: seeded accounts, email + password, DB-backed opaque sessions in an httpOnly cookie

**Chosen**: Accounts are created only by `pnpm --filter api seed <file>` (reads a JSON file of users; initial passwords from the file, never committed — `seed/accounts.example.json` is the template). Passwords hashed with argon2id. Login issues a random 256-bit token in cookie `session` (httpOnly, Secure outside dev, SameSite=Lax, Path=/); the `sessions` table stores only its sha256; sessions expire 12 hours after login; logout deletes the row; inactive accounts are refused with the same “Email or password is incorrect.” (Q-032). Login is rate-limited per account (5 failures / 15 min) and per IP (20 / 15 min), answering 429 `RATE_LIMITED`.

**Why**: Q-002 fixed seeded accounts + email/password with no account UI. Server-side sessions give instant logout/deactivation and need no signing secret; a single API instance (DEC-016) means no shared session store is needed beyond Postgres. Per-account limiting follows security-hardening.

**Rejected alternatives**: JWT access + refresh tokens — logout/deactivation not immediate, more moving parts; storing tokens in localStorage — XSS exposure; third-party identity provider/SSO — out of scope (PRD Out of Scope: University SSO).

**Cost**: A DB read per request to resolve the session; in-memory rate-limit counters reset on restart and would need a shared store if the API ever runs multiple instances.

## DEC-006 One error shape: HTTP status + { code, message, fieldErrors? }

**Chosen**: All errors: HTTP 400 validation, 401 not signed in, 403 wrong role, 404 not found or not owned, 409 state conflict/duplicate, 423 edit lock, 429 rate limit, 500 unexpected — body `{ code, message, fieldErrors?: { field, message }[] }`. `message`/`fieldErrors[].message` carry the PRD's exact user copy (e.g. 409 `DUPLICATE_APPLICATION` “You already have an active application for this offering.”). No stack traces in responses.

**Why**: The PRD defines exact copy per failure; one shape lets the web app show it inline or as a banner without per-endpoint parsing.

**Rejected alternatives**: RFC 7807 problem details — more fields than needed and no field-error convention; per-endpoint ad-hoc shapes — unpredictable for the client.

**Cost**: Copy lives server-side in packages/shared (INV-006); changing wording is a code change.

## DEC-007 List pagination: offset pages of 50

**Chosen**: List GETs accept `page` (1-based) and `pageSize` (default and max 50 — Q-017) and return `{ items, page, pageSize, total }` with an exact total. The page number lives in the URL query string on the web side.

**Why**: Pilot scale (Q-005) keeps every table well under a million rows (see dataScale), so exact counts and offset are cheap and give numbered pages.

**Rejected alternatives**: Keyset/cursor pagination — needed only at millions of rows, loses page numbers; no pagination — the audit log grows without bound.

**Cost**: Offset pages can shift when rows are inserted between requests; revisit if Q-005 scale is revised upward by 10×+.

## DEC-008 Decision run executes asynchronously in-process; POST answers 202 and the client polls

**Chosen**: `POST /api/cycles/:cycleId/decision-runs` validates (cycle Closed, no applicant with unresolved data — Q-001/Q-007, no run processing), then in one transaction creates the run (`processing`), sets the cycle to `decision_processing` and takes the edit lock (DEC-009), and returns 202 with the run. The ranking runs in the same API process (setImmediate job calling `allocate()` — INV-001). On success: results are written, the previous `completed_unpublished` run of the cycle becomes `overwritten` (its results deleted), the run becomes `completed_unpublished`, the cycle returns to `closed` (Q-008), the lock is released. On error or after 10 minutes (CON-002; a watchdog runs every minute and at startup): the run becomes `failed` with a message, the cycle returns to `closed`, the lock is released, earlier unpublished results stay (Q-018). The web app polls `GET /api/decision-runs/:runId` every 2 s. F007's “excludes unresolved data” is superseded by Q-001: unresolved applicant data blocks the run (409 `UNRESOLVED_ACADEMIC_DATA`), so `academic_data_unresolved` is never stored as an eligibility value.

**Why**: The PRD makes Decision Processing a visible, edit-locking state with a failure path; a synchronous request would hide it and tie the lock to an HTTP connection. Pilot scale finishes in seconds, so an in-process job is enough.

**Rejected alternatives**: Synchronous request/response — no visible processing state, a dropped connection leaves the lock ambiguous; external queue (Redis + BullMQ) — extra infrastructure for one job type at pilot scale.

**Cost**: Requires a single API instance (DEC-016); a crash mid-run is recovered only by the watchdog marking the run failed at next startup.

## DEC-009 Edit lock and single active run enforced in the database

**Chosen**: A one-row `edit_locks` table (id `global`) is inserted when a run starts and deleted when it completes or fails, in the same transaction as the run status change. Every setup/preload write calls `assertNotLocked(tx)` (INV-005) → 423 `EDIT_LOCKED` “Editing is locked while decision processing is in progress.” (Q-019). A partial unique index `ux_decision_runs_processing` allows at most one `processing` run system-wide, so a double click yields 409 `DECISION_ALREADY_PROCESSING` “Decision processing is already in progress.”

**Why**: Q-019 made the lock global; putting it in Postgres keeps it correct across requests and restarts without a separate lock service.

**Rejected alternatives**: In-memory flag — lost on restart and invisible to other processes; per-cycle lock — Q-019 chose global; advisory locks — tied to a DB session, awkward to hold across an async job.

**Cost**: A stale lock after a crash depends on the watchdog (DEC-008) to clear it.

## DEC-010 Retry safety by natural keys, not idempotency keys

**Chosen**: No create endpoint takes an idempotency key. Duplicates are prevented by natural unique keys: discipline `code_key` (409 `DISCIPLINE_CODE_TAKEN`), offering (discipline, period, section) (409 `OFFERING_EXISTS`), cycle (period, number) (409 `CYCLE_NUMBER_TAKEN`), application partial unique index `ux_applications_active` on (student, offering, cycle) where status = submitted (409 `DUPLICATE_APPLICATION`), one processing run (DEC-009), publication when already published (409 `RESULTS_LOCKED` “Results are already published and locked.”). Cancel is idempotent: cancelling a canceled application returns 200 with it unchanged (PRD idempotency rule).

**Why**: Every create in this domain already has a business-unique key, and the PRD specifies duplicate copy for each; a retry therefore lands on a clear 409 rather than a second row.

**Rejected alternatives**: Client-generated idempotency keys — extra column and replay storage for no case the natural keys miss; allowing duplicates — violates F005 and EH005.

**Cost**: A retried successful POST returns 409 instead of the original 201; the web client treats that 409 as “already done” where the PRD copy says so.

## DEC-011 Each write is one database transaction, audit entry included

**Chosen**: Every write endpoint runs in a single Prisma interactive transaction that includes its audit entry (INV-003) and any status transitions; publication updates applications, results, run and cycle atomically.

**Why**: F010 requires an audit trail of every result-affecting change; writing it in the same transaction means a change can never exist without its entry (and vice versa).

**Rejected alternatives**: Outbox/event-driven audit — eventual consistency and extra moving parts for a single database; best-effort audit after commit — gaps on crash.

**Cost**: Long transactions for publication on large cycles; acceptable at Q-005 scale.

## DEC-012 Results stored per run with priority snapshots; rerun replaces only on success

**Chosen**: Each run writes `enrollment_results` rows (decision, reason, rank, snapshot of completed credits and grade average). Applications get `enrolled`/`rejected` + reason only at publication. A rerun's results replace the previous unpublished run only when the rerun completes (DEC-008); the replaced run is kept as `overwritten` without results (PRD: overwritten results are not recoverable). Published results and applications are never modified afterwards.

**Why**: Keeps unpublished results invisible to students, satisfies “latest unpublished run overwrites previous”, and keeps earlier results if a rerun fails (Q-018). Snapshots realize the PRD's “snapshot for auditability” assumption.

**Rejected alternatives**: Writing decisions straight onto applications at run time — students could see unpublished outcomes and failed reruns would corrupt state; keeping all overwritten results — PRD says overwritten results are not retained.

**Cost**: Results page reads from the latest completed run, not from applications, until publication.

## DEC-013 Web server state: shared TanStack Query cache

**Chosen**: All API reads go through TanStack Query with one query key per resource; mutations invalidate the affected keys; no global client store for server data.

**Why**: Many pages show the same resources (cycles, applications, results) and the decision run needs polling — a shared cache gives consistent invalidation and built-in polling.

**Rejected alternatives**: Per-page fetch in effects — duplicated loading/error handling and stale views after mutations; Redux/Zustand store for server data — hand-written cache invalidation.

**Cost**: Query-key discipline must be kept consistent across all pages.

## DEC-014 Browser calls the API directly on the same origin; CSRF and header hardening

**Chosen**: The SPA calls `/api/*` on the same origin (Vite dev proxy locally, reverse proxy in Docker Compose). No BFF. State-changing requests require a matching `Origin` (or `Referer`) equal to `APP_ORIGIN`, otherwise 403; cookies are SameSite=Lax. `@fastify/helmet` sets CSP, nosniff, frame-ancestors 'none', HSTS in production. `TRUST_PROXY` is configured so rate limits and audit see the real client IP.

**Why**: Same origin keeps the httpOnly session cookie simple; Origin checks close the cookie-CSRF gap that SameSite alone leaves on older browsers.

**Rejected alternatives**: BFF aggregation layer — no multi-service backend to aggregate; cross-origin API with CORS — cookie and preflight complexity.

**Cost**: Web and API must be served behind one origin in every environment.

## DEC-015 Timestamps: UTC timestamptz with millisecond precision, server-generated

**Chosen**: All instants stored as UTC `timestamptz`; application `submitted_at` is set by the database at insert with millisecond precision and is the third ranking key; the web app renders times in the browser's local time zone; cycle dates are entered as local date-times and sent as ISO 8601 with offset.

**Why**: Submission timestamp decides ties (F007), so it must come from one trusted clock, never the client.

**Rejected alternatives**: Client-supplied timestamps — manipulable; second precision — more exact ties pushed to the student-id tie-breaker.

**Cost**: Two submissions in the same millisecond fall back to student id ordering (PRD's final tie-breaker).

## DEC-016 Deployment: single API instance and a static web build behind one reverse proxy

**Chosen**: One API process (Fastify on Node 22, single instance, `pnpm start:api`; migrations applied with `pnpm db:migrate` before start), the web app built to static files (`pnpm build`), PostgreSQL 16, and one reverse proxy that serves the static web app and forwards `/api` to the API on the same origin. The repository's `docker-compose.yml` runs only PostgreSQL for development and tests; no container images or proxy configuration are shipped for production. Host-agnostic; the client's hosting provider is not fixed by the PRD. (Changed 2026-12-02 from "Docker Compose with db + api + web services": no task produced the api/web images or proxy config, and the user chose to document the deployment as built rather than add them at delivery.)

**Why**: Pilot scale (Q-005) fits one instance, and DEC-008's in-process job and DEC-005's in-memory login limiter rely on a single instance.

**Rejected alternatives**: A production Docker Compose file with api/web images (this decision's first version) — not built in this release; Managed PaaS per service — chosen per client later; Kubernetes with multiple replicas — needs a shared job queue and rate-limit store first.

**Cost**: No horizontal scaling of the API without first moving decision runs to a queue and rate limits to a shared store.

## DEC-017 Authorization: role guard per route plus owner-scoped queries

**Chosen**: Every route declares its role (`student` or `secretary`, per the PRD permission matrix) via a Fastify preHandler; wrong role → 403 `FORBIDDEN` (the web app shows PAGE-017 No Permission). Student routes filter by session user id in the query (INV-007); another student's record → 404. Secretaries cannot cancel applications (Q-027) and students cannot write academic data (US003).

**Why**: The PRD's privacy rule (students see only their own data) must not depend on each handler remembering a check.

**Rejected alternatives**: Checks inside each handler — easy to forget on one route; attribute-based policy engine — overkill for two roles.

**Cost**: Two-role model is hard-coded; adding a role means revisiting every guard.

## DEC-018 `decision_pending` is derived for display, not stored

**Chosen**: Applications store `submitted | canceled | enrolled | rejected`. APIs report `decision_pending` for a `submitted` application whose cycle is `closed` or `decision_processing`; `enrolled`/`rejected` are written at publication.

**Why**: Closing a cycle then needs no bulk update of applications, and the cycles component does not have to write the applications table (keeps CMP-006 free of a dependency on CMP-007).

**Rejected alternatives**: Storing `decision_pending` and bulk-updating on close — extra write path and a cycles→applications dependency cycle.

**Cost**: Every read path must derive the display status the same way (helper in packages/shared, INV-002's module).

## DEC-019 Write feedback: wait for the server, no optimistic updates

**Chosen**: Buttons show a loading state until the response arrives (PRD Key Action Feedback “Button loading”), then show the PRD toast/banner or the error copy; no optimistic UI.

**Why**: Every write has server-side preconditions (cycle status, lock, duplicates) whose copy the PRD specifies; showing success before the server agrees would contradict it.

**Rejected alternatives**: Optimistic updates with rollback — misleading for state-dependent writes like apply/cancel/publish.

**Cost**: Slightly slower perceived response on slow networks.

## DEC-020 API evolution: one contract version, additive optional fields only

**Chosen**: A single unversioned `/api`; changes add optional fields; no field is removed or retyped. A breaking change would require a new DEC and `/v2`.

**Why**: One first-party client deployed together with the API.

**Rejected alternatives**: Versioned `/v1` paths from day one — no external consumers to protect.

**Cost**: Web and API must be deployed together.

## Ledger overrides carried into design

- Q-001 overrides F007 “excludes unresolved data”: dependents — `academic_data_unresolved` eligibility value is never produced (DEC-008); sample A003 “blocked before decision” is consistent and needs no change.

## Domain knowledge

Not recalled: `.abrc.json` `vertical` is `none` (Q-037), so no knowledge vertical applies.
