<!-- agb:doc test-plan -->
<!-- agb:sources .ab/test-plan.json@5f1bdaf6c77c .ab/platform.json@5b5878cc0a6d docs/deliverables/PRD.md@c22dd7154f5f -->

# University Course Enrollment Cycle — Test Plan and Test Cases

<!-- agb:section cover -->
| Item | Value |
|---|---|
| Project name | University Course Enrollment Cycle |
| Document | Test Plan and Test Cases |
| Document number | UCE-TP |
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
- [2. Test Scope](#2-test-scope)
- [3. Test Strategy](#3-test-strategy)
- [4. Test Environment](#4-test-environment)
- [5. Entry and Exit Criteria](#5-entry-and-exit-criteria)
- [6. Requirements Coverage](#6-requirements-coverage)
- [8. Risks and Dependencies](#8-risks-and-dependencies)
- [Approval](#approval)
- [Appendix A. Test Cases](#appendix-a-test-cases)
- [Appendix B. Traceability Matrix](#appendix-b-traceability-matrix)

## 1. About This Document
<!-- agb:section intro -->

This document states what was tested in the University Course Enrollment Cycle system, how, and against which acceptance criteria. It is written for the client's QA lead. The acceptance criteria (`AC-001`–`AC-080`) and features (`F001`–`F010`) are defined in the Product Requirements Specification (UCE-PRD); the architecture and constraints (`CON-001`, `CON-002`) are in the Technical Design Specification (UCE-TRD). Execution results are in the Test Report (UCE-TR).

All test cases are automated; Appendix A lists them so they can be re-run or reproduced by hand.

## 2. Test Scope
<!-- agb:section scope -->

**In scope** — all features of the release:

| Module | Features |
|---|---|
| Sign-in and access control | F001 |
| Disciplines and prerequisites | F002 |
| Offerings and enrollment cycles | F003 |
| Student academic data | F004 |
| Applications, cancel and reapply | F005, F006 |
| Decision run, rerun and publication | F007, F008 |
| Results | F009 |
| Audit log | F010 |
| Constraints: decision-run duration, stuck-run recovery | CON-001, CON-002 |

**Not tested**
- Production hosting, TLS and the reverse proxy: no production deployment artifacts are part of this release; they must be verified in the client environment.
- External integrations: there are none (no SSO, email or university record system).
- Out-of-scope features listed in the PRD (waitlist, notifications, exports, and so on).
- Formal accessibility audit and browser compatibility beyond Chromium: end-to-end tests run in Chromium only.
- Real pilot data: the pilot scale is provisional (about 1,000 students, 100 offerings and 5,000 applications per cycle).

## 3. Test Strategy
<!-- agb:section strategy -->

| Level | What it covers | Tool | Test cases |
|---|---|---|---|
| Unit | Ranking and allocation, state machines, validation, client error handling | Vitest | 6 |
| Integration (API) | Each endpoint against a real PostgreSQL: rules, validation, permissions, transactions, concurrency | Vitest + Fastify request injection, real database | 57 |
| End-to-end (browser) | Key user journeys through the real web app and API; a few page-rendering checks with a mocked API | Playwright (Chromium) | 30 (23 against the real API, 7 with a mocked API) |
| **Total** | | | **93** |

**Types of testing**

| Type | Done | How |
|---|---|---|
| Functional | Yes | Every acceptance criterion has at least one test case (section 6) |
| Permissions | Yes | Every authenticated endpoint is called without a session (401) and with the wrong role (403); students calling other students' records get 404 |
| Boundary and error | Yes | Boundary values in the test titles (seat capacity 0/1, grade 0/10/10.01, cycle number 0/1/3/4, 50 vs 51 rows per page, watchdog at 9:59 and 10:01); malformed-input fuzzing of every write endpoint |
| Concurrency | Yes | 20-round races: decision run vs setup edit, cycle close vs application, publish vs rerun; parallel duplicate applications |
| Recovery | Yes | Injected engine failure, watchdog timeout, restart with a stuck run, database unavailable or slow |
| Performance | Partly | Ranking engine on generated pilot-scale data; a load and concurrency suite on large data sets; no production-like load test |
| Security | Yes | Security headers, Origin check, sign-in rate limits, session cookie flags, plus the separate security review (see the Security Review Report) |
| Compatibility | Partly | Chromium only; layouts checked at 360 px width |

**Automation.** All tests are automated and run with one command (`pnpm test:all`: type checks, unit and integration tests, end-to-end tests); the load suite runs separately (`pnpm test:load`). Concurrency tests run 20 rounds; intermediate development runs may reduce the rounds, and every pre-delivery run uses the full count.

**Test data.** Synthetic only. A seed command creates fixed accounts (one Secretary, 55 students), 55 disciplines, offerings, cycles in every status, complete and incomplete academic profiles, applications in every status and more than 50 audit entries; a volume command adds thousands of rows. Each test creates its own data under a unique academic period. No real student data is used.

## 4. Test Environment
<!-- agb:section environment -->

| Item | Value |
|---|---|
| Operating system | macOS (development machine); any OS running Node.js 22 and Docker |
| Runtime | Node.js 22, pnpm |
| Database | PostgreSQL 16 in Docker; separate databases for integration tests and end-to-end tests |
| Browser | Chromium (Playwright), headless |
| Application | API and web app started by the test runner on free local ports |
| External services | None exist; nothing is mocked except the API itself in the 7 mocked-API browser tests, which check rendering only |

## 5. Entry and Exit Criteria
<!-- agb:section entry-exit -->

**Entry**: dependencies installed, database container healthy, migrations applied, type checks and build pass.

**Exit**:
1. All 93 planned test cases implemented and executed.
2. All unit, integration and end-to-end tests pass; the load and concurrency suite passes.
3. Every acceptance criterion (80) and constraint (2) covered by at least one passing test case.
4. No open critical, high, medium or low security findings.
5. No open priority-1 defects from the independent acceptance review.
6. A targeted mutation check on boundary conditions shows no undetected change in security- or rule-critical code.

## 6. Requirements Coverage
<!-- agb:section traceability -->

| Item | Total | Covered | Not covered |
|---|---|---|---|
| Acceptance criteria | 80 | 80 | 0 |
| Constraints | 2 | 2 | 0 |
| Test cases implemented | 93 | 93 | 0 |

Every acceptance criterion and constraint is covered by at least one test case; Appendix B maps each criterion to its test cases. Five test cases verify technical safeguards that have no acceptance criterion of their own (security headers, health check, seed and account-import commands, console-error monitoring); they are listed in Appendix A without a requirement.

## 8. Risks and Dependencies
<!-- agb:section risks -->

| Risk | Effect on the conclusions |
|---|---|
| Test environment differs from production (no reverse proxy, TLS or production database tuning) | Deployment-specific behaviour must be verified in the client environment |
| Chromium-only browser tests | Other browsers in the agreed baseline are not verified automatically |
| Provisional pilot scale | The 5-minute decision-run target is verified against an estimate |
| Synthetic data | Real naming, data quality and volume may expose cases the seed does not |

## Approval
<!-- agb:section approval -->
| Role | Name | Signature | Date |
|---|---|---|---|
| Client QA lead |  |  |  |
| Project lead |  |  |  |

<!-- agb:appendix -->

## Appendix A. Test Cases
<!-- agb:section cases -->

All test cases have priority High (every feature is P0). Status "Implemented" means the test exists in the named file and runs in the automated suite.

**Sign-in and access**

| ID | Title | Level | Priority | Preconditions | Steps | Expected result | Covers | Status |
|---|---|---|---|---|---|---|---|---|
| AT-060 | Sign In form: Secretary lands on /secretary/cycles, Ana lands on /student/offerings (real … | End-to-end (real API) | High | seed Secretary secretary@example.edu; seed Student ana@example.edu (S001) | Sign In form: Secretary lands on /secretary/cycles, Ana lands on /student/offerings (real form, no dev login shortcut) | Sign In form: Secretary lands on /secretary/cycles, Ana lands on /student/offerings (real form, no dev login shortcut) | AC-036 | Implemented (`e2e/auth.spec.ts`) |
| AT-061 | POST /api/auth/login wrong password → 401 INVALID_CREDENTIALS “Email or password is incorr… | Integration | High | an inactive student account | POST /api/auth/login wrong password | 401 INVALID_CREDENTIALS “Email or password is incorrect.” and no Set-Cookie; inactive account with correct password → same 401 | AC-037 | Implemented (`apps/api/src/auth/auth.test.ts`) |
| AT-062 | Login limiter: 5 failed attempts for one email in 15 minutes still answer 401; the 6th → 4… | Integration | High | Seed data; test creates its own records | Login limiter: 5 failed attempts for one email in 15 minutes still answer 401; the 6th | 429 RATE_LIMITED; 20 failures from one IP across emails → 429 (window via injected clock) | AC-037 | Implemented (`apps/api/src/auth/auth.test.ts`) |
| AT-063 | No session: opening /secretary/cycles and /student/offerings redirects to /sign-in | End-to-end (real API) | High | Seed data; test creates its own records | No session: opening /secretary/cycles and /student/offerings redirects to /sign-in | No session: opening /secretary/cycles and /student/offerings redirects to /sign-in | AC-038 | Implemented (`e2e/auth.spec.ts`) |
| AT-064 | Every contract endpoint with auth: required, called without a session cookie → 401 (parame… | Integration | High | Seed data; test creates its own records | Every contract endpoint with auth: required, called without a session cookie | 401 (parameterised over every endpoint in the API contract) | AC-038 | Implemented (`apps/api/src/auth/auth-coverage.test.ts`, `apps/api/src/auth/role-guards.test.ts`) |
| AT-065 | Ana opens /secretary/disciplines directly → no-permission-message “You do not have permiss… | End-to-end (real API) | High | seed Student ana@example.edu (S001) | Ana opens /secretary/disciplines directly | no-permission-message “You do not have permission to access this page.”; no-permission-return-to-home-link leads to /student/offerings | AC-039 | Implemented (`e2e/auth.spec.ts`) |
| AT-066 | Same tab: Ana signs in, signs out with app-sign-out-btn, Secretary signs in, clicks Discip… | End-to-end (real API) | High | seed Student ana@example.edu (S001); seed Secretary secretary@example.edu | Same tab: Ana signs in, signs out with app-sign-out-btn, Secretary signs in, clicks Disciplines in app-nav | the discipline list renders (not No Permission) | AC-079 | Implemented (`e2e/auth.spec.ts`) |
| AT-067 | app-nav lists exactly Available Offerings, My Applications & Results, My Academic Data for… | End-to-end (real API) | High | seed Student ana@example.edu (S001); seed Secretary secretary@example.edu | app-nav lists exactly Available Offerings, My Applications & Results, My Academic Data for Ana and exactly the six Secretary items for the Secretary | app-nav lists exactly Available Offerings, My Applications & Results, My Academic Data for Ana and exactly the six Secretary items for the Secretary | AC-079 | Implemented (`e2e/auth.spec.ts`) |
| AT-068 | Sign out → Sign In page; browser Back does not restore the page and GET /api/auth/me → 401 | End-to-end (real API) | High | seed Student ana@example.edu (S001) | Sign out | Sign In page; browser Back does not restore the page and GET /api/auth/me → 401 | AC-080 | Implemented (`e2e/auth.spec.ts`) |
| AT-069 | Data request fails at network level → app-network-error “Connection problem. Check your ne… | End-to-end (mocked API) | High | Seed data; test creates its own records | Data request fails at network level | app-network-error “Connection problem. Check your network and try again.”; app-network-retry-btn refetches; typed form input kept | AC-070 | Implemented (`e2e/network.spec.ts`) |
| AT-088 | Login sets cookie session httpOnly, SameSite=Lax (Secure when SESSION_COOKIE_SECURE=true);… | Integration | High | Seed data; test creates its own records | Login sets cookie session httpOnly, SameSite=Lax (Secure when SESSION_COOKIE_SECURE=true); sessions table stores only the sha256 of the token; session older than 12 h | 401 | AC-036 | Implemented (`apps/api/src/auth/auth.test.ts`) |

**Disciplines**

| ID | Title | Level | Priority | Preconditions | Steps | Expected result | Covers | Status |
|---|---|---|---|---|---|---|---|---|
| AT-001 | Secretary POST /api/disciplines {code CS401, name Distributed Systems, creditValue 4, prer… | Integration | High | seed Secretary secretary@example.edu; disciplines MATH101, CS201 (prereq MATH101), CS301 (prereq CS201) | Secretary POST /api/disciplines {code CS401, name Distributed Systems, creditValue 4, prerequisiteIds [CS301]} | 201; GET /api/disciplines/:id returns prerequisites [CS301] | AC-001 | Implemented (`apps/api/src/catalog/disciplines.test.ts`) |
| AT-002 | Discipline validation: blank code → 400 fieldErrors code “Enter a discipline code.”; credi… | Integration | High | Seed data; test creates its own records | Discipline validation: blank code | 400 fieldErrors code “Enter a discipline code.”; creditValue 0 → 400 “Credit value must be a whole number of 1 or more.”; creditValue 1 → 201; nothing stored on 400 | AC-002, AC-043 | Implemented (`apps/api/src/catalog/disciplines.test.ts`) |
| AT-003 | POST /api/disciplines with a Student session → 403 FORBIDDEN; with no session → 401; no ro… | Integration | High | seed Student ana@example.edu (S001) | POST /api/disciplines with a Student session | 403 FORBIDDEN; with no session → 401; no row created | AC-003 | Implemented (`apps/api/src/catalog/disciplines.test.ts`) |
| AT-004 | Disciplines page with zero disciplines shows disciplines-empty prompting creation, with a … | End-to-end (mocked API) | High | Seed data; test creates its own records | Disciplines page with zero disciplines shows disciplines-empty prompting creation, with a link to /secretary/disciplines/new | Disciplines page with zero disciplines shows disciplines-empty prompting creation, with a link to /secretary/disciplines/new | AC-004 | Implemented (`e2e/catalog.spec.ts`) |
| AT-005 | Saving a discipline with code cs201 while CS201 exists → 409 DISCIPLINE_CODE_TAKEN “A disc… | Integration | High | Seed data; test creates its own records | Saving a discipline with code cs201 while CS201 exists | 409 DISCIPLINE_CODE_TAKEN “A discipline with this code already exists.”; code CS202 → 201 | AC-044 | Implemented (`apps/api/src/catalog/disciplines.test.ts`) |
| AT-006 | PATCH a discipline adding itself to prerequisiteIds → 400 “A discipline cannot be its own … | Integration | High | Seed data; test creates its own records | PATCH a discipline adding itself to prerequisiteIds | 400 “A discipline cannot be its own prerequisite.”; prerequisites unchanged | AC-045 | Implemented (`apps/api/src/catalog/disciplines.test.ts`) |
| AT-007 | Secretary edits a discipline name then clicks Cancel → app-discard-modal “Discard unsaved … | End-to-end (real API) | High | seed Secretary secretary@example.edu | Secretary edits a discipline name then clicks Cancel | app-discard-modal “Discard unsaved changes?”; Keep editing keeps the typed value; app-discard-confirm-btn returns to /secretary/disciplines and the stored name is unchanged | AC-068 | Implemented (`e2e/catalog.spec.ts`) |
| AT-008 | Secretary signs in, creates discipline CS401 with prerequisite CS301 on /secretary/discipl… | End-to-end (real API) | High | seed Secretary secretary@example.edu | Secretary signs in, creates discipline CS401 with prerequisite CS301 on /secretary/disciplines/new | app-toast “Discipline saved.” and the list shows CS401 with prerequisite count 1 | AC-001 | Implemented (`e2e/catalog.spec.ts`) |
| AT-081 | Fuzz each write endpoint (disciplines, offerings, cycles, academic profile, applications) … | Integration | High | Seed data; test creates its own records | Fuzz each write endpoint (disciplines, offerings, cycles, academic profile, applications) with schema-generated invalid bodies (wrong types, missing fields, 10k-char strings, negatives, NaN) | 400 with fieldErrors, never 500, and row counts unchanged | AC-002, AC-040, AC-041 | Implemented (`apps/api/src/enrollment/fuzz.test.ts`) |
| AT-087 | Prerequisite picker with 55 disciplines lists all 55 (more than one API page) | End-to-end (real API) | High | 55 disciplines | Prerequisite picker with 55 disciplines lists all 55 (more than one API page) | Prerequisite picker with 55 disciplines lists all 55 (more than one API page) | AC-001 | Implemented (`e2e/catalog.spec.ts`) |

**Offerings and cycles**

| ID | Title | Level | Priority | Preconditions | Steps | Expected result | Covers | Status |
|---|---|---|---|---|---|---|---|---|
| AT-009 | POST /api/offerings {CS201, 2026 Fall, section B, seatCapacity 30} → 201 and GET /api/offe… | Integration | High | Seed data; test creates its own records | POST /api/offerings {CS201, 2026 Fall, section B, seatCapacity 30} | 201 and GET /api/offerings/:offeringId returns the same discipline, period, section and capacity | AC-005 | Implemented (`apps/api/src/catalog/offerings.test.ts`) |
| AT-010 | Seat capacity 0 → 400 “Seat capacity must be a whole number of 1 or more.”; 2.5 → 400 same… | Integration | High | Seed data; test creates its own records | Seat capacity 0 | 400 “Seat capacity must be a whole number of 1 or more.”; 2.5 → 400 same message; 1 → 201; also rejected when sent straight to the API bypassing the form | AC-040 | Implemented (`apps/api/src/catalog/offerings.test.ts`) |
| AT-011 | Duplicate offering CS201 / 2026 Spring / A → 409 OFFERING_EXISTS “An offering with this di… | Integration | High | offering CS201-A in 2026 Spring with capacity 2 | Duplicate offering CS201 / 2026 Spring / A | 409 OFFERING_EXISTS “An offering with this discipline, period, and section already exists.”; section B → 201 | AC-046 | Implemented (`apps/api/src/catalog/offerings.test.ts`) |
| AT-012 | Cycle number 0 and 4 → 400 “Cycle number must be 1, 2, or 3.”, 1 and 3 → 201; applicationE… | Integration | High | Seed data; test creates its own records | Cycle number 0 and 4 | 400 “Cycle number must be 1, 2, or 3.”, 1 and 3 → 201; applicationEndAt equal to start → 400 “Application end must be after application start.”, start + 1 minute → 201 | AC-006, AC-007 | Implemented (`apps/api/src/cycles/cycles.test.ts`) |
| AT-013 | POST a second cycle 1 for 2026 Spring → 409 CYCLE_NUMBER_TAKEN “This cycle number is alrea… | Integration | High | 2026 Spring cycle 1 Results Published: S001 enrolled CS301-A, S002 rejected no_seats_rank_too_low CS301-A, S003 rejected prerequisite_not_completed CS301-A; 2026 Spring cycle 2 Open for Applications | POST a second cycle 1 for 2026 Spring | 409 CYCLE_NUMBER_TAKEN “This cycle number is already used for this academic period.”; cycle 3 for 2026 Spring → 201 | AC-052 | Implemented (`apps/api/src/cycles/cycles.test.ts`) |
| AT-014 | PATCH /api/cycles/:cycleId on the Open 2026 Spring cycle 2 → 409 CYCLE_NOT_EDITABLE and fi… | Integration | High | 2026 Spring cycle 2 Open for Applications; 2026 Fall cycle 1 Draft/Setup with one offering | PATCH /api/cycles/:cycleId on the Open 2026 Spring cycle 2 | 409 CYCLE_NOT_EDITABLE and fields unchanged; PATCH on the Draft 2026 Fall cycle 1 → 200 | AC-069 | Implemented (`apps/api/src/cycles/cycles.test.ts`) |
| AT-015 | Secretary saves an offering, a cycle and a student profile → app-toast shows “Offering sav… | End-to-end (real API) | High | seed Secretary secretary@example.edu | Secretary saves an offering, a cycle and a student profile | app-toast shows “Offering saved.”, “Cycle saved.” and “Student academic data saved.” respectively | AC-078 | Implemented (`e2e/offerings.spec.ts`) |
| AT-072 | Secretary opens 2026 Fall cycle 1 (Draft, one offering) with cycle-detail-open-application… | End-to-end (real API) | High | seed Secretary secretary@example.edu; 2026 Fall cycle 1 Draft/Setup with one offering | Secretary opens 2026 Fall cycle 1 (Draft, one offering) with cycle-detail-open-applications-btn | cycle-detail-status Open for Applications and the dashboard row shows “Open” | AC-047 | Implemented (`e2e/cycles.spec.ts`) |
| AT-073 | Open 2027 Spring cycle 1 (no offerings) → 409 “Add at least one offering for this period b… | Integration | High | 2027 Spring cycle 1 Draft/Setup with no offerings; a Draft cycle 2 of 2026 Summer (cycle 1 Closed) | Open 2027 Spring cycle 1 (no offerings) | 409 “Add at least one offering for this period before opening the cycle.”; open a Draft cycle 2 whose cycle 1 is Closed → 409 “The previous cycle must publish results before this cycle can open.” | AC-048, AC-049 | Implemented (`apps/api/src/cycles/cycles.test.ts`) |
| AT-078 | Discipline, offering, cycle and student academic pages show no delete action | End-to-end (real API) | High | seed Secretary secretary@example.edu | Discipline, offering, cycle and student academic pages show no delete action | Discipline, offering, cycle and student academic pages show no delete action | AC-067 | Implemented (`e2e/pages.spec.ts`) |
| AT-079 | Dashboard with zero cycles → cycles-empty “No cycles yet. Create a cycle to start enrollme… | End-to-end (mocked API) | High | Seed data; test creates its own records | Dashboard with zero cycles | cycles-empty “No cycles yet. Create a cycle to start enrollment setup.” with cycles-create-cycle-btn | AC-076 | Implemented (`e2e/cycles.spec.ts`) |
| AT-080 | Property: random action sequences through the state machines only reach transitions in the… | Unit | High | Seed data; test creates its own records | Property: random action sequences through the state machines only reach transitions in the tables — cycle draft_setup, open_for_applications, closed, decision_processing, results_published; application submitted, canceled, decision_pending, enrolled, rejected; run processing, completed_unpublished, failed, overwritten, published; profile complete, needs_secretary_review (INV-002) | Property: random action sequences through the state machines only reach transitions in the tables — cycle draft_setup, open_for_applications, closed, decision_processing, results_published; application submitted, canceled, decision_pending, enrolled, rejected; run processing, completed_unpublished, failed, overwritten, published; profile complete, needs_secretary_review (INV-002) | AC-047, AC-050 | Implemented (`packages/shared/src/state-machines.test.ts`) |
| AT-085 | Full cycle through the UI, own data: Secretary creates a discipline and an offering (“Offe… | End-to-end (real API) | High | seed Secretary secretary@example.edu; seed Student ana@example.edu (S001) | Full cycle through the UI, own data: Secretary creates a discipline and an offering (“Offering saved.”), raises its capacity 1 | 2, creates and opens a cycle; completes a student's academic profile; the student applies, cancels and re-applies (list shows Canceled and Submitted); Secretary closes the cycle, runs the decision, sees enrolled rows with rank on Results, publishes; the student sees Enrolled; Audit Log shows the capacity change “1 → 2”, the cancel and the publication | AC-005, AC-078, AC-008, AC-047, AC-016, AC-017, AC-065, AC-020, AC-057, AC-025, AC-029, AC-033, AC-063 | Implemented (`e2e/full-cycle.spec.ts`) |

**Academic data**

| ID | Title | Level | Priority | Preconditions | Steps | Expected result | Covers | Status |
|---|---|---|---|---|---|---|---|---|
| AT-017 | PUT S003 profile {completedCredits 60, gradeAverage 7.8, completedDisciplineIds [MATH101]}… | Integration | High | seed Student clara@example.edu (S003) with needs_secretary_review profile (completed credits missing, grade 7.8, MATH101) | PUT S003 profile {completedCredits 60, gradeAverage 7.8, completedDisciplineIds [MATH101]} | reviewStatus complete; audit has completed_credits_changed | AC-008 | Implemented (`apps/api/src/academic/academic.test.ts`) |
| AT-018 | PUT S001 profile with completedCredits null → reviewStatus needs_secretary_review, and GET… | Integration | High | 2026 Summer cycle 1 Closed with applicants S001, S002 complete and S003 needs_secretary_review | PUT S001 profile with completedCredits null | reviewStatus needs_secretary_review, and GET decision-readiness of a Closed cycle where S001 applied lists S001 as unresolved | AC-009 | Implemented (`apps/api/src/academic/academic.test.ts`) |
| AT-019 | Ana on /student/academic-data sees 110 credits, grade 8.4, MATH101 and CS201 and no edit c… | End-to-end (real API) | High | seed Student ana@example.edu (S001) profile 110 / 8.4 / MATH101, CS201; seed Student clara@example.edu (S003) | Ana on /student/academic-data sees 110 credits, grade 8.4, MATH101 and CS201 and no edit controls; Clara sees academic-data-review-status “Needs Secretary review.” | Ana on /student/academic-data sees 110 credits, grade 8.4, MATH101 and CS201 and no edit controls; Clara sees academic-data-review-status “Needs Secretary review.” | AC-010, AC-066 | Implemented (`e2e/academic.spec.ts`) |
| AT-020 | PUT /api/students/S001/academic-profile with a Student session → 403 FORBIDDEN and the pro… | Integration | High | Seed data; test creates its own records | PUT /api/students/S001/academic-profile with a Student session | 403 FORBIDDEN and the profile is unchanged | AC-011 | Implemented (`apps/api/src/academic/academic.test.ts`) |
| AT-021 | Profile bounds: completedCredits −1 and 10.5 → 400 “Completed credits must be a whole numb… | Integration | High | Seed data; test creates its own records | Profile bounds: completedCredits −1 and 10.5 | 400 “Completed credits must be a whole number of 0 or more.”, 0 → 200; gradeAverage −0.1 and 10.01 → 400 “Grade average must be between 0 and 10.”, 0 and 10 → 200 | AC-041, AC-042 | Implemented (`apps/api/src/academic/academic.test.ts`) |
| AT-070 | Student Academic Data with 55 students → 50 students-row on page 1, app-pagination to page… | End-to-end (real API) | High | seed Secretary secretary@example.edu; 55 students (S001–S055) | Student Academic Data with 55 students | 50 students-row on page 1, app-pagination to page 2 shows 5 rows and the URL has ?page=2 | AC-074 | Implemented (`e2e/academic.spec.ts`) |
| AT-071 | Paging GET /api/audit-log through every page of 3,000 entries collects exactly total items… | Integration | High | 3,000 audit entries (db:volume) | Paging GET /api/audit-log through every page of 3,000 entries collects exactly total items with no duplicates; pageSize=500 is capped at 50 | Paging GET /api/audit-log through every page of 3,000 entries collects exactly total items with no duplicates; pageSize=500 is capped at 50 | AC-074 | Implemented (`apps/api/src/audit/audit.test.ts`) |

**Applications**

| ID | Title | Level | Priority | Preconditions | Steps | Expected result | Covers | Status |
|---|---|---|---|---|---|---|---|---|
| AT-022 | Bruno POST /api/student/applications {CS201-A} in 2026 Spring cycle 2 → 201 status submitt… | Integration | High | seed Student bruno@example.edu (S002); 2026 Spring cycle 2 Open for Applications; CS201-A capacity 2 with 1 seat enrolled in cycle 1 (Ana) | Bruno POST /api/student/applications {CS201-A} in 2026 Spring cycle 2 | 201 status submitted, submittedAt set by the server within 2 s of the request, audit application_submitted | AC-012 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-023 | Second POST for the same offering → 409 DUPLICATE_APPLICATION “You already have an active … | Integration | High | Seed data; test creates its own records | Second POST for the same offering | 409 DUPLICATE_APPLICATION “You already have an active application for this offering.”; exactly one submitted application exists | AC-013 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-024 | 10 parallel POSTs by one student for one offering → exactly one 201, the rest 409 DUPLICAT… | Integration | High | Seed data; test creates its own records | 10 parallel POSTs by one student for one offering | exactly one 201, the rest 409 DUPLICATE_APPLICATION; one submitted row | AC-013 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-025 | Apply to an offering of a Closed cycle → 409 “Applications are not open for this cycle.”; … | Integration | High | 2026 Summer cycle 1 Closed; a Draft cycle with application window covering today; an Open cycle with applicationEndAt in the past | Apply to an offering of a Closed cycle | 409 “Applications are not open for this cycle.”; of a Draft cycle whose dates include today → 409 same; of an Open cycle whose applicationEndAt is yesterday → 201 | AC-014, AC-051 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-026 | Student opens /student/offerings when no cycle is Open → available-offerings-empty “No off… | End-to-end (mocked API) | High | Seed data; test creates its own records | Student opens /student/offerings when no cycle is Open | available-offerings-empty “No offerings are currently open for applications.” | AC-015 | Implemented (`e2e/enrollment.spec.ts`) |
| AT-027 | Ana (enrolled in CS301-A by cycle 1) applies to CS301-A in cycle 2 → 409 ALREADY_ENROLLED … | Integration | High | 2026 Spring cycle 1 Results Published: S001 enrolled CS301-A, S002 rejected no_seats_rank_too_low CS301-A, S003 rejected prerequisite_not_completed CS301-A | Ana (enrolled in CS301-A by cycle 1) applies to CS301-A in cycle 2 | 409 ALREADY_ENROLLED “You are already enrolled in this offering.” | AC-055 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-028 | Bruno signs in through the Sign In form, opens CS201-A from Available Offerings, clicks of… | End-to-end (real API) | High | seed Student bruno@example.edu (S002); 2026 Spring cycle 2 Open for Applications | Bruno signs in through the Sign In form, opens CS201-A from Available Offerings, clicks offering-detail-apply-btn | status page shows Submitted and the submission timestamp | AC-012 | Implemented (`e2e/enrollment.spec.ts`) |
| AT-029 | Bruno cancels his submitted CS201-A application → status Canceled and app-toast “Applicati… | End-to-end (real API) | High | seed Student bruno@example.edu (S002) with a submitted application in 2026 Spring cycle 2 Open for Applications | Bruno cancels his submitted CS201-A application | status Canceled and app-toast “Application canceled.”; the Secretary's Audit Log shows application_canceled for it | AC-016, AC-072 | Implemented (`e2e/enrollment.spec.ts`) |
| AT-030 | Cancel then re-apply to the same offering → a new application id with a later submittedAt;… | Integration | High | Seed data; test creates its own records | Cancel then re-apply to the same offering | a new application id with a later submittedAt; the old application stays canceled | AC-017 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-031 | Cancel an application whose cycle is Closed → 409 “Applications are not open for this cycl… | Integration | High | 2026 Summer cycle 1 Closed with a submitted application by S002 | Cancel an application whose cycle is Closed | 409 “Applications are not open for this cycle.”; status unchanged | AC-018 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-032 | Cancel an already canceled application → 200 with the same record, canceledAt unchanged, a… | Integration | High | Seed data; test creates its own records | Cancel an already canceled application | 200 with the same record, canceledAt unchanged, audit entry count unchanged | AC-019 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-075 | availableSeats: capacity 1 / 1 enrolled earlier → offering not in GET /api/student/offerin… | Integration | High | CS301-A capacity 1 filled in cycle 1; CS201-A capacity 2 with 1 enrolled in cycle 1 | availableSeats: capacity 1 / 1 enrolled earlier | offering not in GET /api/student/offerings; capacity 2 / 1 enrolled → listed; capacity lowered to 1 with 2 enrolled → save 200, availableSeats 0, published results unchanged | AC-054, AC-073 | Implemented (`apps/api/src/enrollment/seats.test.ts`) |
| AT-076 | Responses of GET /api/student/offerings, /api/student/offerings/:id and /api/student/appli… | Integration | High | Seed data; test creates its own records | Responses of GET /api/student/offerings, /api/student/offerings/:id and /api/student/applications contain no seat counts and no rank fields | Responses of GET /api/student/offerings, /api/student/offerings/:id and /api/student/applications contain no seat counts and no rank fields | AC-064 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-077 | Bruno's list shows his canceled and submitted applications newest first, canceled marked C… | End-to-end (real API) | High | seed Student bruno@example.edu (S002) with one canceled and one submitted application; a student with no applications | Bruno's list shows his canceled and submitted applications newest first, canceled marked Canceled; a student with none sees applications-empty “You have not applied to any offerings yet.” linking to Available Offerings | Bruno's list shows his canceled and submitted applications newest first, canceled marked Canceled; a student with none sees applications-empty “You have not applied to any offerings yet.” linking to Available Offerings | AC-065, AC-075 | Implemented (`e2e/enrollment.spec.ts`) |
| AT-083 | Concurrency, closed cycle × apply: close the cycle ∥ POST application, Math.min(20, Number… | Integration | High | pair: cycle close × application submit | Concurrency, closed cycle × apply: close the cycle ∥ POST application, Math.min(20, Number(process.env.TEST_ROUNDS) // 20) rounds | no application is created after the cycle became closed | AC-014 | Implemented (`apps/api/src/enrollment/races.test.ts`) |

**Decision**

| ID | Title | Level | Priority | Preconditions | Steps | Expected result | Covers | Status |
|---|---|---|---|---|---|---|---|---|
| AT-033 | POST /api/cycles/:id/decision-runs on 2026 Autumn cycle 1 → 202 processing and cycle decis… | Integration | High | 2026 Autumn cycle 1 Closed with only complete applicants, two applicants for a 1-seat offering | POST /api/cycles/:id/decision-runs on 2026 Autumn cycle 1 | 202 processing and cycle decision_processing; polling GET /api/decision-runs/:runId reaches completed_unpublished and the cycle is closed again | AC-020 | Implemented (`apps/api/src/enrollment/decision.test.ts`) |
| AT-034 | Run on 2026 Summer cycle 1 (S003 unresolved) → 409 UNRESOLVED_ACADEMIC_DATA “Resolve all s… | Integration | High | 2026 Summer cycle 1 Closed with applicants S001, S002 complete and S003 needs_secretary_review; a needs_secretary_review student with no application; an applicant with no academic profile | Run on 2026 Summer cycle 1 (S003 unresolved) | 409 UNRESOLVED_ACADEMIC_DATA “Resolve all student academic data before running the decision.” and no run row; a needs-review student without an application does not block; an applicant with no profile blocks | AC-021, AC-056 | Implemented (`apps/api/src/enrollment/decision.test.ts`) |
| AT-035 | allocate(): two eligible applicants for one seat, 110 vs 90 credits → the 110-credit appli… | Unit | High | Seed data; test creates its own records | allocate(): two eligible applicants for one seat, 110 vs 90 credits | the 110-credit applicant is enrolled rank 1, the other rejected no_seats_rank_too_low rank 2 | AC-022 | Implemented (`apps/api/src/enrollment/decision-engine.test.ts`) |
| AT-036 | allocate() tie-breakers: equal credits → higher grade first; equal credits and grade → ear… | Unit | High | Seed data; test creates its own records | allocate() tie-breakers: equal credits | higher grade first; equal credits and grade → earlier submittedAt first (1 ms apart); equal timestamp → lower student id first (S001 before S002) | AC-023 | Implemented (`apps/api/src/enrollment/decision-engine.test.ts`) |
| AT-037 | POST decision-runs while a run is processing → 409 DECISION_ALREADY_PROCESSING “Decision p… | Integration | High | Seed data; test creates its own records | POST decision-runs while a run is processing | 409 DECISION_ALREADY_PROCESSING “Decision processing is already in progress.”; two simultaneous POSTs → exactly one 202 | AC-024 | Implemented (`apps/api/src/enrollment/decision.test.ts`) |
| AT-038 | Engine throws (injected fault) → run failed with failureMessage, cycle closed, edit_locks … | Integration | High | Seed data; test creates its own records | Engine throws (injected fault) | run failed with failureMessage, cycle closed, edit_locks empty, earlier completed_unpublished results of the cycle unchanged | AC-058 | Implemented (`apps/api/src/enrollment/decision.test.ts`) |
| AT-039 | Watchdog with a fake clock: run started 10 min 1 s ago → failed and lock released; started… | Integration | High | Seed data; test creates its own records | Watchdog with a fake clock: run started 10 min 1 s ago | failed and lock released; started 9 min 59 s ago → still processing (no real waiting) | AC-058, CON-002 | Implemented (`apps/api/src/enrollment/decision.test.ts`) |
| AT-040 | While edit_locks holds a row, PATCH offering / discipline / cycle and PUT profile → 423 ED… | Integration | High | Seed data; test creates its own records | While edit_locks holds a row, PATCH offering / discipline / cycle and PUT profile | 423 EDIT_LOCKED “Editing is locked while decision processing is in progress.”; after release the same PATCH → 200 | AC-059 | Implemented (`apps/api/src/platform/edit-lock.test.ts`) |
| AT-041 | Offering edit page while the API reports a processing run → app-edit-lock-banner “Editing … | End-to-end (mocked API) | High | Seed data; test creates its own records | Offering edit page while the API reports a processing run | app-edit-lock-banner “Editing is locked while decision processing is in progress.” and inputs disabled | AC-059 | Implemented (`e2e/results.spec.ts`) |
| AT-042 | allocate(): applicant missing one direct prerequisite → rejected prerequisite_not_complete… | Unit | High | Seed data; test creates its own records | allocate(): applicant missing one direct prerequisite | rejected prerequisite_not_completed with rankPosition null, even with the highest credits | AC-061 | Implemented (`apps/api/src/enrollment/decision-engine.test.ts`) |
| AT-043 | allocate() on generated 5,000 applications / 100 offerings / 1,000 students: median of 3 s… | Unit | High | generated in the test, not seeded | allocate() on generated 5,000 applications / 100 offerings / 1,000 students: median of 3 single-threaded runs, executed alone, under 5 s on the CI runner | allocate() on generated 5,000 applications / 100 offerings / 1,000 students: median of 3 single-threaded runs, executed alone, under 5 s on the CI runner | CON-001 | Implemented (`apps/api/src/enrollment/decision-engine.test.ts`) |
| AT-044 | Property (random inputs): every applicant gets exactly one result; enrolled per offering ≤… | Unit | High | Seed data; test creates its own records | Property (random inputs): every applicant gets exactly one result; enrolled per offering ≤ availableSeats; output identical under any input order (INV-001) | Property (random inputs): every applicant gets exactly one result; enrolled per offering ≤ availableSeats; output identical under any input order (INV-001) | AC-022, AC-061 | Implemented (`apps/api/src/enrollment/decision-engine.test.ts`) |
| AT-045 | Secretary dashboard row for 2026 Summer cycle 1 shows cycles-unresolved-indicator; clickin… | End-to-end (real API) | High | seed Secretary secretary@example.edu; 2026 Summer cycle 1 Closed with S003 needs_secretary_review | Secretary dashboard row for 2026 Summer cycle 1 shows cycles-unresolved-indicator; clicking it opens /secretary/students | Secretary dashboard row for 2026 Summer cycle 1 shows cycles-unresolved-indicator; clicking it opens /secretary/students | AC-056 | Implemented (`e2e/cycles.spec.ts`) |
| AT-046 | Results page: results-publish-results-btn shows “Publish results for this cycle? Published… | End-to-end (real API) | High | seed Secretary secretary@example.edu; 2026 Autumn cycle 1 with a completed_unpublished run | Results page: results-publish-results-btn shows “Publish results for this cycle? Published results are final and cannot be changed.”; Cancel leaves Ready to publish; Publish shows “Results published and locked.” and the cycle reads Results Published | Results page: results-publish-results-btn shows “Publish results for this cycle? Published results are final and cannot be changed.”; Cancel leaves Ready to publish; Publish shows “Results published and locked.” and the cycle reads Results Published | AC-025, AC-060 | Implemented (`e2e/results.spec.ts`) |
| AT-047 | On a Results Published cycle: POST publication and POST decision-runs → 409 RESULTS_LOCKED… | Integration | High | 2026 Spring cycle 1 Results Published: S001 enrolled CS301-A, S002 rejected no_seats_rank_too_low CS301-A, S003 rejected prerequisite_not_completed CS301-A | On a Results Published cycle: POST publication and POST decision-runs | 409 RESULTS_LOCKED “Results are already published and locked.”; results unchanged | AC-026 | Implemented (`apps/api/src/enrollment/results.test.ts`) |
| AT-048 | Completed unpublished run → correct seat capacity → rerun completes → results come only fr… | Integration | High | Seed data; test creates its own records | Completed unpublished run | correct seat capacity → rerun completes → results come only from the new run, the old run is overwritten and its result rows deleted | AC-027 | Implemented (`apps/api/src/enrollment/results.test.ts`) |
| AT-050 | GET /api/cycles/:id/results after a run lists per offering enrolled rows with rankPosition… | Integration | High | Seed data; test creates its own records | GET /api/cycles/:id/results after a run lists per offering enrolled rows with rankPosition, rejected rows with reason, availableSeats and remainingSeats; the student's GET shows status decision_pending | GET /api/cycles/:id/results after a run lists per offering enrolled rows with rankPosition, rejected rows with reason, availableSeats and remainingSeats; the student's GET shows status decision_pending | AC-057 | Implemented (`apps/api/src/enrollment/results.test.ts`) |
| AT-051 | CS201-A capacity 2 with 2 enrolled in published cycle 1 → cycle 2 decision enrolls nobody … | Integration | High | an offering with capacity 2 fully enrolled by a published cycle 1 and applicants in cycle 2 | CS201-A capacity 2 with 2 enrolled in published cycle 1 | cycle 2 decision enrolls nobody in CS201-A and rejects its applicants no_seats_rank_too_low; with 1 enrolled, at most 1 enrolled in cycle 2 | AC-053 | Implemented (`apps/api/src/enrollment/results.test.ts`) |
| AT-082 | Concurrency, lock × setup write: start a run ∥ PATCH offering seat capacity, Math.min(20, … | Integration | High | pair: decision run start × offering capacity edit | Concurrency, lock × setup write: start a run ∥ PATCH offering seat capacity, Math.min(20, Number(process.env.TEST_ROUNDS) // 20) rounds | in every round the PATCH either commits before the lock or gets 423; no capacity change commits while the run is processing | AC-059 | Implemented (`apps/api/src/enrollment/races.test.ts`) |
| AT-084 | Concurrency, publish × rerun on the same cycle, Math.min(20, Number(process.env.TEST_ROUND… | Integration | High | pair: publication × decision rerun | Concurrency, publish × rerun on the same cycle, Math.min(20, Number(process.env.TEST_ROUNDS) // 20) rounds | never both a published cycle and a processing run; the loser gets 409 | AC-026 | Implemented (`apps/api/src/enrollment/races.test.ts`) |
| AT-086 | Restart recovery: a run left processing 11 minutes ago with the edit lock held → on API st… | Integration | High | Seed data; test creates its own records | Restart recovery: a run left processing 11 minutes ago with the edit lock held | on API startup the run is failed, the lock released and the cycle closed | AC-058, CON-002 | Implemented (`apps/api/src/enrollment/decision.test.ts`) |

**Results**

| ID | Title | Level | Priority | Preconditions | Steps | Expected result | Covers | Status |
|---|---|---|---|---|---|---|---|---|
| AT-049 | Bruno GET /api/student/applications/<Ana's application id> → 404 and the body contains non… | Integration | High | seed Student ana@example.edu (S001); seed Student bruno@example.edu (S002) | Bruno GET /api/student/applications/<Ana's application id> | 404 and the body contains none of Ana's data; POST its cancellation → 404 | AC-028 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-052 | Secretary Results page rows offer no cancel action for applications | End-to-end (mocked API) | High | Seed data; test creates its own records | Secretary Results page rows offer no cancel action for applications | Secretary Results page rows offer no cancel action for applications | AC-071 | Implemented (`e2e/results.spec.ts`) |
| AT-053 | GET /api/student/applications/:id → Clara's CS301-A has status rejected with reason prereq… | End-to-end (real API) | High | seed Student ana@example.edu (S001); 2026 Spring cycle 1 Results Published: S001 enrolled CS301-A, S002 rejected no_seats_rank_too_low CS301-A, S003 rejected prerequisite_not_completed CS301-A | GET /api/student/applications/:id | Clara's CS301-A has status rejected with reason prerequisite_not_completed (prerequisite not completed); Bruno's has reason no_seats_rank_too_low (no seats / rank too low) | AC-029 | Implemented (`e2e/enrollment.spec.ts`) |
| AT-054 | GET /api/student/applications/:id → Clara's CS301-A has status rejected with reason prereq… | Integration | High | 2026 Spring cycle 1 Results Published: S001 enrolled CS301-A, S002 rejected no_seats_rank_too_low CS301-A, S003 rejected prerequisite_not_completed CS301-A; Bruno's result shows the no seats / rank too low reason; Clara's shows the prerequisite not completed reason | GET /api/student/applications/:id | Clara's CS301-A has status rejected with reason prerequisite_not_completed (prerequisite not completed); Bruno's has reason no_seats_rank_too_low (no seats / rank too low) | AC-030, AC-031 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-055 | Bruno, rejected in cycle 1, has no application in cycle 2 until he applies; his POST for C… | Integration | High | 2026 Spring cycle 1 Results Published: S001 enrolled CS301-A, S002 rejected no_seats_rank_too_low CS301-A, S003 rejected prerequisite_not_completed CS301-A; 2026 Spring cycle 2 Open for Applications | Bruno, rejected in cycle 1, has no application in cycle 2 until he applies; his POST for CS301-A in cycle 2 | 201 | AC-032 | Implemented (`apps/api/src/enrollment/applications.test.ts`) |
| AT-074 | Close 2026 Spring cycle 2 → its submitted applications are reported as decision_pending by… | Integration | High | 2026 Spring cycle 2 Open for Applications | Close 2026 Spring cycle 2 | its submitted applications are reported as decision_pending by GET /api/student/applications | AC-050 | Implemented (`apps/api/src/cycles/cycles.test.ts`, `packages/shared/src/state-machines.test.ts`) |

**Audit log**

| ID | Title | Level | Priority | Preconditions | Steps | Expected result | Covers | Status |
|---|---|---|---|---|---|---|---|---|
| AT-016 | PATCH offering seatCapacity 2 → 3 → newest audit entry is seat_capacity_changed with actor… | Integration | High | Seed data; test creates its own records | PATCH offering seatCapacity 2 | 3 → newest audit entry is seat_capacity_changed with actor SEC001, objectId the offering, before 2, after 3 and summary containing “2 → 3” | AC-063 | Implemented (`apps/api/src/catalog/offerings.test.ts`) |
| AT-056 | GET /api/audit-log → items newest first with timestamp, actor {id, name}, actionType, obje… | Integration | High | more than 50 audit entries | GET /api/audit-log | items newest first with timestamp, actor {id, name}, actionType, objectType, objectId, summary; 50 per page | AC-033 | Implemented (`apps/api/src/audit/audit.test.ts`) |
| AT-057 | GET /api/audit-log with a Student session → 403; with no session → 401 | Integration | High | Seed data; test creates its own records | GET /api/audit-log with a Student session | 403; with no session → 401 | AC-034 | Implemented (`apps/api/src/audit/audit.test.ts`) |
| AT-058 | Audit Log with zero entries → audit-log-empty “No changes recorded.” | End-to-end (mocked API) | High | Seed data; test creates its own records | Audit Log with zero entries | audit-log-empty “No changes recorded.” | AC-035, AC-077 | Implemented (`e2e/audit.spec.ts`) |
| AT-059 | Secretary opens Audit Log → entries render and no export control exists | End-to-end (real API) | High | seed Secretary secretary@example.edu | Secretary opens Audit Log | entries render and no export control exists | AC-062 | Implemented (`e2e/audit.spec.ts`) |

**Technical safeguards**

| ID | Title | Level | Priority | Preconditions | Steps | Expected result | Covers | Status |
|---|---|---|---|---|---|---|---|---|
| AT-089 | Security headers and CSRF: responses carry X-Content-Type-Options nosniff and frame-ancest… | Integration | High | Seed data; test creates its own records | Security headers and CSRF: responses carry X-Content-Type-Options nosniff and frame-ancestors 'none'; a POST with a foreign Origin | 403 (DEC-014) | — | Implemented (`apps/api/src/platform/security.test.ts`) |
| AT-090 | GET /health → 200 {status: ok} without a session; with the database stopped → 503 {status:… | Integration | High | Seed data; test creates its own records | GET /health | 200 {status: ok} without a session; with the database stopped → 503 {status: degraded} | — | Implemented (`apps/api/src/platform/health.test.ts`) |
| AT-091 | pnpm db:fresh run twice exits 0 both times and prints one sign-in line per role; seed cont… | Integration | High | Seed data; test creates its own records | pnpm db:fresh run twice exits 0 both times and prints one sign-in line per role; seed contains every cycle, application, run and profile status listed in the state machines | pnpm db:fresh run twice exits 0 both times and prints one sign-in line per role; seed contains every cycle, application, run and profile status listed in the state machines | — | Implemented (`apps/api/prisma/seed.test.ts`) |
| AT-092 | pnpm --filter api seed seed/accounts.example.json creates accounts that can sign in; a sec… | Integration | High | Seed data; test creates its own records | pnpm --filter api seed seed/accounts.example.json creates accounts that can sign in; a second run reports created 0; an invalid role line aborts with its line number | pnpm --filter api seed seed/accounts.example.json creates accounts that can sign in; a second run reports created 0; an invalid role line aborts with its line number | — | Implemented (`apps/api/src/auth/seed-accounts.test.ts`) |
| AT-093 | Global Playwright fixture fails any test that logs a console error | End-to-end (real API) | High | Seed data; test creates its own records | Global Playwright fixture fails any test that logs a console error | Global Playwright fixture fails any test that logs a console error | — | Implemented (`e2e/console-errors.spec.ts`) |

## Appendix B. Traceability Matrix

| Requirement | Feature | Test cases |
|---|---|---|
| AC-001 | F002 | AT-001, AT-008, AT-087 |
| AC-002 | F002 | AT-002, AT-081 |
| AC-003 | F002 | AT-003 |
| AC-004 | F002 | AT-004 |
| AC-005 | F003 | AT-009, AT-085 |
| AC-006 | F003 | AT-012 |
| AC-007 | F003 | AT-012 |
| AC-008 | F004 | AT-017, AT-085 |
| AC-009 | F004 | AT-018 |
| AC-010 | F004 | AT-019 |
| AC-011 | F004 | AT-020 |
| AC-012 | F005 | AT-022, AT-028 |
| AC-013 | F005 | AT-023, AT-024 |
| AC-014 | F005 | AT-025, AT-083 |
| AC-015 | F005 | AT-026 |
| AC-016 | F006 | AT-029, AT-085 |
| AC-017 | F006 | AT-030, AT-085 |
| AC-018 | F006 | AT-031 |
| AC-019 | F006 | AT-032 |
| AC-020 | F007 | AT-033, AT-085 |
| AC-021 | F007 | AT-034 |
| AC-022 | F007 | AT-035, AT-044 |
| AC-023 | F007 | AT-036 |
| AC-024 | F007 | AT-037 |
| AC-025 | F008 | AT-046, AT-085 |
| AC-026 | F008 | AT-047, AT-084 |
| AC-027 | F008 | AT-048 |
| AC-028 | F009 | AT-049 |
| AC-029 | F009 | AT-053, AT-085 |
| AC-030 | F009 | AT-054 |
| AC-031 | F009 | AT-054 |
| AC-032 | F009 | AT-055 |
| AC-033 | F010 | AT-056, AT-085 |
| AC-034 | F010 | AT-057 |
| AC-035 | F010 | AT-058 |
| AC-036 | F001 | AT-060, AT-088 |
| AC-037 | F001 | AT-061, AT-062 |
| AC-038 | F001 | AT-063, AT-064 |
| AC-039 | F001 | AT-065 |
| AC-040 | F003 | AT-010, AT-081 |
| AC-041 | F004 | AT-021, AT-081 |
| AC-042 | F004 | AT-021 |
| AC-043 | F002 | AT-002 |
| AC-044 | F002 | AT-005 |
| AC-045 | F002 | AT-006 |
| AC-046 | F003 | AT-011 |
| AC-047 | F003 | AT-072, AT-080, AT-085 |
| AC-048 | F003 | AT-073 |
| AC-049 | F003 | AT-073 |
| AC-050 | F009 | AT-074, AT-080 |
| AC-051 | F005 | AT-025 |
| AC-052 | F003 | AT-013 |
| AC-053 | F008 | AT-051 |
| AC-054 | F005 | AT-075 |
| AC-055 | F005 | AT-027 |
| AC-056 | F007 | AT-034, AT-045 |
| AC-057 | F008 | AT-050, AT-085 |
| AC-058 | F007 | AT-038, AT-039, AT-086 |
| AC-059 | F007 | AT-040, AT-041, AT-082 |
| AC-060 | F008 | AT-046 |
| AC-061 | F007 | AT-042, AT-044 |
| AC-062 | F010 | AT-059 |
| AC-063 | F010 | AT-016, AT-085 |
| AC-064 | F005 | AT-076 |
| AC-065 | F006 | AT-077, AT-085 |
| AC-066 | F004 | AT-019 |
| AC-067 | F003 | AT-078 |
| AC-068 | F002 | AT-007 |
| AC-069 | F003 | AT-014 |
| AC-070 | F001 | AT-069 |
| AC-071 | F009 | AT-052 |
| AC-072 | F006 | AT-029 |
| AC-073 | F003 | AT-075 |
| AC-074 | F004 | AT-070, AT-071 |
| AC-075 | F009 | AT-077 |
| AC-076 | F003 | AT-079 |
| AC-077 | F010 | AT-058 |
| AC-078 | F003 | AT-015, AT-085 |
| AC-079 | F001 | AT-066, AT-067 |
| AC-080 | F001 | AT-068 |
| CON-001 | constraint | AT-043 |
| CON-002 | constraint | AT-039, AT-086 |
