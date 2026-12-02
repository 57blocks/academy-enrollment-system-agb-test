<!-- agb:doc trd -->
<!-- agb:sources .ab/arch.json@8b83a537a03a .ab/design.json@357e4a63a264 docs/DESIGN.md@0946bab6396d _contracts/api-routes.json@f50dbe2f9cb7 .ab/platform.json@5b5878cc0a6d apps/api/prisma/schema.prisma@8faab966ebe0 .ab/run/security-findings.json@89466949e03b -->

# University Course Enrollment Cycle — Technical Design Specification

<!-- agb:section cover -->
| Item | Value |
|---|---|
| Project name | University Course Enrollment Cycle |
| Document | Technical Design Specification |
| Document number | UCE-TRD |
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
- [2. Architecture Overview](#2-architecture-overview)
- [3. Technology Stack](#3-technology-stack)
- [4. Component Design](#4-component-design)
- [5. Data Design](#5-data-design)
- [6. API Design](#6-api-design)
- [7. Authentication and Authorization](#7-authentication-and-authorization)
- [8. Non-functional Design](#8-non-functional-design)
- [9. Deployment Architecture](#9-deployment-architecture)
- [10. Observability](#10-observability)
- [11. Risks and Technical Debt](#11-risks-and-technical-debt)
- [12. Glossary](#12-glossary)
- [Approval](#approval)
- [Appendix A. API Reference](#appendix-a-api-reference)

## 1. About This Document
<!-- agb:section intro -->

This document describes how the University Course Enrollment Cycle system is built: its components, technology, data, interfaces, security and deployment. It is written for the client's technical lead and for the engineers who will maintain the system. It describes the system as delivered.

Related documents: the Product Requirements Specification (UCE-PRD) for what the system does, the Security Review Report (`SECURITY_REPORT.md`) for security findings, and the Deployment and Operations Manual (UCE-OM) for step-by-step operation. Decision numbers (`DEC-*`), components (`CMP-*`) and constraints (`CON-*`) refer to the project's design records.

## 2. Architecture Overview
<!-- agb:section architecture -->

**Figure 2-1 System context**

```mermaid
flowchart LR
    Student["Student (browser)"] -->|HTTPS: browse, apply, view results| Sys["Course Enrollment System"]
    Secretary["Secretary (browser)"] -->|HTTPS: setup, decision, publication, audit| Sys
    Operator["IT operator"] -->|CLI: seed accounts, migrations| Sys
```

The system has no external integrations: no single sign-on, no email or SMS, no university record system. Accounts come from a seed file, and academic data is entered by the Secretary.

**Figure 2-2 Containers**

```mermaid
flowchart TB
    subgraph Client["Client"]
        Web["Web app (React Router SPA, static files)"]
    end
    subgraph Server["Server"]
        Proxy["Reverse proxy (same origin)"]
        API["API (Fastify on Node.js 22, single instance)"]
        Job["Decision job (in the API process)"]
        Watchdog["Decision watchdog (every minute, in the API process)"]
    end
    subgraph Data["Data"]
        DB[("PostgreSQL 16")]
    end
    Web -->|HTTPS| Proxy
    Proxy -->|static files| Web
    Proxy -->|"/api/* (REST, JSON, cookie session)"| API
    API -->|starts| Job
    API --- Watchdog
    API -->|SQL via Prisma| DB
    Job -->|SQL via Prisma| DB
```

The browser loads the static web app and calls the API on the same origin under `/api`, so the session cookie needs no cross-origin handling (DEC-014). The API is a single process: the decision run executes asynchronously inside it (DEC-008), and a watchdog in the same process marks stuck runs as failed. All state lives in PostgreSQL.

## 3. Technology Stack
<!-- agb:section stack -->

| Layer | Choice | Version | Reason |
|---|---|---|---|
| Language | TypeScript, one pnpm monorepo (`apps/web`, `apps/api`, `packages/shared`) | TS 5.7 | One language; validation rules and state machines shared by web and API (DEC-001) |
| Frontend | React 19, React Router 7 (SPA mode), Vite 6 | as listed | Authenticated workbenches need no server rendering (DEC-002) |
| Frontend data | TanStack Query 5 | 5.x | Shared server-state cache, polling of decision runs (DEC-013) |
| Styling | Tailwind CSS 4, default scale | 4.x | No design source; a consistent default token scale |
| Backend | Fastify 5 with `@fastify/cookie`, `@fastify/helmet` | 5.x | Schema-first REST API with the security plugins needed (DEC-003) |
| Validation | zod 4 in `packages/shared` | 4.6 | Same rules and messages on both sides of the wire |
| Database | PostgreSQL 16 | 16 | Transactions, partial unique indexes, decimals (DEC-004) |
| ORM / migrations | Prisma 6 | 6.x | Supported migration workflow; schema is the single table definition (DEC-004) |
| Password hashing | argon2id | 0.41 | Memory-hard hashing (DEC-005) |
| Runtime | Node.js | 22 LTS | Long support window |
| Tests | Vitest 4 (unit/integration on a real database), Playwright (end-to-end) | as listed | See the test plan |

**Key decisions**

| Decision | Background → choice | Given up | Cost |
|---|---|---|---|
| DEC-005 Sessions | Seeded accounts with password sign-in → opaque random token in an HTTP-only cookie, server-side session row (sha256 only), 12-hour lifetime | JWT tokens; third-party identity providers | One database read per request; login rate-limit counters are in memory |
| DEC-008 Async decision run | The decision must show a visible processing state and a failure path → the run executes in the API process; the request returns 202 and the page polls | External job queue | Requires a single API instance; a crash mid-run is recovered by the watchdog |
| DEC-009 Edit lock in the database | Edits must be locked while a run is processing → one lock row plus a partial unique index allowing one processing run | In-memory flag; per-cycle locks | A stale lock after a crash depends on the watchdog |
| DEC-010 Natural keys for retries | Every create has a business key → duplicates answer 409 instead of using idempotency keys | Client idempotency keys | A retried successful request returns 409, not the original 201 |
| DEC-016 Single instance | Pilot scale fits one instance → one API process, static web build, one reverse proxy | Multi-instance clusters; container images (not built in this release) | No horizontal scaling without moving decision runs to a queue and rate limits to a shared store |

## 4. Component Design
<!-- agb:section components -->

**Figure 4-1 Component dependencies**

```mermaid
flowchart LR
    P["CMP-001 Platform"]
    AU["CMP-002 Auth and sessions"]
    AL["CMP-003 Audit log"]
    CA["CMP-004 Catalog"]
    AC["CMP-005 Academic data"]
    CY["CMP-006 Cycles"]
    EN["CMP-007 Applications, decision, results"]
    AU --> P
    AL --> P
    AL --> AU
    CA --> P
    CA --> AU
    CA --> AL
    AC --> CA
    AC --> AL
    CY --> CA
    CY --> AC
    CY --> AL
    EN --> CY
    EN --> AC
    EN --> CA
    EN --> AL
```

Dependencies point one way: Platform is the foundation, and Applications/Decision/Results sit at the top. There are no cycles. Each component owns its database tables and endpoints; other components use its functions rather than its tables.

| Component | Responsibility | Owns (tables) | Pages |
|---|---|---|---|
| CMP-001 Platform | Process entry, health check, error handler, edit lock, pagination, request hardening, shared state machines and validation | `edit_locks` | — |
| CMP-002 Auth and sessions | Sign-in, sign-out, current user, role guards, account seeding command | `users`, `sessions` | Sign In, No Permission |
| CMP-003 Audit log | Writing audit entries inside each change's transaction; reading the log | `audit_log_entries` | Audit Log |
| CMP-004 Catalog | Disciplines, prerequisites, offerings | `disciplines`, `discipline_prerequisites`, `offerings` | Disciplines, Offerings and their edit pages |
| CMP-005 Academic data | Student academic profiles and review status | `academic_profiles`, `academic_profile_disciplines` | Student Academic Data pages, My Academic Data |
| CMP-006 Cycles | Cycles, their fields and open/close transitions | `enrollment_cycles` | Cycle Management Dashboard, Cycle Detail |
| CMP-007 Applications, decision, results | Applications, available seats, decision engine and job, results, publication | `applications`, `decision_runs`, `enrollment_results` | Student offering and application pages, Results |

**Code rules that keep the design consistent**: ranking and allocation exist in one pure function only (INV-001); every status change goes through one transition table (INV-002); every result-affecting change writes its audit entry in the same transaction (INV-003); available seats are computed by one function (INV-004); every setup write passes one edit-lock guard (INV-005); validation rules and messages are defined once per domain (INV-006); student endpoints filter by the signed-in student in the query itself (INV-007).

**Figure 4-2 Inside the API**

```mermaid
flowchart LR
    R["Route module (role guard, input validation)"] --> S["Service (business rules, one transaction)"]
    S --> SM["Shared state machines and validation"]
    S --> AUD["Audit writer (same transaction)"]
    S --> LOCK["Edit-lock guard"]
    S --> PR["Prisma client"]
    PR --> DB[("PostgreSQL")]
```

## 5. Data Design
<!-- agb:section data-model -->

**Figure 5-1 Entities**

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "has"
    USERS ||--o| ACADEMIC_PROFILES : "has (students)"
    ACADEMIC_PROFILES ||--o{ ACADEMIC_PROFILE_DISCIPLINES : "completed"
    DISCIPLINES ||--o{ ACADEMIC_PROFILE_DISCIPLINES : "completed by"
    DISCIPLINES ||--o{ DISCIPLINE_PREREQUISITES : "requires"
    DISCIPLINES ||--o{ OFFERINGS : "offered as"
    ENROLLMENT_CYCLES ||--o{ APPLICATIONS : "receives"
    OFFERINGS ||--o{ APPLICATIONS : "applied to"
    USERS ||--o{ APPLICATIONS : "submits"
    ENROLLMENT_CYCLES ||--o{ DECISION_RUNS : "decided by"
    DECISION_RUNS ||--o{ ENROLLMENT_RESULTS : "produces"
    APPLICATIONS ||--o{ ENROLLMENT_RESULTS : "outcome"
    USERS {
        string id PK
        string role
        string email UK
        string account_status
    }
    DISCIPLINES {
        uuid id PK
        string code_key UK
        int credit_value
    }
    OFFERINGS {
        uuid id PK
        uuid discipline_id FK
        string academic_period
        string section_code
        int seat_capacity
    }
    ENROLLMENT_CYCLES {
        uuid id PK
        string academic_period
        int cycle_number
        string status
    }
    APPLICATIONS {
        uuid id PK
        string student_id FK
        uuid offering_id FK
        uuid cycle_id FK
        timestamptz submitted_at
        string status
    }
    DECISION_RUNS {
        uuid id PK
        uuid cycle_id FK
        string status
        json seat_snapshot
    }
    ENROLLMENT_RESULTS {
        uuid id PK
        uuid decision_run_id FK
        uuid application_id FK
        string decision
        string reason
        int rank_position
    }
```

The audit log (`audit_log_entries`) and the edit lock (`edit_locks`) stand alone and are omitted from the figure.

**Key tables**

| Table | Purpose | Notable constraints and indexes |
|---|---|---|
| `users` | Students and Secretaries | Unique email (stored lower-case); id doubles as the final ranking tie-breaker |
| `sessions` | Server-side sessions | Unique token hash (sha256), expiry |
| `disciplines` | Courses | Unique case-insensitive code (`code_key`); credit value ≥ 1 |
| `offerings` | Sections per period | Unique (discipline, period, section); capacity ≥ 1 |
| `enrollment_cycles` | Cycles per period | Unique (period, cycle number) |
| `academic_profiles` | Credits, grade average (decimal 4,2), review status | Credits ≥ 0; grade 0–10 |
| `applications` | Student applications | Partial unique index: one submitted application per student, offering and cycle; indexes for a student's list and for a cycle's applicants |
| `decision_runs` | Runs and their status | Partial unique index: at most one run processing system-wide; seat snapshot used at publication |
| `enrollment_results` | Per-run outcome with rank and a snapshot of credits and grade | Unique (run, application) |
| `audit_log_entries` | Result-affecting changes with before/after values | Index on timestamp (newest first) |
| `edit_locks` | Global edit lock held while a run is processing | Single row |

Expected volume at the provisional pilot scale is about 30,000 applications and results and 60,000 audit entries per year, well within a single PostgreSQL instance; all lists use pages of 50.

**Data lifecycle.** Nothing is deleted through the application: applications are canceled, not removed; replaced unpublished runs keep their row marked overwritten while their result rows are removed; published results never change. Personal data held is name, email, student ID and academic data. No retention period was agreed; see section 11.

## 6. API Design
<!-- agb:section api -->

- **Style**: REST over HTTPS with JSON bodies, all under `/api`, plus `GET /health`. One unversioned contract; new fields are added as optional and nothing is removed (DEC-020).
- **Authentication**: a session cookie set by `POST /api/auth/login`. Every endpoint except sign-in and health requires a session; each declares its role.
- **Errors**: one shape everywhere, `{ code, message, fieldErrors? }`, with HTTP 400 validation, 401 not signed in, 403 wrong role or bad origin, 404 not found or not owned, 409 state conflict or duplicate, 413 too large, 423 edit lock, 429 rate limit, 503 database unavailable or request deadline exceeded, 500 unexpected (DEC-006). Messages carry the exact user-facing wording.
- **Pagination**: `page` (from 1) and `pageSize` (default and maximum 50); responses return `{ items, page, pageSize, total }` (DEC-007).
- **Retries**: duplicates are prevented by business keys and answer 409; canceling twice is harmless (DEC-010).
- **Rate limiting**: sign-in only, per account (5 failures) and per address (20 failures) within 15 minutes.

| Module | Endpoints |
|---|---|
| Health and auth | 4 |
| Disciplines and offerings | 8 |
| Academic data | 4 |
| Cycles | 5 |
| Applications, decision, results | 12 |
| Audit log | 1 |
| **Total** | **34** |

**Figure 6-1 Running and publishing a decision**

```mermaid
sequenceDiagram
    participant Web as Web app
    participant API
    participant Job as Decision job
    participant DB as PostgreSQL
    Web->>API: POST /api/cycles/{id}/decision-runs
    API->>DB: check cycle Closed, applicants complete, no run processing
    alt Blocked
        API-->>Web: 409 with the reason
    else Accepted
        API->>DB: create run (processing), cycle Decision Processing, take edit lock
        API-->>Web: 202 run
        API->>Job: start
        loop every 2 seconds
            Web->>API: GET /api/decision-runs/{runId}
        end
        alt Ranking succeeds
            Job->>DB: write results, mark run ready, cycle Closed, release lock
        else Error or 10 minutes exceeded
            Job->>DB: mark run failed, cycle Closed, release lock
        end
        Web->>API: POST /api/cycles/{id}/publication (after confirmation)
        API->>DB: apply results to applications, run published, cycle Results Published
        API-->>Web: 200
    end
```

**Figure 6-2 Applying to an offering**

```mermaid
sequenceDiagram
    participant Web as Web app
    participant API
    participant DB as PostgreSQL
    Web->>API: POST /api/student/applications {offeringId}
    API->>DB: check cycle Open, not already enrolled in this offering
    API->>DB: insert application and audit entry (one transaction)
    alt Unique index hit (active application exists)
        API-->>Web: 409 DUPLICATE_APPLICATION
    else Inserted
        API-->>Web: 201 application with server timestamp
    end
```

The submission timestamp is set by the database clock with millisecond precision; it is the third ranking key (DEC-015).

## 7. Authentication and Authorization
<!-- agb:section auth -->

Users sign in with email and password. Passwords are verified with argon2id; unknown and inactive accounts take the same time to refuse as wrong passwords. A successful sign-in creates a random 256-bit token, stores only its sha256 hash, and sets the `session` cookie (HTTP-only, SameSite=Lax, Secure when configured). Sessions expire 12 hours after sign-in; signing out deletes the session. Accounts are created by IT with the seed command; there is no registration or password reset.

**Figure 7-1 Sign-in and a protected request**

```mermaid
sequenceDiagram
    actor User
    participant Web as Web app
    participant API
    participant DB as PostgreSQL
    User->>Web: email and password
    Web->>API: POST /api/auth/login
    API->>API: rate-limit check (account and address)
    API->>DB: find user, verify argon2id hash
    alt Valid and active
        API->>DB: store session (token hash, expiry)
        API-->>Web: 200 + session cookie
    else Invalid or inactive
        API-->>Web: 401 "Email or password is incorrect."
    end
    Web->>API: GET /api/student/applications (cookie)
    API->>DB: resolve session → user and role
    alt No or expired session
        API-->>Web: 401
    else Wrong role
        API-->>Web: 403
    else Allowed
        API->>DB: query filtered by the signed-in student
        API-->>Web: 200
    end
```

| Operation | Student | Secretary |
|---|---|---|
| Browse open offerings, apply, cancel own applications | Yes | No |
| View own applications, results, academic data | Yes | — |
| Manage disciplines, offerings, cycles, academic data | No | Yes |
| Open/close cycles, run decision, publish | No | Yes |
| View all applications and results, audit log | No | Yes |
| Cancel a student's application | — | No |

Every state-changing request must carry an `Origin` (or `Referer`) matching the configured application origin; otherwise it is refused (DEC-014). There is no multi-tenancy.

## 8. Non-functional Design
<!-- agb:section nfr -->

| Target | Design | Verification |
|---|---|---|
| CON-001 Decision run under 5 minutes at pilot scale (provisional: 1,000 students, 100 offerings, 5,000 applications) | Ranking is a pure in-memory function per offering; data loaded in a few queries | Performance test of the ranking engine on generated pilot-scale data (test plan AT-043); load tests in the test report |
| CON-002 A stuck run is failed after 10 minutes | Watchdog every minute and at startup; failure releases the lock and keeps earlier results | Integration tests with an injected clock and restart recovery (AT-039, AT-086) |
| Correct results under concurrency | Edit lock and one processing run enforced by the database; status changes and audit in one transaction | 20-round concurrency tests (AT-082–AT-084) and the load and concurrency suite |
| Resilience to a slow or unavailable database | Connection, pool, lock and statement timeouts; 20-second request deadline; database errors answer 503 instead of hanging or 500 | Fault-injection end-to-end tests |
| Security | Role guards on every route, owner-scoped queries, argon2id, secure session cookie, Origin check, security headers (CSP, nosniff, frame-ancestors none; HSTS in production), sign-in rate limits, input validation with size limits, production start refused with unsafe settings | Security Review Report: no open critical, high, medium or low findings; score 99/100 |

## 9. Deployment Architecture
<!-- agb:section deployment -->

**Figure 9-1 Deployment**

```mermaid
flowchart TB
    Internet["Users' browsers"] -->|HTTPS| Proxy
    subgraph Host["Application host (client environment)"]
        Proxy["Reverse proxy: TLS, static web files, /api forward"]
        API["API process: Node.js 22, single instance"]
        Files["Static web build"]
        Proxy -->|serves| Files
        Proxy -->|"/api (HTTP, loopback)"| API
    end
    subgraph DBZone["Database"]
        DB[("PostgreSQL 16")]
    end
    API -->|TCP 5432| DB
```

The API runs as a single process, which the decision job and in-memory sign-in limits rely on. The web app is static files served by the same proxy that forwards `/api`, so the browser sees one origin. The repository includes a Docker Compose file that runs PostgreSQL for development and testing only; no container images or proxy configuration are shipped for production (DEC-016), so the deployment steps in the operations manual must be verified in the target environment.

| Environment | Operated by | Data | Purpose |
|---|---|---|---|
| Development | Vendor | Synthetic seed data | Development and automated tests |
| Staging | Vendor | Synthetic | Client acceptance demos |
| Production | Client (university) | Real student data | Pilot enrollment cycles |

## 10. Observability
<!-- agb:section observability -->

The API writes structured JSON logs (one line per request and for failures, including failed decision runs with their technical cause) to standard output; the log destination is chosen by the hosting environment. `GET /health` reports `ok` (200) or `degraded` (503) depending on database reachability and is suitable for load-balancer or uptime checks. Business-level history is in the in-app audit log. No metrics, tracing or alerting stack is included in this release.

**Figure 10-1 Operational signals**

```mermaid
flowchart LR
    API["API process"] -->|JSON logs on stdout| Logs["Host log collection"]
    API -->|GET /health| Probe["Uptime / load-balancer probe"]
    API -->|audit entries| Audit["In-app audit log (Secretary)"]
```

## 11. Risks and Technical Debt
<!-- agb:section risks -->

| Item | Impact | Recommendation |
|---|---|---|
| Single API instance (decision job and sign-in limits in memory) | No horizontal scaling; a crash during a run fails it until restart | Move decision runs to a job queue and limits to a shared store before scaling out |
| No production deployment artifacts | Deployment must be assembled and verified in the client environment | Add container images and proxy configuration when the hosting platform is chosen |
| Pilot scale is provisional | Performance target validated only against an estimate | Re-run the load tests once the client confirms real numbers |
| No retention policy for personal data | Data grows without limit | Agree a retention period with the client |
| No metrics or alerting | Problems are found through logs or user reports | Add metrics and alerts at production rollout |
| A request answered 503 at the deadline may still commit its write | The user may retry an action that already succeeded; business keys turn the retry into a 409 | Acceptable for the pilot; revisit if long writes appear |

## 12. Glossary
<!-- agb:section glossary -->

Business terms are defined in the PRD glossary. Technical terms:

| Term | Meaning |
|---|---|
| SPA | Single-page application: the web app runs in the browser and calls the API |
| Session cookie | HTTP-only cookie carrying an opaque random token; the server stores only its hash |
| Edit lock | Database row that blocks setup and academic-data edits while a decision run is processing |
| Partial unique index | Database uniqueness rule applied only to rows in a given state (e.g. submitted applications) |
| Watchdog | Periodic check in the API that fails decision runs still processing after 10 minutes |
| Business key | A natural unique combination (e.g. discipline + period + section) that prevents duplicates |

## Approval
<!-- agb:section approval -->
| Role | Name | Signature | Date |
|---|---|---|---|
| Client technical lead |  |  |  |
| Project lead |  |  |  |

<!-- agb:appendix -->

## Appendix A. API Reference
<!-- agb:section api-appendix -->

**Health**

| Method | Path | Description | Auth | Requirements |
|---|---|---|---|---|
| GET | `/health` | Liveness/readiness probe for the API process (DEC-016); 200 when DB reachable, 503 otherwise | Public | — |

**Authentication**

| Method | Path | Description | Auth | Requirements |
|---|---|---|---|---|
| POST | `/api/auth/login` | Q-002: seeded accounts sign in with email + password (PAGE-001 Sign In) | Public | AC-036, AC-037 |
| POST | `/api/auth/logout` | Q-028: header Sign out ends the session | Any signed-in user | AC-080 |
| GET | `/api/auth/me` | F001 role-based access: current user and role drive navigation and redirects | Any signed-in user | AC-038, AC-079 |

**Disciplines and offerings**

| Method | Path | Description | Auth | Requirements |
|---|---|---|---|---|
| GET | `/api/disciplines` | PAGE-009 Disciplines: code, name, credit value, prerequisite count | Secretary | AC-004, AC-074 |
| POST | `/api/disciplines` | F002: Secretary registers disciplines with code, name, credit value, prerequisite list | Secretary | AC-001, AC-002, AC-003, AC-043, AC-044 |
| GET | `/api/disciplines/:disciplineId` | PAGE-010 Discipline Detail/Edit | Secretary | — |
| PATCH | `/api/disciplines/:disciplineId` | F002 edit discipline; prerequisites changes are audited (F010) | Secretary | AC-045, AC-059 |
| GET | `/api/offerings` | PAGE-011 Offerings: discipline, period, section, seat capacity | Secretary | — |
| POST | `/api/offerings` | F003: Secretary creates specific offerings with academic period, section code, seat capacity | Secretary | AC-005, AC-040, AC-046 |
| GET | `/api/offerings/:offeringId` | PAGE-012 Offering Detail/Edit | Secretary | — |
| PATCH | `/api/offerings/:offeringId` | F003 edit offering; seat capacity changes are audited (F010) | Secretary | AC-063, AC-073 |

**Academic data**

| Method | Path | Description | Auth | Requirements |
|---|---|---|---|---|
| GET | `/api/students` | PAGE-013 Student Academic Data: student ID, name, credits, grade average, review status | Student | — |
| GET | `/api/students/:studentId` | PAGE-014 Student Academic Detail/Edit | Student | — |
| PUT | `/api/students/:studentId/academic-profile` | F004: Secretary manually preloads completed credits, completed prerequisites and grade average; missing data → needs Secretary review | Student | AC-008, AC-009, AC-011, AC-041, AC-042, AC-078 |
| GET | `/api/me/academic-profile` | PAGE-006 My Academic Data: student sees only own data, read-only | Student | AC-010, AC-066 |

**Cycles**

| Method | Path | Description | Auth | Requirements |
|---|---|---|---|---|
| GET | `/api/cycles` | PAGE-007 Cycle Management Dashboard: cycles and statuses | Secretary | AC-076 |
| POST | `/api/cycles` | F003: up to 3 cycles per academic period, each with its own application window | Secretary | AC-006, AC-007, AC-052 |
| GET | `/api/cycles/:cycleId` | PAGE-008 Cycle Detail | Secretary | — |
| PATCH | `/api/cycles/:cycleId` | Q-030: cycle fields editable only in Draft/Setup | Secretary | AC-069 |
| PATCH | `/api/cycles/:cycleId/status` | Q-003/Q-029: Secretary opens and closes cycles manually | Secretary | AC-047, AC-048, AC-049, AC-050 |

**Applications, decision and results**

| Method | Path | Description | Auth | Requirements |
|---|---|---|---|---|
| GET | `/api/student/offerings` | PAGE-002 Available Offerings: offerings of the open cycle with seats available (Q-022) | Student | AC-015, AC-054, AC-064 |
| GET | `/api/student/offerings/:offeringId` | PAGE-003 Offering Detail: offering, prerequisites, cycle window, apply eligibility | Student | — |
| GET | `/api/student/applications` | PAGE-005 My Applications & Results: all own applications, newest first (Q-020) | Student | AC-029, AC-065, AC-075 |
| POST | `/api/student/applications` | F005: student applies to an offering in the open cycle; one active application per offering | Student | AC-012, AC-013, AC-014, AC-017, AC-051, AC-055 |
| GET | `/api/student/applications/:applicationId` | PAGE-004 Application Confirmation/Status; only own applications | Student | AC-028, AC-030, AC-031 |
| POST | `/api/student/applications/:applicationId/cancellation` | F006: cancel while cycle Open; repeated cancel keeps state | Student | AC-016, AC-018, AC-019, AC-072 |
| GET | `/api/cycles/:cycleId/applications` | PAGE-008 Cycle Detail: applications list (student, offering, submission timestamp, status, result reason); PRD Cycle Detail 'If no applic… | Secretary | — |
| GET | `/api/cycles/:cycleId/decision-readiness` | Cycle dashboard unresolved data indicator; EH001 applicants with unresolved data (Q-007) | Secretary | AC-056 |
| POST | `/api/cycles/:cycleId/decision-runs` | F007/F008: Secretary clicks Run Decision (or reruns before publication); processing is asynchronous (DEC-008) | Secretary | AC-020, AC-021, AC-024, AC-027 |
| GET | `/api/decision-runs/:runId` | Decision Processing state polled by Cycle Detail / Results (Q-018 failure surfaced) | Secretary | AC-058 |
| GET | `/api/cycles/:cycleId/results` | PAGE-015 Results: enrolled list, rejected list, reasons, rank, remaining seats, run status (F009) | Secretary | AC-022, AC-023, AC-053, AC-057, AC-061 |
| POST | `/api/cycles/:cycleId/publication` | F008/US007: publish locked results | Secretary | AC-025, AC-026, AC-060 |

**Audit log**

| Method | Path | Description | Auth | Requirements |
|---|---|---|---|---|
| GET | `/api/audit-log` | F010/PAGE-016 Audit Log: result-affecting changes, newest first | Secretary | AC-033, AC-034, AC-035, AC-062 |

34 endpoints in total.
