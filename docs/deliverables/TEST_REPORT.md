<!-- agb:doc test-report -->
<!-- agb:sources docs/deliverables/TEST_PLAN.md@30da40fd9fe7 .ab/test-plan.json@5f1bdaf6c77c .ab/mutation.json@447f5b7dca67 -->
<!-- agb:run e55152a4-d3ed-4aad-a9d3-1672efc08e6e -->

# University Course Enrollment Cycle — Test Report

<!-- agb:section cover -->
| Item | Value |
|---|---|
| Project name | University Course Enrollment Cycle |
| Document | Test Report |
| Document number | UCE-TR |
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
- [1. Summary and Conclusion](#1-summary-and-conclusion)
- [2. Execution Results](#2-execution-results)
- [3. Requirements Coverage](#3-requirements-coverage)
- [4. Defects and Open Issues](#4-defects-and-open-issues)
- [5. Quality Assessment](#5-quality-assessment)
- [6. Risks and Recommendations](#6-risks-and-recommendations)
- [7. Limitations](#7-limitations)
- [Approval](#approval)

## 1. Summary and Conclusion
<!-- agb:section summary -->

**Result: all exit criteria of the Test Plan (UCE-TP) are met. The system can be delivered for acceptance**, on the condition that the client repeats a regression run in its own staging environment before production use (section 6).

All 337 automated tests executed before delivery passed, with no failures and no skipped tests. All 80 acceptance criteria are covered by passing test cases, and all 93 planned test cases are implemented. A mutation check, which deliberately breaks boundary conditions in the code, found that the tests caught 9 out of 9 changes.

- **Tested**: the repository at commit `3dbc773`, plus the delivery-stage changes committed with this report (one fix to the account-import command with its test, and one added role-check row).
- **When**: 2026-12-02, 13:57–14:06.
- **Environment**: macOS, Node.js 20.20, PostgreSQL 16 in Docker, Chromium (Playwright), with a separate test database per suite.

## 2. Execution Results
<!-- agb:section execution -->

| Level | Command | Tests | Passed | Failed | Skipped | Pass rate |
|---|---|---|---|---|---|---|
| Unit and API integration | `pnpm test` | 230 (30 files) | 230 | 0 | 0 | 100% |
| End-to-end (browser) | `pnpm test:e2e` | 63 | 63 | 0 | 0 | 100% |
| Load and concurrency | `pnpm test:load` | 44 (5 files) | 44 | 0 | 0 | 100% |
| **Total** | | **337** | **337** | **0** | **0** | **100%** |

The end-to-end and load suites ran at 13:57–14:02 against commit `3dbc773` (full suites, not selected files). The unit and integration suite was re-run at 14:05 after the account-import fix, so its count includes the new test. The 93 planned test cases are split across levels as: 57 integration, 30 end-to-end and 6 unit. Many test cases contain several automated tests, so there are more tests than test cases.

## 3. Requirements Coverage
<!-- agb:section coverage -->

| Status | Acceptance criteria |
|---|---|
| Verified (passing test case, task completed) | 80 |
| Test case written but not passing | 0 |
| Test case written but not executed | 0 |
| No test case | 0 |
| **Total** | **80** |

Both architecture constraints (`CON-001` concurrency safety, `CON-002` decision-run time limit) are covered by passing test cases. Appendix B of the Test Plan lists which test cases verify each acceptance criterion.

## 4. Defects and Open Issues
<!-- agb:section defects -->

**Found and fixed during testing**

| Source | Count | Severity | Status |
|---|---|---|---|
| Independent acceptance review (browser walkthrough, final round) | 6 | Priority 2 | All fixed |
| Delivery checks: role-check tests missing for one endpoint | 1 | Priority 1 | Fixed; tests added |
| Delivery checks: account-import command rejected a relative file path | 1 | Medium | Fixed; regression test added |
| Mutation check: 4 boundary changes initially not caught | 4 | Test gap | Tests added; now caught |

The fixed review findings included the Cycle Detail page not showing the decision state ("Ready to publish" or "Failed"), and the dashboard and Publish actions on Cycle Detail.

**Not fixed**: none of priority 1 or 2. Seven automated-check findings were reviewed and recorded as false positives, with the code evidence, and signed by the project lead. Examples are a sign-in guard written under a name the check does not recognise, and a test-only environment variable.

**Security**: 8 findings in the security ledger. 4 low were fixed, 1 informational was fixed, 1 informational was refuted, and 2 informational remain open (no action required). There are no open critical, high, medium or low findings. Details are in `SECURITY_REPORT.md`.

## 5. Quality Assessment
<!-- agb:section quality -->

| Exit criterion (Test Plan §5) | Result |
|---|---|
| 1. All 93 test cases implemented and executed | Met |
| 2. Unit, integration, end-to-end and load suites pass | Met (337/337) |
| 3. Every acceptance criterion and constraint covered by a passing test | Met (80/80, 2/2) |
| 4. No open critical/high/medium/low security findings | Met |
| 5. No open priority-1 defects from the acceptance review | Met |
| 6. Mutation check finds no undetected change in critical code | Met (9/9 caught) |

**Mutation check.** We changed boundary conditions in the code on purpose (for example `<` to `<=`, or removing a check) and confirmed that a test fails each time. This measures whether the tests actually check results, not just run the code. The check covered every source file with a matching test file across the project. In the first run, 4 of the 9 changes were not caught:

- the derived "decision pending" status of an application;
- the request headers set by the web app's API client;
- the line number reported for an invalid entry in the account-import file;
- the HSTS security header in production mode.

Tests were added for each. On the final run all 9 changes were caught and none survived.

**Browser tests against a real backend.** 23 of the 30 end-to-end test cases run against the real API and database. 7 use a simulated API and only check how pages render (empty lists, network failure, processing states that are hard to hold open).

**Code coverage**: not measured (section 7).

## 6. Risks and Recommendations
<!-- agb:section risks -->

- **Environment difference.** Testing used Node.js 20.20, but the specified runtime is Node.js 22. No reverse proxy or TLS was in front of the system. Repeat the full regression in the client's staging environment, with the production proxy and settings (see the Operations Manual).
- **Data volume.** The load tests use pilot-sized data, and the pilot scale is still provisional. If real cycles will be larger, re-run `pnpm test:load` with representative volumes, and time a decision run on a copy of real data.
- **Browsers.** Only Chromium was tested. If staff or students use Safari or Firefox, run a manual pass of the main flows there (apply, cancel, run decision, publish).
- **Accessibility and usability.** These were not formally tested. A short session with real secretaries and students is recommended before the pilot.

## 7. Limitations
<!-- agb:section limitations -->

- Code coverage was not measured. The project defines no coverage threshold or coverage script.
- End-to-end tests ran in Chromium only. Mobile devices and other browsers were not tested.
- 7 of the 30 end-to-end test cases use a simulated API, so they check rendering only.
- Performance was measured on a developer machine at pilot scale, not on production hardware or with real data volumes.
- Nothing was tested in a production-like deployment (reverse proxy, TLS, a separate database host).
- There are no external services to simulate. The system has no email, single sign-on or third-party integrations, so none were tested.

## Approval
<!-- agb:section approval -->
| Role | Name | Signature | Date |
|---|---|---|---|
| Client QA lead |  |  |  |
| Project lead |  |  |  |
