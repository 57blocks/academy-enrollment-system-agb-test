<!-- agb:doc readme -->
<!-- agb:sources package.json@de030140fe70 apps/api/package.json@cbbea67d925e apps/web/package.json@965e1683a71a .env.example@af0ac3124643 docker-compose.yml@53ac0163537a -->

# University Course Enrollment Cycle

<!-- agb:section overview -->
A web application that runs a university's course enrollment cycle. The Secretary maintains the catalog, offerings and students' academic profiles, then opens a cycle. Students apply for offerings while it is open. The Secretary then runs the automatic seat decision and publishes the results. Version 1.0 is feature-complete for a pilot.

| Item | Value |
|---|---|
| Version | 1.0 |
| Delivered | 2026-12-02 |
| Runtime | Node.js 22, PostgreSQL 16; runs locally for development, with a single API instance behind a reverse proxy in production |
| Tests | 337 automated tests pass (unit, API integration, browser end-to-end, load); all 80 acceptance criteria verified. See the [Test Report](docs/deliverables/TEST_REPORT.md) |

## Tech Stack
<!-- agb:section stack -->

| Layer | Choice and version | Purpose |
|---|---|---|
| Frontend | React 19.3, React Router 7.18 (single-page app), Vite 6.4, Tailwind CSS 4.3, TanStack Query 5 | Secretary and Student screens |
| Backend | Fastify 5.12 on Node.js, zod 4.6 validation, argon2 password hashing | JSON API, sessions, decision engine |
| Data | PostgreSQL 16, Prisma 6.19 (schema and migrations) | All application state |
| Shared | `packages/shared` (TypeScript) | Validation schemas, state machines and messages used by both apps |
| Testing | Vitest 4.1, Playwright 1.65 (Chromium) | Unit, integration, load and browser tests |
| Tooling | TypeScript 5.9, pnpm 10.15 workspaces, Docker Compose (development database) | Build and local environment |

## Repository Layout
<!-- agb:section layout -->

```
apps/
  api/          Fastify API: src/ (modules), prisma/ (schema, migrations, demo seed), test/ and tests/ (helpers, load tests)
  web/          React single-page app: app/ (routes, components, API client), public/
packages/
  shared/       Validation, state machines and user-facing messages shared by api and web
e2e/            Playwright browser tests (verified/ holds the acceptance-review journeys)
seed/           accounts.example.json — format for importing real accounts
tools/
  dev/          Environment loading shared by the Vitest and Playwright configs
docs/           Requirements and design records; deliverables/ holds the client documents
docker-compose.yml   PostgreSQL 16 for development (bound to 127.0.0.1)
```

## Architecture
<!-- agb:section architecture -->

```mermaid
flowchart LR
    B["Browser: React app"] -->|"/api (same origin)"| A["API (Fastify)"]
    A --> D[("PostgreSQL")]
    A --> J["Decision job (in-process)"]
    J --> D
```

The browser talks only to the API, on the same origin. Sessions are cookies backed by the database. The seat decision runs as a background job inside the API process. There are no third-party services. The full design is in the [Technical Design Specification](docs/deliverables/TRD.md).

## Quick Start
<!-- agb:section quickstart -->

**Prerequisites**:

- Node.js 22. Node.js 20.20 also works for development.
- pnpm 10. Run `corepack enable` to get the version pinned in `package.json`.
- Docker, for the development database.

```sh
pnpm install --frozen-lockfile        # installs everything and generates the Prisma client
cp .env.example .env                  # development defaults; no secrets needed
docker compose up -d db               # PostgreSQL on 127.0.0.1:5432
pnpm db:fresh                         # creates and migrates the dev database, loads demo data
pnpm dev                              # API on :3001 and web app on :5173
```

Each step has a sign that it worked:

- `pnpm db:fresh` ends with "Database ready. Sign-in accounts:".
- After `pnpm dev`, <http://127.0.0.1:5173> shows the sign-in page.
- `curl http://127.0.0.1:3001/health` returns `{"status":"ok"}`.

