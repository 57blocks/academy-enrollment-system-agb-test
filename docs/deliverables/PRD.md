<!-- agb:doc prd -->
<!-- agb:sources docs/PRD.md@817d572835ec .ab/prd.json@a0a7da2d8c41 .ab/questions.json@93d983a88fd7 -->

# University Course Enrollment Cycle — Product Requirements Specification

<!-- agb:section cover -->
| Item | Value |
|---|---|
| Project name | University Course Enrollment Cycle |
| Document | Product Requirements Specification |
| Document number | UCE-PRD |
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
- [2. Background and Goals](#2-background-and-goals)
- [3. User Roles](#3-user-roles)
- [4. Scope](#4-scope)
- [5. Core Business Flows](#5-core-business-flows)
- [6. Functional Description](#6-functional-description)
- [7. Pages and Information Architecture](#7-pages-and-information-architecture)
- [8. Non-functional Requirements](#8-non-functional-requirements)
- [9. Assumptions, Constraints and Open Items](#9-assumptions-constraints-and-open-items)
- [10. Glossary](#10-glossary)
- [Approval](#approval)
- [Appendix A. Requirements Traceability](#appendix-a-requirements-traceability)

## 1. About This Document
<!-- agb:section intro -->

This document describes what the University Course Enrollment Cycle system does, for whom, and under which rules. It is written for the university's product owner and the people who will accept the system: the enrollment office (Secretaries), IT, and testers.

It is based on the client's requirements document *PRD: University Course Enrollment Cycle*, version 1.0 (2026-08-20), and on the decisions taken with the client while the requirements were clarified. Where the original document left a point open ("To be confirmed"), the decision taken is stated here and listed in section 9. Feature numbers (`F001`–`F010`) and acceptance criteria (`AC-001`–`AC-080`) match the normalized requirements and are used for acceptance; Appendix A maps each feature to its criteria.

There is no design prototype for this project; screens follow the page structure in section 7, and layout and visual style were decided by the implementer.

## 2. Background and Goals
<!-- agb:section background -->

Universities need a clear, fair way to let students apply for specific course sections (offerings) and to allocate a limited number of seats. Today ranking applicants is manual work for the enrollment office, rules are hard to apply consistently, and incomplete student records can lead to unfair outcomes.

The system replaces this with a controlled enrollment cycle: the Secretary prepares disciplines, offerings and student academic data; students apply while a cycle is open; after the cycle closes the system checks prerequisites and ranks applicants automatically; the Secretary reviews and publishes the results, which are then final.

**Goals**

1. Students complete an application in under 2 minutes.
2. No manual ranking: allocation is computed by the system with a fixed, published rule.
3. No result is published while an applicant's academic data is incomplete.
4. The Secretary can publish results on the same working day the applications close.
5. A decision run completes in under 5 minutes for the pilot data set.

These are internal success measures; they are not shown in the user interface.

**Figure 2-1 System context**

```mermaid
flowchart LR
    Student["Student"] -->|browses, applies, cancels, views results| System["Course Enrollment System"]
    Secretary["Secretary"] -->|sets up disciplines, offerings, cycles, academic data| System
    Secretary -->|runs decision, publishes results, reviews audit log| System
    Operator["IT operator"] -->|loads accounts from a seed file| System
    System -->|stores| DB[("Enrollment database")]
```

There is no integration with other university systems: academic data is entered by the Secretary, and accounts are loaded by IT from a file.

## 3. User Roles
<!-- agb:section roles -->

| Role | Description | Main needs | Key actions |
|---|---|---|---|
| Student | An enrolled student with a seeded account | Find open offerings, apply quickly, understand the outcome | Browse available offerings, apply, cancel and reapply while the cycle is open, view own applications, results and academic data |
| Secretary | Enrollment office staff; the only administrative role | Run the enrollment cycle end to end without manual ranking | Manage disciplines, offerings, cycles and student academic data; open and close cycles; run the decision; publish results; read the audit log |

There is no separate administrator role. Students only ever see their own data; the Secretary sees and manages everything in scope. Accounts are created by IT from a seed file; there is no self-registration and no in-app account management.

**Figure 3-1 Roles and modules**

```mermaid
flowchart LR
    Student["Student"] -->|apply / cancel| Apps["Applications"]
    Student -->|view| Offers["Available offerings"]
    Student -->|view own| Results["Results"]
    Student -->|view own| Acad["Academic data"]
    Secretary["Secretary"] -->|create / edit| Catalog["Disciplines and offerings"]
    Secretary -->|create / open / close| Cycles["Enrollment cycles"]
    Secretary -->|enter and resolve| Acad
    Secretary -->|run / publish| Results
    Secretary -->|read| Audit["Audit log"]
```

## 4. Scope
<!-- agb:section scope -->

**In scope**

| Module | Summary |
|---|---|
| Sign-in and access | Email and password sign-in for seeded Student and Secretary accounts; role-based access (F001) |
| Disciplines and prerequisites | Secretary registers disciplines with code, name, credit value and prerequisite list (F002) |
| Offerings and cycles | Secretary creates sections for an academic period with a seat capacity, and up to three enrollment cycles per period (F003) |
| Student academic data | Secretary enters completed credits, grade average and completed disciplines; incomplete records are flagged for review (F004) |
| Applications | Students browse open offerings, apply, cancel and reapply while the cycle is open (F005, F006) |
| Decision and publication | Automated eligibility check and ranking, rerun before publication, locked publication (F007, F008) |
| Results | Students see their own outcome and reason; the Secretary sees enrolled and rejected lists and remaining seats (F009) |
| Audit log | Secretary-visible record of every change that affects results (F010) |

**Not in scope**

- Native mobile apps (the web app is responsive and works in mobile browsers).
- University single sign-on and any integration with external university systems.
- A separate administrator role, instructor/professor roles, and instructor or schedule fields.
- Self-registration, password reset and in-app account management.
- Manual overrides of results, waitlists, automatic carry-over of rejected students to the next cycle, and student confirmation or decline of a seat.
- Email or SMS notifications.
- Limits on how many offerings a student may be enrolled in, student preference ranking, professor approval and schedule-conflict detection.
- Reruns, versioning or edits after results are published.
- Delete actions for disciplines, offerings, cycles and academic profiles.
- Audit log export and data import/export templates.
- Showing remaining seats or rank positions to students.

**Figure 4-1 Module map**

```mermaid
flowchart TD
    subgraph SecretaryArea["Secretary workbench"]
        D["Disciplines"] --> O["Offerings"]
        O --> C["Cycles"]
        A["Student academic data"] --> R["Decision and results"]
        C --> R
        L["Audit log"]
    end
    subgraph StudentArea["Student workbench"]
        AO["Available offerings"] --> AP["Applications"]
        AP --> MR["My applications and results"]
        MD["My academic data"]
    end
    C -->|open cycle| AO
    R -->|published| MR
    subgraph Out["Not in this release"]
        X1["SSO"]
        X2["Notifications"]
        X3["Waitlist"]
        X4["Exports"]
    end
```

## 5. Core Business Flows
<!-- agb:section flows -->

**Figure 5-1 Enrollment cycle overview**

```mermaid
sequenceDiagram
    actor Secretary
    actor Student
    participant System
    Secretary->>System: Register disciplines, offerings, academic data
    Secretary->>System: Create cycle and open applications
    Student->>System: Browse offerings and apply
    opt Change of mind while open
        Student->>System: Cancel and reapply (new timestamp)
    end
    Secretary->>System: Close applications
    Secretary->>System: Run decision
    alt An applicant has incomplete academic data
        System-->>Secretary: "Resolve all student academic data before running the decision."
    else All applicant data complete
        System-->>Secretary: Results ready to publish
        opt Mistake found before publishing
            Secretary->>System: Correct data and rerun
        end
        Secretary->>System: Publish results (confirmation)
        System-->>Student: Enrolled or rejected, with reason
    end
```

A period has at most three cycles, run one after another; cycle 2 can open only after cycle 1 has published results, and it allocates only the seats left after earlier cycles. Rejected students are not carried over; they may apply again in the next cycle.

**Figure 5-2 Applying to an offering**

```mermaid
flowchart TD
    S["Student opens an offering"] --> Q1{"Is the cycle Open for Applications?"}
    Q1 -->|No| E1["Show: Applications are not open for this cycle."]
    Q1 -->|Yes| Q2{"Already enrolled in this offering by an earlier cycle?"}
    Q2 -->|Yes| E2["Show: You are already enrolled in this offering."]
    Q2 -->|No| Q3{"Active application for this offering?"}
    Q3 -->|Yes| E3["Show: You already have an active application for this offering."]
    Q3 -->|No| OK["Application submitted with server timestamp"]
```

Opening and closing a cycle is a manual Secretary action; the application dates are shown for information only, so an Open cycle keeps accepting applications until the Secretary closes it.

**Figure 5-3 Enrollment cycle states**

```mermaid
stateDiagram-v2
    [*] --> DraftSetup
    DraftSetup --> OpenForApplications: Secretary opens (at least one offering, previous cycle published)
    OpenForApplications --> Closed: Secretary closes
    Closed --> DecisionProcessing: Secretary runs or reruns the decision
    DecisionProcessing --> Closed: Run completes or fails
    Closed --> ResultsPublished: Secretary publishes
    ResultsPublished --> [*]
```

**Figure 5-4 Application states**

```mermaid
stateDiagram-v2
    [*] --> Submitted: Student applies
    Submitted --> Canceled: Student cancels while open
    Submitted --> PendingDecision: Cycle closes
    PendingDecision --> Enrolled: Results published, seat allocated
    PendingDecision --> Rejected: Results published, no seat or prerequisite missing
    Canceled --> [*]
    Enrolled --> [*]
    Rejected --> [*]
```

A canceled application stays visible as Canceled; reapplying creates a new application with a new timestamp.

**Figure 5-5 Decision run states**

```mermaid
stateDiagram-v2
    [*] --> Processing: Run Decision
    Processing --> ReadyToPublish: Ranking completes
    Processing --> Failed: Error, or not finished within 10 minutes
    ReadyToPublish --> Overwritten: A later rerun completes
    ReadyToPublish --> Published: Secretary publishes
    Failed --> [*]
    Overwritten --> [*]
    Published --> [*]
```

While a run is processing, all setup and academic-data editing is locked. A failed run changes no results; earlier unpublished results remain and the Secretary can run again.

## 6. Functional Description
<!-- agb:section features -->

### 6.1 Sign-in and access (F001)

**Purpose.** Keep student data private and give the Secretary operational control.

**Main capabilities**
- Email and password sign-in for seeded accounts; a Student lands on Available Offerings, the Secretary on the Cycle Management Dashboard (AC-036).
- Role navigation: Students see three menu items, the Secretary six; signing out ends the session (AC-079, AC-080).
- Pages outside a user's role show a no-permission page; signed-out users are sent to Sign In (AC-038, AC-039).
- A connection problem shows a banner with Retry, keeping what the user typed (AC-070).

**Business rules**
- Wrong password and inactive account both show "Email or password is incorrect." (AC-037).
- Sign-in attempts are rate-limited per account and per network address.
- Accounts are created only from IT's seed file; there is no registration or password reset.

### 6.2 Disciplines and prerequisites (F002)

**Purpose.** Define the courses and their prerequisites, which drive eligibility.

**Main capabilities**
- Create and edit a discipline: code, name, credit value, prerequisite list (AC-001, AC-002).
- Discipline list with prerequisite counts and an empty state (AC-004).

**Business rules**
- Code, name and credit value are required; credit value is a whole number of 1 or more (AC-043).
- Codes are unique regardless of letter case (AC-044); a discipline cannot be its own prerequisite (AC-045).
- Eligibility checks only a discipline's direct prerequisites.
- Leaving an edit form with unsaved changes asks "Discard unsaved changes?" (AC-068).
- Changing prerequisites is recorded in the audit log.

### 6.3 Offerings and enrollment cycles (F003)

**Purpose.** Provide the sections students apply to and the controlled windows in which they apply.

**Main capabilities**
- Create and edit offerings: discipline, academic period, section code, seat capacity (AC-005).
- Create and edit cycles (number 1–3, period, application window, optional planned decision date) (AC-006, AC-007).
- Open and close cycles manually; dashboard of all cycles with status (AC-047, AC-050, AC-076).
- Cycle Detail lists the period's offerings and the cycle's applications, so the Secretary sees who applied before running the decision.

**Business rules**
- Seat capacity is a whole number of 1 or more; zero is not allowed (AC-040).
- An offering is unique by discipline, period and section (AC-046); a cycle number is unique within its period (AC-052).
- A cycle can open only if its period has at least one offering and, for cycles 2–3, the previous cycle has published results (AC-048, AC-049).
- Cycle fields can be edited only while the cycle is in Draft/Setup (AC-069).
- Seats available in a cycle = seat capacity minus seats enrolled by earlier published cycles of the same period, never below zero (AC-073).
- There are no delete actions (AC-067). Seat capacity changes are audited.

**Figure 6-1 Opening a cycle**

```mermaid
flowchart TD
    A["Secretary clicks Open applications"] --> B{"Cycle in Draft/Setup?"}
    B -->|No| X["Action not available"]
    B -->|Yes| C{"Period has an offering?"}
    C -->|No| E1["Add at least one offering for this period before opening the cycle."]
    C -->|Yes| D{"Cycle 2 or 3?"}
    D -->|No| OK["Cycle is Open for Applications"]
    D -->|Yes| F{"Previous cycle published?"}
    F -->|No| E2["The previous cycle must publish results before this cycle can open."]
    F -->|Yes| OK
```

### 6.4 Student academic data (F004)

**Purpose.** Hold the data the ranking uses, entered manually by the Secretary.

**Main capabilities**
- Secretary edits a student's completed credits, grade average and completed disciplines (AC-008).
- Student list with review status, 50 rows per page (AC-074).
- Students view their own data read-only (AC-010, AC-066).

**Business rules**
- A profile is Complete only when credits, grade average and completed disciplines are all given; otherwise it is marked "Needs Secretary review" (AC-009).
- Completed credits: whole number of 0 or more; grade average: 0 to 10, up to two decimals (AC-041, AC-042).
- Only the Secretary can edit academic data (AC-011). Changes to credits and grade average are audited.

### 6.5 Applying to offerings (F005)

**Purpose.** Let students request seats quickly during an open cycle.

**Main capabilities**
- Available Offerings lists the open cycle's offerings that still have seats, with prerequisites and the student's application status (AC-015, AC-054).
- Offering Detail shows the cycle status and window and an Apply action (AC-012).

**Business rules**
- Applications are accepted only while the cycle is Open for Applications (AC-014, AC-051).
- One active application per offering (AC-013); a student already enrolled in an offering cannot apply to it again in a later cycle (AC-055).
- A student may apply to several offerings in the same cycle. Students never see remaining seats or rank positions (AC-064).

### 6.6 Cancel and reapply (F006)

**Main capabilities**
- Cancel a submitted application while the cycle is open; the status becomes Canceled and "Application canceled." is shown (AC-016, AC-072).
- Reapply to the same offering; the new application gets a new timestamp (AC-017).
- My Applications & Results lists all applications from all cycles, newest first, including canceled ones (AC-065).

**Business rules**
- Canceling after the cycle closes is refused with "Applications are not open for this cycle." (AC-018); canceling twice changes nothing (AC-019).

### 6.7 Automated decision (F007)

**Purpose.** Allocate seats deterministically, without manual ranking.

**Main capabilities**
- The Secretary runs the decision for a Closed cycle; processing is shown and editing is locked until it finishes (AC-020, AC-059).
- A dashboard indicator flags closed cycles whose applicants still have incomplete data (AC-056).

**Business rules**
- The run is refused while any applicant in the cycle has incomplete academic data, including an applicant with no profile; students without an application in the cycle do not block it (AC-021, AC-056).
- Each offering is allocated independently. An applicant missing a direct prerequisite is rejected for "prerequisite not completed" (AC-061).
- Eligible applicants are ranked by completed credits (highest first), then grade average (highest first), then submission time (earliest first), then student ID (AC-022, AC-023). The top applicants up to the available seats are enrolled; the rest are rejected for "no seats / rank too low".
- Only one run can be processing at a time (AC-024). A run that errors or does not finish within 10 minutes is marked failed, the cycle returns to Closed and earlier unpublished results remain (AC-058).

**Figure 6-2 Allocation of one offering**

```mermaid
flowchart TD
    A["Applicants with a submitted application"] --> B{"All direct prerequisites completed?"}
    B -->|No| R1["Rejected: prerequisite not completed"]
    B -->|Yes| C["Rank: credits, grade average, timestamp, student ID"]
    C --> D{"Rank within available seats?"}
    D -->|Yes| E["Enrolled"]
    D -->|No| R2["Rejected: no seats / rank too low"]
```

### 6.8 Rerun and publication (F008)

**Main capabilities**
- Results page shows, per offering, enrolled applicants with rank, rejected applicants with reason, and remaining seats (AC-057).
- Before publishing, the Secretary may correct data and rerun; a completed rerun replaces the previous unpublished result (AC-027).
- Publishing asks for confirmation and then locks the results (AC-025, AC-060).

**Business rules**
- After publication, publishing or rerunning again shows "Results are already published and locked." (AC-026).
- In later cycles only the remaining seats are allocated (AC-053).

### 6.9 Results (F009)

**Main capabilities**
- Students see Enrolled or Rejected with the reason once results are published; until then they see "Pending decision" (AC-029–AC-031, AC-050).
- Students cannot open other students' applications (AC-028); rejected students may apply again in the next cycle (AC-032).

**Business rules**
- The Secretary views results but cannot cancel students' applications (AC-071).
- A student with no applications sees "You have not applied to any offerings yet." with a link to Available Offerings (AC-075).

### 6.10 Audit log (F010)

**Main capabilities**
- The Secretary reads all result-affecting changes, newest first, with timestamp, actor, action, object and a before → after summary (AC-033, AC-063).
- Empty state "No changes recorded." (AC-077); no export (AC-062).

**Business rules**
- Recorded changes: seat capacity, prerequisites, completed credits, grade average, application submit and cancel, decision run and rerun, publication. Each entry is written in the same step as the change it records.
- Students cannot open the audit log (AC-034).

## 7. Pages and Information Architecture
<!-- agb:section pages -->

**Figure 7-1 Navigation**

```mermaid
flowchart TD
    SignIn["Sign In"] -->|Student| AO["Available Offerings"]
    SignIn -->|Secretary| Dash["Cycle Management Dashboard"]
    subgraph StudentPages["Student"]
        AO --> OD["Offering Detail"]
        OD --> AS["Application Status"]
        MA["My Applications & Results"] --> AS
        MD["My Academic Data"]
    end
    subgraph SecretaryPages["Secretary"]
        Dash --> CD["Cycle Detail"]
        CD --> Res["Results"]
        Disc["Disciplines"] --> DE["Discipline Detail/Edit"]
        Off["Offerings"] --> OE["Offering Detail/Edit"]
        Stu["Student Academic Data"] --> SE["Student Academic Detail/Edit"]
        Aud["Audit Log"]
    end
    NP["No Permission"]
```

The top navigation (collapsed into a menu on narrow screens) links the role's top-level pages. The No Permission page appears when a page outside the user's role is opened directly.

| Page | Route | Purpose | Role |
|---|---|---|---|
| Sign In | `/sign-in` | Sign in with email and password | All |
| Available Offerings | `/student/offerings` | Offerings of the open cycle with seats | Student |
| Offering Detail | `/student/offerings/:offeringId` | Details and Apply | Student |
| Application Status | `/student/applications/:applicationId` | One application: timestamp, status, reason, Cancel | Student |
| My Applications & Results | `/student/applications` | All own applications and outcomes | Student |
| My Academic Data | `/student/academic-data` | Own academic data, read-only | Student |
| Cycle Management Dashboard | `/secretary/cycles` | All cycles and their status | Secretary |
| Cycle Detail | `/secretary/cycles/:cycleId` | Edit, open/close, run decision, offerings and applications | Secretary |
| Disciplines | `/secretary/disciplines` | Discipline list | Secretary |
| Discipline Detail/Edit | `/secretary/disciplines/:disciplineId` | Create or edit a discipline | Secretary |
| Offerings | `/secretary/offerings` | Offering list | Secretary |
| Offering Detail/Edit | `/secretary/offerings/:offeringId` | Create or edit an offering | Secretary |
| Student Academic Data | `/secretary/students` | Student list with review status | Secretary |
| Student Academic Detail/Edit | `/secretary/students/:studentId` | Edit one student's data | Secretary |
| Results | `/secretary/results` | Results per cycle, rerun, publish | Secretary |
| Audit Log | `/secretary/audit-log` | Result-affecting changes | Secretary |
| No Permission | `/no-permission` | Shown for pages outside the user's role | All |

## 8. Non-functional Requirements
<!-- agb:section nfr -->

| Area | Requirement |
|---|---|
| Performance | A decision run completes in under 5 minutes for the pilot data set, sized provisionally at about 1,000 students, 100 offerings and 5,000 applications per cycle (to be confirmed by the client, see section 9). |
| Privacy and security | Students see only their own data, applications and results; the Secretary sees all. Passwords are stored as one-way hashes; sessions use secure, HTTP-only cookies. University SSO is out of scope. |
| Reliability | Published results are final; editing is locked while a decision runs; every result-affecting change is audited. A stuck decision run is marked failed after 10 minutes. |
| Compatibility | One responsive web app: latest two versions of Chrome, Edge, Firefox and Safari on desktop; iOS Safari 16+ and current Chrome on Android; screen widths 360–1920 px. |
| Accessibility | Labelled form fields, keyboard operation, visible focus and adequate contrast. No formal accessibility audit was agreed. |
| Internationalization | Not agreed; the interface is in English. |
| Data retention | Not agreed. |

## 9. Assumptions, Constraints and Open Items
<!-- agb:section assumptions -->

**Assumptions confirmed with the client**
- Accounts are seeded by IT; sign-in is email and password (no registration, no reset).
- Cycles are opened and closed manually by the Secretary; dates are informational.
- A cycle covers all offerings of its academic period; cycles 1–3 run in sequence and later cycles get only remaining seats.
- Incomplete academic data of any applicant blocks the decision run (the original document also mentioned excluding such applicants; blocking was confirmed).
- Seat capacity of at least 1; completed credits ≥ 0; grade average 0–10 with up to two decimals.
- No delete actions, no exports, no remaining seats or rank shown to students.
- Failed or timed-out decision runs (10 minutes) change no results and can be run again.
- There is no design source; layout and visuals were decided by the implementer.

**Constraints**
- No integration with external university systems; academic data is entered manually.
- The application runs as a single API instance with one database (decision runs execute inside the API process).

**Open items**

| Item | Needed from | Impact if not decided |
|---|---|---|
| Real pilot scale (students, offerings, applications per cycle) | Client product owner, before go-live | The 5-minute decision-run target is validated only against the provisional estimate |
| Client name for document covers | Client | Documents show "University (to be confirmed)" |
| Support and escalation contacts and the support period after delivery | Client and 57Blocks | The Operations Manual cannot name who to contact when something fails |

## 10. Glossary
<!-- agb:section glossary -->

| Term | Meaning |
|---|---|
| Discipline | A course, identified by a code, with a credit value and a list of prerequisite disciplines |
| Offering | A specific section of a discipline in an academic period, with a seat capacity |
| Academic period | The term an offering and a cycle belong to, e.g. "2026 Spring" |
| Enrollment cycle | An application window plus decision phase for one academic period; at most three per period |
| Application | A student's request for a seat in one offering in one cycle |
| Academic profile | A student's completed credits, grade average and completed disciplines, entered by the Secretary |
| Needs Secretary review | Status of an academic profile with missing data; it blocks decision runs for cycles the student applied to |
| Decision run | The automated eligibility check, ranking and allocation for one cycle |
| Available seats | Seat capacity minus seats enrolled by earlier published cycles of the same period |
| Publication | The Secretary's action that makes results visible to students and locks them |
| Audit log | The record of all result-affecting changes, visible to the Secretary |

## Approval
<!-- agb:section approval -->
| Role | Name | Signature | Date |
|---|---|---|---|
| Client representative |  |  |  |
| Project lead |  |  |  |

<!-- agb:appendix -->

## Appendix A. Requirements Traceability
<!-- agb:section traceability -->

All features are priority P0 in the client's document.

| ID | Module | Requirement | Priority | Acceptance criteria |
|---|---|---|---|---|
| F001 | Sign-in and access | Role-based access for Student and Secretary | P0 | AC-036, AC-037, AC-038, AC-039, AC-070, AC-079, AC-080 |
| F002 | Disciplines | Register disciplines with prerequisites | P0 | AC-001, AC-002, AC-003, AC-004, AC-043, AC-044, AC-045, AC-068 |
| F003 | Offerings and cycles | Offerings with seat capacity; up to three cycles per period | P0 | AC-005, AC-006, AC-007, AC-040, AC-046, AC-047, AC-048, AC-049, AC-052, AC-067, AC-069, AC-073, AC-076, AC-078 |
| F004 | Academic data | Manual preload; incomplete data flagged for review | P0 | AC-008, AC-009, AC-010, AC-011, AC-041, AC-042, AC-066, AC-074 |
| F005 | Applications | Browse open offerings and apply | P0 | AC-012, AC-013, AC-014, AC-015, AC-051, AC-054, AC-055, AC-064 |
| F006 | Applications | Cancel and reapply while the cycle is open | P0 | AC-016, AC-017, AC-018, AC-019, AC-065, AC-072 |
| F007 | Decision | Automated eligibility check and ranking | P0 | AC-020, AC-021, AC-022, AC-023, AC-024, AC-056, AC-058, AC-059, AC-061 |
| F008 | Decision | Rerun before publication; locked publication | P0 | AC-025, AC-026, AC-027, AC-053, AC-057, AC-060 |
| F009 | Results | Results visible to students and Secretary | P0 | AC-028, AC-029, AC-030, AC-031, AC-032, AC-050, AC-071, AC-075 |
| F010 | Audit log | Secretary-visible audit of result-affecting changes | P0 | AC-033, AC-034, AC-035, AC-062, AC-063, AC-077 |
