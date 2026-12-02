<!-- agb:doc ops-manual -->
<!-- agb:sources .ab/platform.json@5b5878cc0a6d .env.example@af0ac3124643 docker-compose.yml@53ac0163537a package.json@de030140fe70 docs/deliverables/TRD.md@d731febcecfa -->

# University Course Enrollment Cycle — Deployment and Operations Manual

<!-- agb:section cover -->
| Item | Value |
|---|---|
| Project name | University Course Enrollment Cycle |
| Document | Deployment and Operations Manual |
| Document number | UCE-OM |
| Version | 1.0 |
| Date | 2026-12-02 |
| Confidentiality | Confidential |
| Client | University (to be confirmed) |
| Prepared by | 57Blocks |

## Revision History
<!-- agb:section revision -->
| Version | Date | Changes | Author |
|---|---|---|---|
| 1.0 | 2026-12-02 | First release | 57Blocks |

## Contents
<!-- agb:section toc -->
- [1. About This Document](#1-about-this-document)
- [2. System and Environments](#2-system-and-environments)
- [3. Configuration](#3-configuration)
- [4. Initial Deployment](#4-initial-deployment)
- [5. Release and Upgrade](#5-release-and-upgrade)
- [6. Rollback](#6-rollback)
- [7. Monitoring and Alerting](#7-monitoring-and-alerting)
- [8. Logging](#8-logging)
- [9. Backup and Recovery](#9-backup-and-recovery)
- [10. Troubleshooting](#10-troubleshooting)
- [12. Support and Escalation](#12-support-and-escalation)
- [Approval](#approval)
- [Appendix A. Configuration Reference](#appendix-a-configuration-reference)
- [Appendix B. Command Reference](#appendix-b-command-reference)

## 1. About This Document
<!-- agb:section intro -->

This manual explains how to deploy, run, upgrade, back up and troubleshoot the University Course Enrollment Cycle system. It is written for the operations engineer who takes over the system without having taken part in its development. You need basic Linux, Node.js, PostgreSQL and reverse-proxy (for example nginx) skills.

Related documents: Technical Design Specification (UCE-TRD) for the architecture, and the Security Review Report (`SECURITY_REPORT.md`).

**What was verified before delivery.** On a development machine (macOS, PostgreSQL 16 in Docker, Node.js 20.20) we ran: installing dependencies, building the web app, applying all migrations with the production command to an empty database, starting the API in production mode (health check 200 with security headers, sign-in endpoint answering), refusing to start with an unsafe production setting, importing accounts with the seed command, and a full backup and restore of the database. **Not verified**: the reverse proxy, TLS, a production host, and running on Node.js 22 (the specified runtime). Steps marked "Verify in the target environment" were not executed before delivery.

## 2. System and Environments
<!-- agb:section environments -->

**Figure 2-1 Deployed system**

```mermaid
flowchart LR
    Browser["Users' browsers"] -->|HTTPS| Proxy["Reverse proxy: TLS, static web files, forwards /api"]
    Proxy -->|HTTP on loopback| API["API process (Node.js 22, single instance)"]
    API -->|TCP 5432| DB[("PostgreSQL 16")]
```

The web app is a set of static files; the API is one Node.js process. The browser must reach both on the **same origin** (the proxy serves the files and forwards `/api`). Run **exactly one** API instance: decision runs and sign-in rate limits live in that process.

| Environment | Operated by | Data | Purpose | How it is run |
|---|---|---|---|---|
| Development | Vendor | Synthetic seed data | Development and automated tests | `pnpm dev`, PostgreSQL via `docker compose` |
| Staging | Vendor | Synthetic | Client acceptance demos | As production, with seed data |
| Production | Client (university) | Real student data | Pilot enrollment cycles | Section 4 |

**Runtime dependencies**

| Dependency | Version | Notes |
|---|---|---|
| Node.js | 22 LTS | pnpm package manager (pnpm 10) |
| PostgreSQL | 16 | One database; the application creates its tables through migrations |
| Reverse proxy | Any (nginx, Caddy, …) | TLS termination, static files, `/api` forwarding, security headers for the static files |
| Domain and TLS certificate | — | Provided by the client |
| Third-party services | None | No email, SSO or external APIs |

## 3. Configuration
<!-- agb:section configuration -->

All configuration is environment variables. The API reads them at start-up (from the process environment; a `.env` file at the repository root fills in variables that are not already set); **restart the API after any change**. Use `.env.example` as the template; do not commit `.env`.

**Required in production** (the API refuses to start otherwise or will not work):

| Variable | Value in production |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | PostgreSQL connection string for the production database |
| `APP_ORIGIN` | The public origin users open, e.g. `https://enrollment.example.edu` (no trailing slash) |
| `SESSION_COOKIE_SECURE` | `true` |
| `TRUST_PROXY` | Number of proxies in front of the API (normally `1`) |

With `NODE_ENV=production` the API refuses to start if `SESSION_COOKIE_SECURE` is not `true` or `APP_ORIGIN` is missing ("Refusing to start with NODE_ENV=production: …"). `TRUST_PROXY=true` is rejected because it would let clients choose the address used for rate limits. The full list is in Appendix A.

The application adds database timeouts automatically (connect 5 s, pool wait 10 s, socket 20 s, lock wait 15 s, statement 25 s) unless the connection string already sets them.

## 4. Initial Deployment
<!-- agb:section deployment -->

All commands run from the repository root as the service user unless stated.

**1. Install Node.js 22 and pnpm, then the dependencies**

```sh
corepack enable
pnpm install --frozen-lockfile
```

Success: the command ends without errors and the Prisma client is generated.

**2. Create the database** (as a PostgreSQL administrator)

```sh
createdb -h <db-host> -U <admin-user> enrollment
```

Success: the database exists. Grant the application user rights on it.

**3. Configure** — create `.env` from `.env.example` and set the production values from section 3.

**4. Apply the migrations**

```sh
pnpm --filter api exec prisma migrate deploy
```

Success: "All migrations have been successfully applied." (verified on an empty database). Do **not** use `pnpm db:migrate` in production: it runs the development migration command.

**5. Load the accounts**

Prepare a JSON file from `seed/accounts.example.json` (one object per user: `id`, `name`, `email`, `role` = `student` or `secretary`, `password`). Keep the real file out of version control (`seed/accounts.json` is ignored).

```sh
pnpm --filter api seed seed/accounts.json
```

Success: `created N, skipped M`. Passwords are never printed. Running it again skips existing accounts; an invalid line aborts the whole file and names the line. Do **not** run `pnpm db:fresh` in production: it wipes the database and loads demo data.

**6. Build the web app**

```sh
pnpm build
```

Success: static files in `apps/web/build/client/` (`index.html` and `assets/`).

**7. Start the API**

```sh
NODE_ENV=production pnpm start:api
```

The API listens on `HOST:PORT` (defaults `127.0.0.1:3001`). Run it under a process supervisor (for example systemd) with automatic restart, one instance only. On start-up (and every minute) it marks as failed any decision run that has been processing for more than 10 minutes, e.g. after a crash.

**8. Configure the reverse proxy** — serve `apps/web/build/client/` and forward `/api/` to the API, on the same origin, with TLS. Unknown paths must fall back to `index.html` (the web app handles its own routes). Add these headers to the static files (the API already sends them on its responses): `Content-Security-Policy` with `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, and `Strict-Transport-Security`. *Verify in the target environment.*

Illustrative nginx server block (adapt paths and names):

```nginx
server {
  listen 443 ssl;
  server_name enrollment.example.edu;
  root /srv/enrollment/apps/web/build/client;
  add_header X-Content-Type-Options nosniff always;
  add_header Content-Security-Policy "frame-ancestors 'none'" always;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
  location /api/ { proxy_pass http://127.0.0.1:3001; proxy_set_header X-Forwarded-For $remote_addr; proxy_set_header Host $host; }
  location / { try_files $uri /index.html; }
}
```

**9. Smoke check**

```sh
curl -i http://127.0.0.1:3001/health   # on the API host
```

Success: `200` with `{"status":"ok"}` and a `Strict-Transport-Security` header (verified locally in production mode). Then open the site, sign in as a Secretary, and confirm the Cycle Management Dashboard loads.

## 5. Release and Upgrade
<!-- agb:section release -->

No CI/CD pipeline is included; releases are manual.

1. Back up the database (section 9).
2. Fetch the new version and install: `pnpm install --frozen-lockfile`.
3. Apply migrations: `pnpm --filter api exec prisma migrate deploy`.
4. Build the web app: `pnpm build`.
5. Restart the API (one instance). Avoid restarting while a decision run is processing; a run interrupted by a restart is marked failed within 10 minutes and can then be run again.
6. Check `GET /health` and sign in.

Downtime: a short API restart. Migrations in this release only add tables, columns and indexes.

## 6. Rollback
<!-- agb:section rollback -->

**Roll back when** the health check fails after a release, users cannot sign in, or a release breaks a core flow (apply, run decision, publish).

- **Application**: check out the previous release, `pnpm install --frozen-lockfile`, `pnpm build`, restart the API.
- **Database**: migrations are forward-only (no automatic down-migrations). If the new release ran migrations, restore the backup taken in step 1 of the release (section 9), then deploy the previous application version. Data written after the backup is lost, so decide quickly.
- **Configuration**: restore the previous `.env` and restart.

The database restore was executed once before delivery (section 9). The application rollback procedure was **not** executed before delivery.

## 7. Monitoring and Alerting
<!-- agb:section monitoring -->

| Check | Normal | Action when not normal |
|---|---|---|
| `GET /health` | `200 {"status":"ok"}` | `503 degraded` means the database is unreachable: check PostgreSQL and `DATABASE_URL` |
| API process running | One process | Restart via the supervisor; check logs |
| Responses with status 503 | Rare | Database slow or locked: check database load and long-running queries |
| Decision runs | Finish within minutes | A run still processing after 10 minutes is failed automatically; see section 10 |

No monitoring or alerting is configured in this release. Minimum recommendation: an uptime probe on `/health` every minute with an alert after two failures, disk-space alerts on the database host, and alerts on repeated API restarts.

## 8. Logging
<!-- agb:section logging -->

The API writes structured JSON logs to standard output: one entry per request (method, URL, status, response time, request id `reqId`) and error entries, including failed decision runs with their technical cause (`runId`). Collect standard output with the supervisor (for example journald) and keep it at least 30 days. Search by `reqId` for one request, `runId` for a decision run, or `level` 50 for errors. Passwords and session tokens are never logged. Business history (who changed what) is in the in-app Audit Log.

## 9. Backup and Recovery
<!-- agb:section backup -->

All state is in PostgreSQL; the static web files and the code can be rebuilt from the repository.

- **What**: the whole application database.
- **How often**: at least daily, and before every release. Recovery targets were not agreed; daily backups mean up to one day of data loss.
- **Where**: off the database host, encrypted (the database contains student personal data).

```sh
pg_dump -h <db-host> -U <user> -Fc enrollment > enrollment-$(date +%F).dump
```

**Restore**

```sh
dropdb -h <db-host> -U <admin-user> enrollment && createdb -h <db-host> -U <admin-user> enrollment
pg_restore -h <db-host> -U <admin-user> -d enrollment enrollment-YYYY-MM-DD.dump
pnpm --filter api exec prisma migrate status
```

Success: `prisma migrate status` reports "Database schema is up to date!" and the user count matches the backup. A backup, drop and restore was executed before delivery on a test database: 2 accounts before the backup, 2 after the restore, schema up to date. If the database is a managed cloud service, its automated backups can replace this; the client's operations team owns the schedule.

## 10. Troubleshooting
<!-- agb:section troubleshooting -->

| Symptom | Likely cause | Check | Fix |
|---|---|---|---|
| API exits with "Refusing to start with NODE_ENV=production" | `SESSION_COOKIE_SECURE` not `true` or `APP_ORIGIN` missing | The message lists the problem | Set the variables, restart |
| API exits about `TRUST_PROXY` | Set to `true` or invalid | Startup error | Use the number of proxies (e.g. `1`) or proxy addresses |
| `/health` returns 503 | Database down, wrong `DATABASE_URL`, or network | Connect with `psql` using the same URL | Fix the database or URL |
| Every action returns 403 "You do not have permission to do that." | Browser origin differs from `APP_ORIGIN` | Compare the site address with `APP_ORIGIN` exactly | Set `APP_ORIGIN` to the public origin, restart |
| Users signed out repeatedly, or sign-in works but every request is 401 | Cookie not sent: `SESSION_COOKIE_SECURE=true` over plain HTTP, or web and API on different origins | Browser developer tools, cookies | Serve over HTTPS on one origin |
| All users blocked from signing in after a few attempts | Proxy address seen as every user's address | Check `TRUST_PROXY` | Set `TRUST_PROXY` to the proxy count |
| Pages show "Connection problem. Check your network and try again." | API down or proxy not forwarding `/api` | `curl` the API on the host | Start the API, fix the proxy |
| Refreshing a page gives 404 | Proxy has no fallback to `index.html` | Proxy config | Add the fallback (section 4, step 8) |
| Requests answer 503 after about 20 seconds | Database slow or locked | Database activity, long-running queries | Resolve the database load; the request may have completed, so check before retrying |
| "Decision run failed. No results were changed." | Engine error or run exceeded 10 minutes | API logs for the `runId` | Fix the cause (often data volume or database load), then run the decision again |
| `prisma migrate deploy` fails | Database user lacks rights, or the database was changed by hand | Error message | Grant rights; never edit tables by hand |
| Seed command reports a line number | Invalid entry in the accounts file | The named line | Fix that entry and run again (nothing from the file was written) |

## 12. Support and Escalation
<!-- agb:section escalation -->

Support contacts, escalation levels and the support period after delivery have not been agreed yet — to be confirmed by the client and 57Blocks (open item Q-048). Until then, report problems to the 57Blocks project team through the project's agreed channel, with the time, the affected page or action, and the API log lines (search by `reqId`).

## Approval
<!-- agb:section approval -->
| Role | Name | Signature | Date |
|---|---|---|---|
| Client operations lead |  |  |  |
| Project lead |  |  |  |

<!-- agb:appendix -->

## Appendix A. Configuration Reference
<!-- agb:section config-appendix -->

| Variable | Purpose | Required | Example format | Environments | Provided by |
|---|---|---|---|---|---|
| `NODE_ENV` | `production` enables HSTS, secure cookies and start-up safety checks | Production | `production` | Production, staging | Operations |
| `DATABASE_URL` | PostgreSQL connection | Yes | `postgresql://<user>:<password>@<host>:5432/<db>` | All | Operations (database admin) |
| `APP_ORIGIN` | Public origin of the web app; requests from other origins are refused | Yes (production) | `https://enrollment.example.edu` | All | Operations |
| `SESSION_COOKIE_SECURE` | Send the session cookie only over HTTPS | Yes (`true` in production) | `true` / `false` | All | Operations |
| `TRUST_PROXY` | Proxies in front of the API (real client address for rate limits and logs) | Behind a proxy | `1`, or addresses/CIDRs; `false` with no proxy | All | Operations |
| `PORT` | API listen port | No (default 3001) | `3001` | All | Operations |
| `API_PORT` | Alternative name for the API port (takes precedence over `PORT`); also used by the dev web server | No | `3001` | All | Operations |
| `HOST` | API listen address | No (default `127.0.0.1`) | `127.0.0.1` | All | Operations |
| `REQUEST_DEADLINE_MS` | Requests unanswered after this time get 503 | No (default 20000) | `20000` | All | Operations |
| `DEV_SEED_PASSWORD` | Password of the demo accounts created by the demo seed | Development only | any | Development, staging | Vendor |
| `WEB_PORT` | Port of the development web server | Development only | `5173` | Development | Vendor |

<!-- secrets: DATABASE_URL contains a password; never commit it. -->

## Appendix B. Command Reference

| Task | Command |
|---|---|
| Install dependencies | `pnpm install --frozen-lockfile` |
| Apply migrations (production) | `pnpm --filter api exec prisma migrate deploy` |
| Check migration status | `pnpm --filter api exec prisma migrate status` |
| Import accounts | `pnpm --filter api seed <accounts.json>` |
| Build web app | `pnpm build` |
| Start API | `NODE_ENV=production pnpm start:api` |
| Health check | `curl -i http://127.0.0.1:3001/health` |
| Back up database | `pg_dump -Fc <db> > backup.dump` |
| Restore database | `pg_restore -d <db> backup.dump` |
| Run all tests (development) | `pnpm test:all` |
| Development: database container | `docker compose up -d db` |
| Development: reset demo data | `pnpm db:fresh` (never in production) |