If something does not start, see Troubleshooting in the [Operations Manual](docs/deliverables/OPS_MANUAL.md#10-troubleshooting).

## Demo Accounts
<!-- agb:section demo -->

These are the accounts printed by `pnpm db:fresh`. The password is `DEV_SEED_PASSWORD` from `.env.example`.

| Role | Sign-in email | Password | What you can do |
|---|---|---|---|
| Secretary | `secretary@example.edu` | `dev-password-1` | Disciplines, offerings, student profiles, cycles, decision runs, results, audit log |
| Student | `ana@example.edu` | `dev-password-1` | Browse open offerings, apply, cancel, see own applications and published results |

Other students also exist: `bruno@example.edu`, `clara@example.edu`, and generated `s004@example.edu`… accounts. There is also an inactive account, `inactive@example.edu`, which cannot sign in. All use the same password. The demo data also includes disciplines with prerequisites, offerings and several cycles in different states.

These accounts are for development only; production accounts are imported with `pnpm --filter api seed <file>`. To reset the demo data, run `pnpm db:fresh`. **It wipes the local dev database.**

## Configuration
<!-- agb:section configuration -->

Copy `.env.example` to `.env`; its values work for local development as they are. The API and the test configs read the root `.env`, and variables already set in the environment take precedence. In production you must set:

- `NODE_ENV=production`
- `DATABASE_URL`
- `APP_ORIGIN`
- `SESSION_COOKIE_SECURE=true`
- `TRUST_PROXY`

The API refuses to start with an unsafe production configuration. Every variable is described in Appendix A of the [Operations Manual](docs/deliverables/OPS_MANUAL.md#appendix-a-configuration-reference).

## Commands
<!-- agb:section commands -->

| Command | What it does | When |
|---|---|---|
| `pnpm dev` | Runs API and web app with reload | Development |
| `pnpm dev:api` / `pnpm dev:web` | Runs one of them | Working on one side |
| `pnpm db:fresh` | Creates, migrates and reseeds the dev database | First setup, or to reset demo data |
| `pnpm db:volume` | Adds 2,000 applications and 3,000 audit entries on top of `db:fresh` | Checking pages with large lists |
| `pnpm db:migrate` | Creates or applies a migration (Prisma development mode) | After changing `apps/api/prisma/schema.prisma` |
| `pnpm typecheck` | TypeScript checks for all packages | Before committing |
| `pnpm build` | Builds the web app into its `build/client` folder | Release |
| `pnpm start:api` | Starts the API without reload | Production (with `NODE_ENV=production`) |
| `pnpm --filter api seed <file>` | Imports accounts from a JSON file (format in `seed/accounts.example.json`) | Loading real users |
| `pnpm test` / `pnpm test:e2e` / `pnpm test:load` / `pnpm test:all` | Test suites (below) | Development and release |

## Testing
<!-- agb:section testing -->

All test suites need the database container running (`docker compose up -d db`). Each suite creates its own test database from `DATABASE_URL`, so your dev data is not touched.

- `pnpm test`: unit and API integration tests, about 1 minute.
- `pnpm test:e2e`: browser tests. They start their own API and web servers. Run `pnpm exec playwright install chromium` once beforehand. About 3 minutes.
- `pnpm test:load`: concurrency and performance tests, about 2 minutes.
- `pnpm test:all`: runs typecheck, then unit/integration, then end-to-end.

On 2026-12-02 all 337 tests passed. See the [Test Report](docs/deliverables/TEST_REPORT.md).

## Deployment
<!-- agb:section deployment -->

Production has three parts:

- one API process (`pnpm start:api`);
- the static web build (`pnpm build`, output in the web app's `build/client` folder);
- PostgreSQL 16.

Put a reverse proxy in front that serves the web files, forwards `/api`, and terminates TLS. Apply migrations with `pnpm --filter api exec prisma migrate deploy`. There is no CI/CD pipeline in this release. The [Operations Manual](docs/deliverables/OPS_MANUAL.md) covers the steps, upgrades, rollback, backups and monitoring.

## Documentation
<!-- agb:section docs -->

- [Design records](docs/DESIGN.md): the decision log (DEC-*) behind the architecture, kept up to date with the code.
- [Product Requirements Specification](docs/deliverables/PRD.md): what the system does, for whom, and its acceptance criteria.
- [Technical Design Specification](docs/deliverables/TRD.md): architecture, data model, API, and design decisions.
- [Test Plan and Test Cases](docs/deliverables/TEST_PLAN.md): how each acceptance criterion is tested.
- [Test Report](docs/deliverables/TEST_REPORT.md): results of the final test run.
- [User Manual](docs/deliverables/USER_MANUAL.md): step-by-step tasks for Secretaries and Students.
- [Deployment and Operations Manual](docs/deliverables/OPS_MANUAL.md): how to deploy, run, back up and troubleshoot.
- [Security Review Report](docs/deliverables/SECURITY_REPORT.md) ([HTML version](docs/deliverables/SECURITY_REPORT.html)): security findings and how each was handled.
