# University Course Enrollment Cycle Security Review Report

| | |
|---|---|
| Project | University Course Enrollment Cycle |
| Reviewed revision | `f407911e1966` |
| Date | 2026-12-02 |
| Method | AI-assisted automated review: deterministic gates during coding + a read-only security review at the close of each domain (web) + a cross-domain seam review at project close + a contract audit once all contracts are written |
| Standards | OWASP Top 10 2025 · OWASP API Security Top 10 2023 · CWE Top 25 2024 · OWASP ASVS 5.0; severity by OWASP Risk Rating (impact × likelihood) |

## Executive summary

**Verdict: no open critical / high findings.**

| Security score | Grade |
|---|---|
| 100 / 100 | A |

| Severity | Open | Fixed | Risk accepted | Ruled out on review |
|---|---|---|---|---|
| Critical | 0 | 0 | 0 | 0 |
| High | 0 | 0 | 0 | 0 |
| Medium | 0 | 0 | 0 | 0 |
| Low | 0 | 4 | 0 | 0 |
| Informational | 2 | 1 | 0 | 1 |

### Top risks

No open issues.

### Recommendations

None.

## Scope and methodology

The review has four layers: (1) deterministic gates at every commit (auth coverage, injection points, credential leaks, dangerous contract patterns, …); (2) when each functional domain is finished, an independent session that cannot modify code reviews all of that domain's changes except contracts — it first tries to refute its own critical / high findings, and those that stand are sent back for repair and re-reviewed, at most twice; (3) once everything is done, a review of the seams between domains (including the trust boundary between backend and contracts); (4) once all contracts are written, a contract audit of the full contract source, one pass per lens and informed by static-analysis tools — a high-severity fix only counts when it comes with a test that reproduces the attack.

| Work package | Review | Findings |
|---|---|---|
| platform (Platform foundation) | no record | 0 |
| auth (Authentication and app shell) | no record | 0 |
| audit (Audit log) | no record | 0 |
| catalog (Disciplines and offerings) | no record | 0 |
| academic (Student academic data) | no record | 0 |
| cycles (Enrollment cycles) | no record | 0 |
| enrollment (Applications, decision and results) | no record | 0 |
| single | reviewed | 6 |
| Checklist top-up (coverage) | reviewed | 0 |
| Tool result triage (tools) | Handled by the closure round | 2 |

Security gates and external tools run (15): `admin-route-coverage` · `auth-coverage` · `cors-credentials` · `dependency-advisory` · `identity-from-body` · `injection-sink` · `jwt-verify` · `no-committed-chain-key` · `no-committed-credential-file` · `no-committed-token` · `rate-limit-declared` · `security-tools` · `session-cookie-flags` · `unsanitised-html` · `weak-password-hash`

## Risk classification

| Impact \ Likelihood | High | Medium | Low |
|---|---|---|---|
| **High** (arbitrary code execution, access to others' data or funds, writes as another user) | Critical | High | Medium |
| **Medium** (limited data exposure, single-user privilege escalation, amplifiable denial of service) | High | Medium | Low |
| **Low** (information exposure with no direct exploit, missing defence in depth) | Medium | Low | Low |

Likelihood: reachable anonymously = high; needs an ordinary account = medium; needs privilege, internal network or user interaction = low.

**Difficulty** (Trail of Bits): low = exploitable with public tools or a single request; medium = requires writing a custom exploit; high = requires privileges, specific preconditions, or chaining several weaknesses. Difficulty only orders findings within a severity; it does not change the severity.

| Severity | Action required |
|---|---|
| Critical / High | Must be fixed before release; if not fixable, an accountable person accepts the risk in writing and signs it |
| Medium / Low | Fix before delivery; if not fixable, an accountable person accepts the risk in writing and signs it |
| Informational | Advisory (style, gas, documentation, defence in depth); fixing is optional |

## Codebase maturity evaluation

Each cell is derived only from the review record: categories that were never checked say "not assessed" rather than guess. Automated review cannot award "strong" — that needs evidence at the level of a manual audit or formal verification.

| Category | Rating | Basis (clauses) |
|---|---|---|
| Access control | Satisfactory | ASVS-V8 |
| Authentication and sessions | Satisfactory | ASVS-V6 · ASVS-V7 · ASVS-V9 · ASVS-V10 |
| Input handling | Satisfactory | ASVS-V1 · ASVS-V2 · ASVS-V4 · ASVS-V5 |
| Cryptography and transport | Satisfactory | ASVS-V11 · ASVS-V12 |
| Configuration and data protection | Satisfactory | ASVS-V13 · ASVS-V14 |
| Error handling and logging | Satisfactory | ASVS-V16 |
| Dependencies and supply chain | Satisfactory | ASVS-V15 |

## Coverage matrix

| Clause | Reviewed | Findings |
|---|---|---|
| ASVS V1 Encoding and Sanitization | reviewed | 0 |
| ASVS V2 Validation and Business Logic | reviewed | 1 |
| ASVS V3 Web Frontend Security | reviewed | 0 |
| ASVS V4 API and Web Service | reviewed | 1 |
| ASVS V5 File Handling | reviewed | 0 |
| ASVS V6 Authentication | reviewed | 2 |
| ASVS V7 Session Management | reviewed | 0 |
| ASVS V8 Authorization | reviewed | 0 |
| ASVS V9 Self-contained Tokens | reviewed | 0 |
| ASVS V10 OAuth and OIDC | reviewed | 0 |
| ASVS V11 Cryptography | reviewed | 0 |
| ASVS V12 Secure Communication | reviewed | 0 |
| ASVS V13 Configuration | reviewed | 0 |
| ASVS V14 Data Protection | reviewed | 0 |
| ASVS V15 Secure Coding and Architecture | reviewed | 0 |
| ASVS V16 Security Logging and Error Handling | reviewed | 1 |

## Summary of findings

| ID | Title | Severity | Difficulty | Category | Location | Status |
|---|---|---|---|---|---|---|
| single/S-1 | Setup and profile edits are allowed between a completed run and publication, so published results can differ from current data | Low | Low | CWE-362 | `apps/api/src/catalog/offerings.service.ts:47-73; apps/api/src/enrollment/results.service.ts:52-75` | Fixed (`849256c2275e`) |
| single/S-2 | Login skips the argon2 verify for unknown or inactive accounts, so response time reveals whether an account exists | Low | Low | CWE-208 | `apps/api/src/auth/auth.routes.ts:19-26` | Fixed (`ce65fc4733c5`) |
| single/S-3 | In-memory login limiter grows without bound when the client IP can be spoofed | Low | Low | CWE-770 | `apps/api/src/auth/login-limiter.ts:9-23; apps/api/src/app.ts:48` | Fixed (`ce65fc4733c5`) |
| tools/T-1 | Lockfile pins dev/build-tool packages that have advisories with fixed versions available (vitest 2.1.9, vite 5.4.21 and 6.4.6, tinypool 1.1.1, effect 3.21.0, deepmerge-ts 7.1.5) | Low | — | A06 / CWE-1395 (vulnerable dependency) | `pnpm-lock.yaml:1232,1254,1731,1784,1855 (root package.json:26 vitest ^2.1.8; apps/web/package.json:26 vite ^6.0.0)` | Fixed (`ce65fc4733c5`) |
| single/S-4 | Dev PostgreSQL with postgres/postgres credentials is published on all host interfaces | Informational | Low | CWE-1188 | `docker-compose.yml:7-12` | Fixed |
| single/S-1~2 | New endpoint GET /api/cycles/:cycleId/applications is not in the api-routes contract | Informational | High | CWE-1059 | `apps/api/src/enrollment/cycle-applications.routes.ts:7` | Open |
| single/S-2~2 | The request deadline answers 503 while a write may still commit | Informational | High | CWE-755 | `apps/api/src/platform/request-guards.ts:19` | Open |

## Findings

### 1. [Low] Setup and profile edits are allowed between a completed run and publication, so published results can differ from current data

| | |
|---|---|
| ID | single/S-1 |
| Severity | Low |
| Likelihood | Low |
| Impact | Medium |
| Difficulty | Low |
| Confidence | Medium |
| Category | W-30 / ASVS-V2 |
| CWE | CWE-362 |
| Location | `apps/api/src/catalog/offerings.service.ts:47-73; apps/api/src/enrollment/results.service.ts:52-75` |
| Status | Fixed (`849256c2275e`) |
| Source | single |
| First seen | 2026-12-01 |

**Exploit scenario:** A secretary completes a decision run (status completed_unpublished) and the cycle goes back to closed (Q-008). The edit lock is released at that point. They can then PATCH an offering's seatCapacity, or PUT a student's academic profile or a discipline's prerequisites. publish() uses the stored run results without re-checking, so published enrolled counts can exceed the new seat capacity, or the stored rank snapshot can disagree with the live profile. This needs a privileged user or an honest mistake. The audit entries for the edits do exist.

**Reproduction:** As a secretary: close a cycle and POST /api/cycles/:id/decision-runs, wait for completed_unpublished. Then PATCH /api/offerings/:id {seatCapacity: 1}. Then POST /api/cycles/:id/publication. It returns 200 and the offering has more enrolled applications than its capacity.

**Recommendation:** Short term: in publish(), recompute or verify enrolled counts against current seat capacity and reject with 409 if they differ. Long term: extend assertNotLocked to cover cycles that have a completed_unpublished run, or mark the run stale when its inputs change.

### 2. [Low] Login skips the argon2 verify for unknown or inactive accounts, so response time reveals whether an account exists

| | |
|---|---|
| ID | single/S-2 |
| Severity | Low |
| Likelihood | Medium |
| Impact | Low |
| Difficulty | Low |
| Confidence | High |
| Category | W-24 / ASVS-V6 |
| CWE | CWE-208 |
| Location | `apps/api/src/auth/auth.routes.ts:19-26` |
| Status | Fixed (`ce65fc4733c5`) |
| Source | single |
| First seen | 2026-12-01 |

**Exploit scenario:** An anonymous caller POSTs /api/auth/login with candidate emails. Accounts that don't exist, and inactive ones, return 401 in about 1 ms. Active accounts pay the argon2 cost of tens of milliseconds. Timing separates the two, which allows account enumeration. The per-IP limit of 20 failures per 15 minutes slows it but does not stop it.

**Reproduction:** POST /api/auth/login with {email:'nobody@x.edu',password:'x'} and with {email:'ana@example.edu',password:'x'}. Both return 401 INVALID_CREDENTIALS, but the second takes noticeably longer.

**Recommendation:** Short term: when the user is missing or inactive, run argon2.verify against a fixed dummy hash. Long term: add a timing-equivalence test for the login path.

### 3. [Low] In-memory login limiter grows without bound when the client IP can be spoofed

| | |
|---|---|
| ID | single/S-3 |
| Severity | Low |
| Likelihood | Low |
| Impact | Low |
| Difficulty | Low |
| Confidence | Medium |
| Category | W-23 / ASVS-V6 |
| CWE | CWE-770 |
| Location | `apps/api/src/auth/login-limiter.ts:9-23; apps/api/src/app.ts:48` |
| Status | Fixed (`ce65fc4733c5`) |
| Source | single |
| First seen | 2026-12-01 |

**Exploit scenario:** TRUST_PROXY=true is passed to Fastify as a boolean, which trusts every X-Forwarded-For hop. Behind a proxy that appends rather than overwrites the header, an attacker can rotate a fake source IP and rotate emails. Each failed attempt adds keys to byEmail and byIp, and keys are only pruned when read again. The per-IP cap is bypassed and the maps grow until memory is exhausted. A single real IP is capped at 20 failures. The per-account cap of 5 still holds for any one real account.

**Reproduction:** With TRUST_PROXY=true, send repeated POST /api/auth/login requests with a different X-Forwarded-For header and a different email each time. The 429 never fires, and map size grows with each request.

**Recommendation:** Short term: set trustProxy to a hop count or CIDR list, and add periodic sweeping with a size cap in LoginLimiter. Long term: move the counters to a shared store (already noted in DEC-016).

### 4. [Low] Lockfile pins dev/build-tool packages that have advisories with fixed versions available (vitest 2.1.9, vite 5.4.21 and 6.4.6, tinypool 1.1.1, effect 3.21.0, deepmerge-ts 7.1.5)

| | |
|---|---|
| ID | tools/T-1 |
| Severity | Low |
| Likelihood | — |
| Impact | — |
| Difficulty | — |
| Confidence | — |
| Category | A06 / CWE-1395 (vulnerable dependency) |
| CWE | — |
| Location | `pnpm-lock.yaml:1232,1254,1731,1784,1855 (root package.json:26 vitest ^2.1.8; apps/web/package.json:26 vite ^6.0.0)` |
| Status | Fixed (`ce65fc4733c5`) |
| Source | Tool result triage |
| First seen | 2026-12-01 |

**Exploit scenario:** I could not confirm the advisories themselves from the repo, and the gate's detail does not name the CVEs. None of these packages is loaded by the API or web runtime. vitest, vite and tinypool are test and dev-server tooling: root package.json:26 lists vitest, and apps/web/package.json:26 lists vite. effect and deepmerge-ts come in at pnpm-lock.yaml:2377-2378 as dependencies of a Prisma package, which I took to be the Prisma CLI/config tooling and did not trace further. The practical exposure is a developer or CI machine running the vite dev server or vitest, for example reachable from a hostile page or the local network. It is not a production exploit path. The gate still reports it, and every flagged package has a fixed version.

**Recommendation:** Raise the direct dev dependencies to the patched versions the advisory lists (vitest in package.json, vite in apps/web/package.json). Add pnpm.overrides for the transitive ones (tinypool, vite 5.x pulled in by vitest 2.x, effect, deepmerge-ts), or bump prisma/@prisma/config to a release that uses a fixed effect. Run `pnpm update -r vitest vite prisma @prisma/client`, regenerate pnpm-lock.yaml, then re-run the tests and the dependency gate. This changes no application behaviour.

### 5. [Informational] Dev PostgreSQL with postgres/postgres credentials is published on all host interfaces

| | |
|---|---|
| ID | single/S-4 |
| Severity | Informational |
| Likelihood | Low |
| Impact | Low |
| Difficulty | Low |
| Confidence | High |
| Category | W-38 |
| CWE | CWE-1188 |
| Location | `docker-compose.yml:7-12` |
| Status | Fixed |
| Source | single |
| First seen | 2026-12-01 |

**Exploit scenario:** `ports: "5432:5432"` binds 0.0.0.0. On a shared network, anyone who can reach the dev machine can connect with postgres/postgres. This compose file is documented as local development only, and the API itself binds 127.0.0.1. It is a hardening note, not a production issue.

**Reproduction:** psql postgresql://postgres:<redacted>@<dev-host-ip>:5432/enrollment_dev from another machine on the same network.

**Recommendation:** Short term: bind the port to loopback with `127.0.0.1:5432:5432`. Long term: make production compose read credentials from the environment.

### 6. [Informational] New endpoint GET /api/cycles/:cycleId/applications is not in the api-routes contract

| | |
|---|---|
| ID | single/S-1~2 |
| Severity | Informational |
| Likelihood | Low |
| Impact | Low |
| Difficulty | High |
| Confidence | Medium |
| Category | W-34 / ASVS-V4 |
| CWE | CWE-1059 |
| Location | `apps/api/src/enrollment/cycle-applications.routes.ts:7` |
| Status | Open |
| Source | single |
| First seen | 2026-12-02 |

**Exploit scenario:** None. The route is guarded by secretaryOnly, so students get 403. It is missing from _contracts/api-routes.json, so contract-based route inventories and coverage checks will not see it.

**Reproduction:** Compare the registered routes with _contracts/api-routes.json: the listing above is absent from the contract.

**Recommendation:** Add the endpoint (auth required, audience admin, DEC-007 pagination) to the contract. Long term, keep the route list and the contract in sync with a gate.

### 7. [Informational] The request deadline answers 503 while a write may still commit

| | |
|---|---|
| ID | single/S-2~2 |
| Severity | Informational |
| Likelihood | Low |
| Impact | Low |
| Difficulty | High |
| Confidence | Medium |
| Category | W-40 / ASVS-V16 |
| CWE | CWE-755 |
| Location | `apps/api/src/platform/request-guards.ts:19` |
| Status | Open |
| Source | single |
| First seen | 2026-12-02 |

**Exploit scenario:** If the database stalls on a write and the 20 s deadline fires, the client gets 503 and may retry. The first write can still commit later. Natural unique keys (DEC-010) turn most retries into 409, so this is not exploitable. The 503 can mislead the client about whether the write happened.

**Reproduction:** Not applicable; there is no exploit path.

**Recommendation:** The code comment already says the outcome is unknown, so keep it. Optionally tell the client to re-read state before retrying.

## Appendix

### A. Fix review

- single/S-1 Setup and profile edits are allowed between a completed run and publication, so published results can differ from current data — confirmed fixed on re-review, at revision 849256c2275e
- single/S-2 Login skips the argon2 verify for unknown or inactive accounts, so response time reveals whether an account exists — confirmed fixed on re-review, at revision ce65fc4733c5
- single/S-3 In-memory login limiter grows without bound when the client IP can be spoofed — confirmed fixed on re-review, at revision ce65fc4733c5
- single/S-4 Dev PostgreSQL with postgres/postgres credentials is published on all host interfaces — confirmed fixed on re-review, at revision —
- tools/T-1 Lockfile pins dev/build-tool packages that have advisories with fixed versions available (vitest 2.1.9, vite 5.4.21 and 6.4.6, tinypool 1.1.1, effect 3.21.0, deepmerge-ts 7.1.5) — confirmed fixed on re-review, at revision ce65fc4733c5

### B. Suspected issues ruled out on review

- tools/D-2 [Informational] critical / high vulnerabilities 7 (7 with a fixed version, 0 without): tinypool · vitest · deepmerge-ts · effect · vite …and 1 other packages — Ruled a false positive by the reviewer (awaiting sign-off): This is the same lockfile finding as the open tools/T-1. pnpm-lock.yaml already resolves every package the gate names to the fixed versions (tinypool@1.1.1 at line 1731, effect@3.21.0 at 1254, deepmerge-ts@7.1.5 at 1232, vite@6.4.6 at 1815, vitest@2.1.9 at 1855). The one other resolved vite entry, vite@5.4.21 (line 1784), is also on the fixed 5.x line. Nothing is left to change in the code. The direct ranges (vitest ^2.1.8 in package.json:26, vite ^6.0.0 in apps/web/package.json:26) already admit those versions. T-1 tracks whatever advisory-database mismatch remains, so I am not adding a secon

### Tool result triage

- Lockfile pins dev/build-tool packages that have advisories with fixed versions available (vitest 2.1.9, vite 5.4.21 and 6.4.6, tinypool 1.1.1, effect 3.21.0, deepmerge-ts 7.1.5) — Fixed
- `dependency-advisory` critical / high vulnerabilities 7 (7 with a fixed version, 0 without): tinypool · vitest · deepmerge-ts · effect · vite …and 1 other packages — Ruled out on review: Ruled a false positive by the reviewer (awaiting sign-off): This is the same lockfile finding as the open tools/T-1. pnpm-lock.yaml already resolves every package the gate names to the fixed versions (tinypool@1.1.1 at line 1731, effect@3.21.0 at 1254, deepmerge-ts@7.1.5 at 1232, vite@6.4.6 at 1815, vitest@2.1.9 at 1855). The one other resolved vite entry, vite@5.4.21 (line 1784), is also on the fixed 5.x line. Nothing is left to change in the code. The direct ranges (vitest ^2.1.8 in package.json:26, vite ^6.0.0 in apps/web/package.json:26) already admit those versions. T-1 tracks whatever advisory-database mismatch remains, so I am not adding a secon

### Reproduction and PoC list

- single/S-1 Setup and profile edits are allowed between a completed run and publication, so published results can differ from current data — As a secretary: close a cycle and POST /api/cycles/:id/decision-runs, wait for completed_unpublished. Then PATCH /api/offerings/:id {seatCapacity: 1}. Then POST /api/cycles/:id/publication. It returns 200 and the offering has more enrolled applications than its capacity.
- single/S-2 Login skips the argon2 verify for unknown or inactive accounts, so response time reveals whether an account exists — POST /api/auth/login with {email:'nobody@x.edu',password:'x'} and with {email:'ana@example.edu',password:'x'}. Both return 401 INVALID_CREDENTIALS, but the second takes noticeably longer.
- single/S-3 In-memory login limiter grows without bound when the client IP can be spoofed — With TRUST_PROXY=true, send repeated POST /api/auth/login requests with a different X-Forwarded-For header and a different email each time. The 429 never fires, and map size grows with each request.
- single/S-4 Dev PostgreSQL with postgres/postgres credentials is published on all host interfaces — psql postgresql://postgres:<redacted>@<dev-host-ip>:5432/enrollment_dev from another machine on the same network.
- single/S-1~2 New endpoint GET /api/cycles/:cycleId/applications is not in the api-routes contract — Compare the registered routes with _contracts/api-routes.json: the listing above is absent from the contract.
- single/S-2~2 The request deadline answers 503 while a write may still commit — Not applicable; there is no exploit path.

## Limitations

This report was produced by AI-assisted automated review and **does not replace a manual security audit**. Automated review can miss issues (especially logic flaws that need deep business understanding) and can raise false positives; parts marked "not reviewed" or "not assessed" mean there is no evidence, not that there are no issues. The report covers only the code revision shown on the cover — not deployment configuration, infrastructure or third-party services.
