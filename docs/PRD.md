# PRD: University Course Enrollment Cycle
## Overview
**Version**: 1.0  
**Created Date**: 2026-08-20
**Owner**: To be confirmed  

### One-sentence Product Description
A responsive web application that lets university Secretaries configure disciplines, course offerings, enrollment cycles, and student academic data, while students browse available offerings, apply during open cycles, and receive deterministic enrollment results after a Secretary-run decision phase.

### Background and Core Problem
Universities need a clear, easy enrollment process where students apply to available course offerings and seats are allocated fairly. The MVP focuses on a complete happy-path enrollment cycle: Secretary setup, student applications, automated ranking by completed credits and grade average, final results, and result visibility for both students and Secretary.

## Goals and Success Metrics

### Product Goal
Enable students to enroll in specific university course offerings through a structured application-cycle process where:
- Secretaries register disciplines, prerequisites, offerings, cycles, and preloaded student academic data.
- Students apply to available offerings during application periods.
- The system checks prerequisites and ranks eligible applicants.
- The Secretary manually runs the decision after applications close.
- Students and Secretary can view final enrolled/rejected results.

### Target Users
- **Student**: Browses available course offerings, applies during open cycles, cancels/reapplies when needed, and views final results.
- **Secretary**: Registers and manages disciplines, prerequisites, offerings, cycles, student academic preload data, decision runs, results, and audit log.

No separate Admin role is required for MVP. The Secretary role includes all setup and preload permissions.

### User Pain
The primary pain to solve is making the enrollment process easy for both students and Secretary:
- Students should be able to apply quickly and understand why they were enrolled or rejected.
- Secretaries should not need to manually rank students.
- The process should be controlled, clear, and deterministic.
- Academic data issues should be resolved before results are published to avoid unfair decisions.

### Metrics
Internal MVP success metrics:
- Students can complete an application in under 2 minutes.
- 0 published results with unresolved academic data.
- No manual ranking is needed.
- Secretary can publish results within the same working day after applications close.
- Decision run completes in under 5 minutes for the pilot dataset.

Pilot dataset scale: To be confirmed.

### Metrics and Demo Boundaries

You must distinguish these three categories:

#### Internal Success Metrics
Used for product evaluation; not shown in the user interface by default.

| Metric | Definition | Target | User-visible? | Notes |
|---|---|---:|---|---|
| Student application completion time | Time from opening an offering to successful application submission | Under 2 minutes | No | Internal evaluation only |
| Published results with unresolved academic data | Count of published results where required academic data was unresolved | 0 | No | Decision run should be blocked if unresolved academic data exists |
| Manual ranking required | Whether Secretary manually ranks students | 0 manual ranking steps | No | Ranking is automated |
| Time to publish after close | Time from application close to Secretary publishing results | Same working day | No | Internal operational metric |
| Decision run duration | Time from clicking Run Decision to completion | Under 5 minutes for pilot dataset | No | Pilot scale to be confirmed |

#### User-visible Metrics
No success metrics are confirmed as user-visible for MVP.

Confirmed user-visible statuses:
- Cycle status: Draft/Setup, Open for Applications, Closed, Decision Processing, Results Published.
- Application status and final decision status.
- Result reasons such as enrolled, rejected because prerequisite not completed, or rejected because no seats/rank too low.

| Metric / Status | Page | Definition / Formula | Time Range | Drill-down | Roles |
|---|---|---|---|---|---|
| Cycle status | Student offering list; Secretary cycle/results pages | Current lifecycle state of an enrollment cycle | Current cycle | Secretary can open cycle/result detail; student sees relevant status only | Student, Secretary |
| Remaining seats | Secretary results page | Seat capacity minus enrolled students for the offering/cycle | Current cycle | To be confirmed | Secretary |
| Application status | Student applications/results page | Current state of the student's application | Current and historical cycles to be confirmed | Student can open application detail: To be confirmed | Student |
| Result reason | Student result page; Secretary results page | System-generated reason for enrolled/rejected result | Current and historical cycles to be confirmed | To be confirmed | Student sees own; Secretary sees all |

#### Prototype/Demo Helper Capabilities
Any prototype shortcuts must be labeled as demo helper only and must not enter the formal product feature list.

| Demo Helper | Purpose | Enters Formal Feature List? | Notes |
|---|---|---|---|
| Role switcher | Let prototype viewers switch between Student and Secretary without real authentication | No | Assumption / to be confirmed |
| Mock/static student academic data | Validate flows without integration | No | Prototype validation only; intended MVP behavior is manually preloaded academic data |
| Simulate decision completion | Let prototype demonstrate result states without real processing delay | No | Demo helper only |
| Sample seeded accounts | Let viewers access role-specific pages | No | Authentication approach for MVP remains To be confirmed between seeded accounts and email/password |

#### Multi-role Demo Mechanism

| Item | Prototype Default |
|---|---|
| Simulate real login? | No; use demo role switcher. Assumption / to be confirmed |
| Role-switch mechanism (e.g. a switcher control, preset demo accounts) | Header role-switcher control. Assumption / to be confirmed |
| Switchable roles | Student, Secretary |
| Enters the formal feature list? | No |
| Default landing page after switching role | Student: Available Offerings; Secretary: Cycle Management Dashboard. Assumption / to be confirmed |
| Does data state persist across switches? | Yes, within prototype session. Assumption / to be confirmed |
| How no-permission pages/states are demoed | Direct URL access shows a no-permission page with return CTA. Assumption / to be confirmed |

## Feature List

### P0
| Feature ID | Feature Name | Description | User Value | Notes |
|---|---|---|---|---|
| F001 | Role-based access for Student and Secretary | Provide Student and Secretary access boundaries. Students see only their own data, applications, statuses, and results. Secretary manages all setup, preload data, decision runs, results, and audit log. | Keeps student data private and gives Secretary operational control. | Login method is To be confirmed between seeded accounts and email/password. |
| F002 | Discipline and prerequisite registration | Secretary registers disciplines/courses with code, name, credit value, and prerequisite discipline list. | Enables prerequisite validation during enrollment decisions. | Instructor and schedule excluded from MVP. |
| F003 | Specific offering and enrollment cycle setup | Secretary creates specific offerings/sections for an academic period with seat capacity, then configures up to 3 application/decision cycles. | Provides the structured enrollment window students apply into. | Cycle model: each cycle has its own application window and decision phase; after cycle 1, only remaining seats go to cycle 2. |
| F004 | Student academic data preload and review | Secretary manually preloads completed credits, completed prerequisites, and grade average. Missing/incomplete data is marked as needing Secretary review. | Avoids integration dependency and prevents unfair default-zero decisions. | Decision run is blocked if unresolved academic data remains. |
| F005 | Student offering browsing and application | Student browses available specific offerings, applies to multiple offerings in the same cycle, and can have only one active application per specific offering. | Allows students to submit enrollment requests quickly. | Target: application completion under 2 minutes. |
| F006 | Student cancel and reapply while cycle is open | Student may cancel an application and submit again while the cycle is Open for Applications. New application receives a new timestamp; canceled application remains canceled. | Lets students correct choices without complex editing. | Student does not keep the earlier timestamp after reapplying. |
| F007 | Automated eligibility and ranking decision run | After the application window closes, Secretary manually clicks Run Decision. System checks prerequisites, excludes unresolved data, ranks eligible students by completed credits desc, grade average desc, submission timestamp asc, then student ID asc. | Removes manual ranking and makes allocation deterministic. | Allocation is independent per offering; students may be enrolled in multiple offerings in the same cycle. |
| F008 | Rerun before publication and publish locked results | Secretary may correct setup/preload data and rerun only before results are published. Latest unpublished run overwrites previous unpublished result. Once published, results are locked for MVP. | Provides controlled correction before publication while preserving finality after publication. | Edits are locked during Decision Processing. No post-publication rerun/versioning in MVP. |
| F009 | Final results visibility for students and Secretary | Students see their own enrolled/rejected final results and reasons. Secretary sees enrolled list, rejected list, remaining seats, and cycle results. | Makes outcomes transparent for both sides. | Rejected students are not carried over and may reapply in the next cycle. |
| F010 | Secretary-visible audit log | Records changes that affect results: seat capacity, prerequisites, completed credits, grade average, cancel/reapply, decision run/rerun, and publication. Secretary can view it in-product for troubleshooting. | Helps operational integrity and troubleshooting. | Export is not confirmed; likely out of scope unless confirmed later. |

> Normalization note (Q-001): F007's “excludes unresolved data” is superseded. Run Decision is blocked while any applicant in the cycle has unresolved academic data (F004, US006, EH001); the `academic_data_unresolved` eligibility value is therefore never produced by a completed run.

### P1
To be confirmed.

Potential P1/P2 items explicitly excluded from MVP unless later reprioritized:
- Manual Secretary override.
- Waitlist.
- Email/SMS notifications.
- Student confirmation/decline.
- Automatic carry-over.
- Professor approval.
- Schedule conflict detection.
- University SSO.
- Audit log export.

### P2
To be confirmed.

## Page Map and Information Architecture (Required)

### Navigation Skeleton and Default Landing Page

| Role | Top-level Navigation Items (in order) | Default Landing Page | Rationale |
|---|---|---|---|
| Student | Available Offerings; My Applications & Results; My Academic Data | Available Offerings. Assumption / to be confirmed | Student's primary task is to find an available offering and apply. |
| Secretary | Cycle Management Dashboard; Disciplines; Offerings; Student Academic Data; Results; Audit Log | Cycle Management Dashboard. Assumption / to be confirmed | Secretary's primary task is operating the enrollment cycle from setup through publication. |

Navigation mode: responsive web navigation is confirmed as the platform, but exact navigation UI is To be confirmed. Prototype default is top navigation on desktop and collapsed menu on mobile. Assumption / to be confirmed.

### Student Page Map

| Page Name | Platform | Roles | Page Level | Parent Page | Entry Method | Page Goal | Main Modules | Main Actions | Reachable Pages | Empty/Default State |
|---|---|---|---|---|---|---|---|---|---|---|
| Available Offerings | Responsive Web | Student | Top-level | None | Default landing after student login/entry | Browse offerings available for the current open cycle | Offering list, cycle status, eligibility/application status summary | View offering, apply if open and eligible data available | Offering Detail; My Applications & Results | If no open offerings: show guidance that no offerings are currently open |
| Offering Detail | Responsive Web | Student | Second-level | Available Offerings | Click offering row/card | Understand offering and apply | Discipline code/name, period, section, seats/status, prerequisites, cycle window | Apply; back to list | Application Confirmation/Status; Available Offerings | If offering unavailable: show status and no apply CTA |
| Application Confirmation/Status | Responsive Web | Student | Second-level | Offering Detail or My Applications & Results | After apply or click application | Confirm submission/status | Offering summary, timestamp, application status, result reason when published | Cancel while open; back | Available Offerings; My Applications & Results | If no application exists: prompt to browse offerings |
| My Applications & Results | Responsive Web | Student | Top-level | None | Top navigation | Track own applications and final results | Application list, statuses, final decisions, rejection reasons | View application; cancel if open | Application Confirmation/Status; Offering Detail | If no applications: prompt to browse offerings |
| My Academic Data | Responsive Web | Student | Top-level | None | Top navigation | View own preloaded academic data | Completed credits, grade average, completed prerequisites summary | To be confirmed; likely read-only | To be confirmed | If data incomplete: show needs Secretary review status |

Top-level rationale:
- **Available Offerings** is top-level because it starts the student enrollment task.
- **My Applications & Results** is top-level because students need to track outcomes after applying.
- **My Academic Data** is top-level because students are allowed to see their own academic data and unresolved data affects eligibility.

### Secretary Page Map

| Page Name | Platform | Roles | Page Level | Parent Page | Entry Method | Page Goal | Main Modules | Main Actions | Reachable Pages | Empty/Default State |
|---|---|---|---|---|---|---|---|---|---|---|
| Cycle Management Dashboard | Responsive Web | Secretary | Top-level | None | Default landing after Secretary login/entry | Operate enrollment cycles from setup through publication | Cycle list/statuses, action prompts, unresolved data indicator | Create cycle; open/close cycle; run decision; publish results | Cycle Detail; Results | If no cycles: prompt to create first cycle |
| Cycle Detail | Responsive Web | Secretary | Second-level | Cycle Management Dashboard | Click cycle | Review and manage one cycle | Cycle fields, status, application window, decision state, linked offerings | Edit while allowed; run decision when closed; publish when ready | Results; Student Academic Data; Audit Log | If no applications: show empty applications state |
| Disciplines | Responsive Web | Secretary | Top-level | None | Top navigation | Manage disciplines and prerequisite lists | Discipline list, prerequisite summary | Create/edit discipline | Discipline Detail/Edit | If no disciplines: prompt to create discipline |
| Discipline Detail/Edit | Responsive Web | Secretary | Second-level | Disciplines | Create/edit/click discipline | Configure one discipline | Code, name, credits, prerequisites | Save; cancel; delete if allowed | Disciplines | To be confirmed |
| Offerings | Responsive Web | Secretary | Top-level | None | Top navigation | Manage specific offerings/sections | Offering list by period/section/capacity | Create/edit offering | Offering Detail/Edit | If no offerings: prompt to create offering |
| Offering Detail/Edit | Responsive Web | Secretary | Second-level | Offerings | Create/edit/click offering | Configure one specific offering | Discipline, period, section, seat capacity | Save; cancel; delete if allowed | Offerings; Results | To be confirmed |
| Student Academic Data | Responsive Web | Secretary | Top-level | None | Top navigation | Manage manually preloaded student academic data | Student list, completed credits, grade average, completed prerequisites, review status | Create/edit academic profile; resolve review item | Student Academic Detail/Edit | If no students: prompt to add/preload student data |
| Student Academic Detail/Edit | Responsive Web | Secretary | Second-level | Student Academic Data | Click student row | Maintain one student's decision-relevant academic data | Completed credits, grade average, completed prerequisite disciplines, status | Save; cancel | Student Academic Data | If incomplete: show required fields |
| Results | Responsive Web | Secretary | Top-level | None | Top navigation or Cycle Detail | View decision outputs and remaining seats | Enrolled list, rejected list, reasons, remaining seats, run status | Publish if unpublished; view details | Cycle Detail; Audit Log | If no run yet: prompt to run decision after cycle closes |
| Audit Log | Responsive Web | Secretary | Top-level | None | Top navigation | Troubleshoot result-affecting changes | Audit entries list | Filter/search: To be confirmed; export: To be confirmed | Related object detail: To be confirmed | If no audit entries: show no changes recorded |

Top-level rationale:
- **Cycle Management Dashboard** is top-level because Secretary controls the enrollment lifecycle.
- **Disciplines** is top-level because prerequisites depend on discipline setup.
- **Offerings** is top-level because students apply to specific offerings.
- **Student Academic Data** is top-level because decision runs depend on completed credits, prerequisites, and grade average.
- **Results** is top-level because Secretary must inspect enrolled/rejected lists and remaining seats.
- **Audit Log** is top-level because it is Secretary-visible for troubleshooting result-affecting changes.

## Route Inventory (Normalized)

Every page in the Student and Secretary page maps, plus the Sign In page (Q-002) and the no-permission page described in the Exceptions table. Routes are normalization anchors for downstream stages.

| Page ID | Route | Page | Roles | Source |
|---|---|---|---|---|
| PAGE-001 | `/sign-in` | Sign In | Student, Secretary | Q-002 (seeded accounts + email/password) |
| PAGE-002 | `/student/offerings` | Available Offerings | Student | Student Page Map |
| PAGE-003 | `/student/offerings/:offeringId` | Offering Detail | Student | Student Page Map |
| PAGE-004 | `/student/applications/:applicationId` | Application Confirmation/Status | Student | Student Page Map |
| PAGE-005 | `/student/applications` | My Applications & Results | Student | Student Page Map |
| PAGE-006 | `/student/academic-data` | My Academic Data | Student | Student Page Map |
| PAGE-007 | `/secretary/cycles` | Cycle Management Dashboard | Secretary | Secretary Page Map |
| PAGE-008 | `/secretary/cycles/:cycleId` | Cycle Detail | Secretary | Secretary Page Map |
| PAGE-009 | `/secretary/disciplines` | Disciplines | Secretary | Secretary Page Map |
| PAGE-010 | `/secretary/disciplines/:disciplineId` | Discipline Detail/Edit | Secretary | Secretary Page Map |
| PAGE-011 | `/secretary/offerings` | Offerings | Secretary | Secretary Page Map |
| PAGE-012 | `/secretary/offerings/:offeringId` | Offering Detail/Edit | Secretary | Secretary Page Map |
| PAGE-013 | `/secretary/students` | Student Academic Data | Secretary | Secretary Page Map |
| PAGE-014 | `/secretary/students/:studentId` | Student Academic Detail/Edit | Secretary | Secretary Page Map |
| PAGE-015 | `/secretary/results` | Results | Secretary | Secretary Page Map |
| PAGE-016 | `/secretary/audit-log` | Audit Log | Secretary | Secretary Page Map |
| PAGE-017 | `/no-permission` | No Permission | Student, Secretary | Exceptions table "No permission" row |

Create forms reuse the detail/edit routes with `new` as the id (for example `/secretary/disciplines/new`).
Layout and visuals are derived from the page specs in this PRD; there is no design source (Q-006).

## Page Responsibilities and Module Boundaries (Required)

| Page | Core User Task | Must Show | Optional to Show | Must Not Show | Key CTA | Page Completion Criteria |
|---|---|---|---|---|---|---|
| Available Offerings | Find an offering to apply to | Open cycle offerings, section, period, prerequisites summary, application status | Seat availability summary: To be confirmed | Secretary setup forms, audit log | View Offering / Apply | Student identifies and opens an offering |
| Offering Detail | Apply to one offering | Offering details, prerequisites, cycle status, apply eligibility/status | Remaining seats: To be confirmed for student visibility | Ranking formula internals beyond understandable reason copy | Apply | Application is submitted or student returns |
| Application Confirmation/Status | Review one application state | Offering, timestamp, status, result/reason when published | Historical canceled application: To be confirmed | Edit form; Secretary controls | Cancel Application while open | Application state is clear |
| My Applications & Results | Track own applications/results | Application list, status, decision, reason | Filters by cycle/period: To be confirmed | Other students' data | View Application | Student understands current/final status |
| My Academic Data | View own academic data | Completed credits, grade average, completed prerequisites, review status | Secretary contact/help copy: To be confirmed | Editable academic data unless confirmed later | To be confirmed | Student understands whether data is complete |
| Cycle Management Dashboard | Manage cycle progress | Cycles, statuses, unresolved data indicator, available next actions | Summary counts | Student-only application UI | Create Cycle / Run Decision / Publish | Secretary advances cycle to next allowed state |
| Cycle Detail | Manage one cycle | Cycle fields, status, application window, decision state, linked results | Application count | Discipline edit forms except links | Run Decision / Publish | Cycle action completed or blocked with reason |
| Disciplines | Manage discipline list | Code, name, credits, prerequisite summary | Search/filter | Student application actions | Create Discipline | Discipline list is available for offering setup |
| Discipline Detail/Edit | Configure one discipline | Code, name, credits, prerequisites | History link: To be confirmed | Decision run logs | Save | Discipline saved with valid fields |
| Offerings | Manage offering list | Discipline, period, section, seat capacity | Remaining seats after results | Student application action | Create Offering | Offering exists for cycle setup/application |
| Offering Detail/Edit | Configure one offering | Discipline, period, section, seat capacity | Linked cycle/result summary | Audit log details | Save | Offering saved with valid capacity |
| Student Academic Data | Resolve preload data | Student, completed credits, grade average, completed prerequisites, review status | Bulk actions/import: To be confirmed | Decision result editing | Edit Student Data | All required data can be resolved |
| Student Academic Detail/Edit | Maintain one academic profile | Student identifier, completed credits, grade average, completed prerequisites, status | Audit trail snippet: To be confirmed | Other students' private details beyond selected record | Save | Profile becomes complete or remains flagged |
| Results | Review and publish outcomes | Enrolled list, rejected list, rejection reasons, remaining seats, run status | Filters by offering/cycle | Setup editing forms | Publish Results | Results are published or Secretary understands blocker |
| Audit Log | Troubleshoot changes | Timestamp, actor, action, object, before/after summary | Export: To be confirmed | Configuration forms | To be confirmed | Secretary can inspect relevant change history |

## Basic Manageable-Object Page Rules (Required when applicable)

The MVP includes manageable objects: disciplines, offerings, cycles, student academic profiles, applications, decision runs/results, and audit entries.

### List Page
- **Displayed fields**
  - Discipline: code, name, credit value, prerequisite count.
  - Offering: discipline, academic period/term, section code/name, seat capacity, associated cycle/status: To be confirmed.
  - Cycle: cycle number, application start/end, status.
  - Student academic profile: student ID, student name, completed credits, grade average, review status.
  - Applications: student, offering, submission timestamp, status, eligibility/result reason.
  - Results: offering, enrolled count, rejected count, remaining seats, publication status.
  - Audit log: timestamp, actor, action, object type, object ID, summary.
- **Default sort order**
  - Applications/runs/audit: newest first unless decision ranking view requires priority order.
  - Ranking result list: completed credits desc, grade average desc, timestamp asc, student ID asc.
  - Other list sort orders: To be confirmed.
- **Whether search/filter is supported**
  - To be confirmed. Secretary likely needs search/filter for operational use; not explicitly confirmed.
- **Empty state**
  - Explain that no records exist and guide the user to create/register/apply as applicable.
- **Row click behavior**
  - Opens the corresponding detail page where the user has permission.

### Detail Page
- **Fields**
  - See Data Model and Field Schema.
- **Status**
  - Show object lifecycle status where applicable.
- **Action buttons**
  - Only actions allowed by role and current state.
- **Return path**
  - Detail pages return to the parent list or prior page.

### Edit Page
- **Fields**
  - See Data Model and Field Schema.
- **Validation**
  - Required fields must be completed.
  - Seat capacity must be valid and non-negative/positive: exact minimum To be confirmed.
  - Cycle number must be 1–3.
  - Application end must be after application start.
  - Completed credits and grade average validation ranges: To be confirmed.
- **Save feedback**
  - In-page validation for field errors; success toast or banner: exact copy To be confirmed.
- **Cancel behavior**
  - Discard unsaved changes and return to parent detail/list after confirmation if changes exist: Assumption / to be confirmed.

### Delete
- **Delete entry point**
  - To be confirmed for disciplines, offerings, cycles, student academic profiles, and applications.
  - Student cancellation is supported for applications while cycle is open; it is not hard delete.
- **Confirmation copy**
  - To be confirmed.
- **Post-delete state**
  - To be confirmed.
- **Whether recoverable**
  - Application cancellation is retained as canceled.
  - Other delete recovery behavior: To be confirmed.
- **Whether related data is affected**
  - To be confirmed. Deleting objects with applications/results is not defined.

### History/Versions
- **Whether retained**
  - Audit log is retained for result-affecting changes.
  - Published result versioning/rerun after publication is out of scope for MVP.
  - Unpublished rerun overwrites previous unpublished result.
- **Displayed fields**
  - Audit: timestamp, actor, action, object, before/after summary.
- **Whether recoverable/comparable**
  - Previous unpublished decision results are overwritten and not confirmed as recoverable.
  - Published result history/version comparison is not supported in MVP.

## Multi-platform and Back-office Split (Required when applicable)

The MVP uses one responsive web application with role-specific workbenches. There is no separate native app, operations back-office, or university SSO for MVP.

| Platform/Workbench | Roles | Access Entry | Top-level Pages | Core Tasks | Relationship to Other Platforms |
|---|---|---|---|---|---|
| Student Responsive Web Workbench | Student | Seeded account or email/password: To be confirmed | Available Offerings; My Applications & Results; My Academic Data | Browse offerings, apply, cancel/reapply while open, view own result and academic data | Same web application, student permission scope |
| Secretary Responsive Web Workbench | Secretary | Seeded account or email/password: To be confirmed | Cycle Management Dashboard; Disciplines; Offerings; Student Academic Data; Results; Audit Log | Configure data, operate cycles, run/rerun decisions before publication, publish results, inspect audit log | Same web application, full MVP setup/operation scope |

## Data Model and Field Schema (Required)

### Entity: User

| Field Name | Type | Required | Enum/Format | Default | Validation Rule | User-visible | Editable | Notes |
|---|---|---|---|---|---|---|---|---|
| user_id | String | Yes | Unique ID | Generated | Must be unique | Yes | No | Also used as final deterministic tie-breaker for students |
| role | Enum | Yes | Student, Secretary | To be confirmed | Must be one of enum | Yes | Secretary: To be confirmed | No separate Admin role |
| name | String | Yes | Text | None | Required | Yes | To be confirmed |  |
| email | String | To be confirmed | Email | None | To be confirmed | Yes | To be confirmed | Login method unresolved |
| password_hash | String | To be confirmed | Secure hash | None | To be confirmed | No | No | Only if email/password chosen |
| account_status | Enum | Yes | active, inactive | active | To be confirmed | Secretary: To be confirmed | To be confirmed | Account management scope unresolved |

Status enum values:
- active
- inactive

### Entity: Discipline

| Field Name | Type | Required | Enum/Format | Default | Validation Rule | User-visible | Editable | Notes |
|---|---|---|---|---|---|---|---|---|
| discipline_id | String | Yes | Unique ID | Generated | Must be unique | Yes | No |  |
| code | String | Yes | Text | None | Required; uniqueness To be confirmed | Yes | Yes | Confirmed P0 field |
| name | String | Yes | Text | None | Required | Yes | Yes | Confirmed P0 field |
| credit_value | Number | Yes | Numeric | None | Required; range To be confirmed | Yes | Yes | Confirmed P0 field |
| prerequisite_discipline_ids | Array | Yes | Discipline IDs | Empty list | Must reference existing disciplines | Yes | Yes | Confirmed P0 field |
| status | Enum | To be confirmed | active, inactive | active | To be confirmed | Secretary: Yes; Student: To be confirmed | To be confirmed | State not explicitly confirmed |

Status enum values:
- active: To be confirmed
- inactive: To be confirmed

### Entity: Offering

| Field Name | Type | Required | Enum/Format | Default | Validation Rule | User-visible | Editable | Notes |
|---|---|---|---|---|---|---|---|---|
| offering_id | String | Yes | Unique ID | Generated | Must be unique | Yes | No | Specific course offering/section |
| discipline_id | String | Yes | Discipline ID | None | Must reference existing discipline | Yes | Yes | Confirmed P0 field |
| academic_period | String | Yes | Term/period text | None | Required | Yes | Yes | Confirmed P0 field |
| section_code | String | Yes | Text | None | Required | Yes | Yes | Section name/code is enough for MVP |
| seat_capacity | Number | Yes | Integer | None | Required; must be valid; exact min To be confirmed | Yes | Yes | Confirmed P0 field |
| status | Enum | To be confirmed | draft, active, locked | draft | To be confirmed | Secretary: Yes; Student: To be confirmed | To be confirmed | Offering lifecycle not fully confirmed |
| instructor | String | No | Text | None | Excluded from MVP | No | No | Excluded unless later needed |
| schedule | String | No | Text | None | Excluded from MVP | No | No | Excluded unless later needed |

Status enum values:
- draft: To be confirmed
- active: To be confirmed
- locked: To be confirmed

### Entity: Enrollment Cycle

| Field Name | Type | Required | Enum/Format | Default | Validation Rule | User-visible | Editable | Notes |
|---|---|---|---|---|---|---|---|---|
| cycle_id | String | Yes | Unique ID | Generated | Must be unique | Yes | No |  |
| cycle_number | Number | Yes | 1, 2, 3 | None | Must be between 1 and 3 | Yes | Yes | Maximum 3 cycles |
| academic_period | String | Yes | Term/period text | None | Required | Yes | Yes | To align with offerings |
| application_start_at | DateTime | Yes | Date/time | None | Required | Yes | Yes | Confirmed field |
| application_end_at | DateTime | Yes | Date/time | None | Must be after start | Yes | Yes | Confirmed field |
| decision_action_date | DateTime | To be confirmed | Date/time | None | To be confirmed | Secretary: Yes | To be confirmed | User confirmed decision action/date in model |
| status | Enum | Yes | Draft/Setup, Open for Applications, Closed, Decision Processing, Results Published | Draft/Setup | Must follow state machine | Yes | System/Secretary | Confirmed cycle flow |
| linked_offering_ids | Array | To be confirmed | Offering IDs | To be confirmed | To be confirmed | Secretary: Yes | To be confirmed | Whether cycle links all offerings or offerings link cycle is not fully defined |

Status enum values:
- Draft/Setup
- Open for Applications
- Closed
- Decision Processing
- Results Published

### Entity: Student Academic Profile

| Field Name | Type | Required | Enum/Format | Default | Validation Rule | User-visible | Editable | Notes |
|---|---|---|---|---|---|---|---|---|
| student_id | String | Yes | User ID | None | Must reference Student user | Student sees own; Secretary sees all | Secretary only |  |
| completed_credits | Number | Yes | Numeric | None | Required for decision; range To be confirmed | Yes | Secretary only | Ranking priority 1 |
| grade_average | Number | Yes | Numeric | None | Required for decision; range To be confirmed | Yes | Secretary only | Ranking priority 2 |
| completed_discipline_ids | Array | Yes | Discipline IDs | Empty list | Must reference existing disciplines | Yes | Secretary only | Used for prerequisite check |
| review_status | Enum | Yes | complete, needs_secretary_review | needs_secretary_review if required data missing | Required fields must be present to be complete | Yes | System/Secretary | Decision blocked if unresolved |
| updated_at | DateTime | Yes | Date/time | Current | System-generated | Secretary: Yes; Student: To be confirmed | No | Audit-triggering changes |

Status enum values:
- complete
- needs_secretary_review

### Entity: Student Application

| Field Name | Type | Required | Enum/Format | Default | Validation Rule | User-visible | Editable | Notes |
|---|---|---|---|---|---|---|---|---|
| application_id | String | Yes | Unique ID | Generated | Must be unique | Yes | No |  |
| student_id | String | Yes | User ID | Current student | Must reference Student user | Student sees own; Secretary sees all | No |  |
| offering_id | String | Yes | Offering ID | None | Must reference offering | Yes | No | One active application per specific offering |
| cycle_id | String | Yes | Cycle ID | Current open cycle | Cycle must be Open for Applications | Yes | No |  |
| submission_timestamp | DateTime | Yes | Date/time | Current | System-generated at submission | Yes | No | Tie-breaker after credits and grade |
| status | Enum | Yes | submitted, canceled, decision_pending, enrolled, rejected | submitted | Must follow state machine | Yes | System | Exact intermediate display To be confirmed |
| eligibility_result | Enum | To be confirmed | eligible, prerequisite_not_completed, academic_data_unresolved | To be confirmed | Computed during decision/precheck To be confirmed | Yes | No | Decision blocked for unresolved data |
| priority_completed_credits | Number | Yes at decision | Snapshot numeric | From academic profile | Required for decision | Secretary: Yes; Student: To be confirmed | No | Snapshot for auditability: Assumption / to be confirmed |
| priority_grade_average | Number | Yes at decision | Snapshot numeric | From academic profile | Required for decision | Secretary: Yes; Student: To be confirmed | No | Snapshot for auditability: Assumption / to be confirmed |
| final_decision | Enum | To be confirmed | enrolled, rejected | None | Computed by decision run | Yes | No | Final once published |
| result_reason | Enum | To be confirmed | enrolled, prerequisite_not_completed, no_seats_rank_too_low | None | Required when final decision exists | Yes | No | Confirmed result reasons |

Status enum values:
- submitted
- canceled
- decision_pending: To be confirmed as display state after cycle closes
- enrolled
- rejected

### Entity: Decision Run

| Field Name | Type | Required | Enum/Format | Default | Validation Rule | User-visible | Editable | Notes |
|---|---|---|---|---|---|---|---|---|
| decision_run_id | String | Yes | Unique ID | Generated | Must be unique | Secretary: Yes | No |  |
| cycle_id | String | Yes | Cycle ID | None | Cycle must be Closed to run | Secretary: Yes | No |  |
| run_started_at | DateTime | Yes | Date/time | Current | System-generated | Secretary: Yes | No |  |
| run_completed_at | DateTime | To be confirmed | Date/time | None | System-generated | Secretary: Yes | No |  |
| status | Enum | Yes | processing, completed_unpublished, failed, overwritten, published | processing | Must follow state machine | Secretary: Yes | System | Failure behavior To be confirmed |
| triggered_by_user_id | String | Yes | User ID | Current Secretary | Must be Secretary | Secretary: Yes | No |  |
| unresolved_data_count | Number | Yes | Integer | 0 | Must be 0 to run successfully | Secretary: Yes | No | Decision blocked if >0 |
| result_snapshot | Object | To be confirmed | Computed results | None | To be confirmed | Secretary: Yes | No | Latest unpublished result overwrites previous unpublished result |

Status enum values:
- processing
- completed_unpublished
- failed: To be confirmed
- overwritten
- published

### Entity: Enrollment Result

| Field Name | Type | Required | Enum/Format | Default | Validation Rule | User-visible | Editable | Notes |
|---|---|---|---|---|---|---|---|---|
| result_id | String | Yes | Unique ID | Generated | Must be unique | Yes | No |  |
| decision_run_id | String | Yes | Decision Run ID | None | Must reference run | Secretary: Yes | No |  |
| application_id | String | Yes | Application ID | None | Must reference application | Student sees own; Secretary sees all | No |  |
| student_id | String | Yes | User ID | None | Must reference student | Student sees own; Secretary sees all | No |  |
| offering_id | String | Yes | Offering ID | None | Must reference offering | Yes | No |  |
| decision | Enum | Yes | enrolled, rejected | None | Required | Yes | No |  |
| reason | Enum | Yes | enrolled, prerequisite_not_completed, no_seats_rank_too_low | None | Required | Yes | No |  |
| rank_position | Number | To be confirmed | Integer | None | To be confirmed | Secretary: Yes; Student: To be confirmed | No | Rank visibility to students not confirmed |
| published_at | DateTime | To be confirmed | Date/time | None | Set at publication | Yes | No | Results locked once published |

Status enum values:
- enrolled
- rejected

### Entity: Audit Log Entry

| Field Name | Type | Required | Enum/Format | Default | Validation Rule | User-visible | Editable | Notes |
|---|---|---|---|---|---|---|---|---|
| audit_id | String | Yes | Unique ID | Generated | Must be unique | Secretary: Yes | No |  |
| timestamp | DateTime | Yes | Date/time | Current | System-generated | Secretary: Yes | No |  |
| actor_user_id | String | Yes | User ID | Current user/system | Must reference user | Secretary: Yes | No |  |
| action_type | Enum | Yes | seat_capacity_changed, prerequisites_changed, completed_credits_changed, grade_average_changed, application_canceled, application_submitted, decision_run, decision_rerun, results_published | None | Must be one of enum | Secretary: Yes | No | Confirmed audit events |
| object_type | String | Yes | Text | None | Required | Secretary: Yes | No |  |
| object_id | String | Yes | ID | None | Required | Secretary: Yes | No |  |
| before_value | Object | To be confirmed | JSON/object | None | To be confirmed | Secretary: Yes | No |  |
| after_value | Object | To be confirmed | JSON/object | None | To be confirmed | Secretary: Yes | No |  |
| summary | String | Yes | Text | Generated | Required | Secretary: Yes | No | Export not confirmed |

Status enum values:
- Not applicable; audit entries are immutable records.

### Sample Data / Prototype Notes

Sample data is for prototype/demo validation only and is not a product requirement.

#### Users

| user_id | role | name | email | account_status |
|---|---|---|---|---|
| S001 | Student | Ana Costa | ana@example.edu | active |
| S002 | Student | Bruno Lima | bruno@example.edu | active |
| S003 | Student | Clara Rocha | clara@example.edu | active |
| SEC001 | Secretary | Marta Silva | secretary@example.edu | active |

#### Disciplines

| discipline_id | code | name | credit_value | prerequisites | status |
|---|---|---|---:|---|---|
| D101 | MATH101 | Calculus I | 4 | None | active |
| D201 | CS201 | Data Structures | 4 | MATH101 | active |
| D301 | CS301 | Algorithms | 4 | CS201 | active |

#### Offerings

| offering_id | discipline | academic_period | section_code | seat_capacity | status |
|---|---|---|---|---:|---|
| O201A | CS201 | 2026 Spring | A | 2 | active |
| O301A | CS301 | 2026 Spring | A | 1 | active |
| O101B | MATH101 | 2026 Spring | B | 0 | active |

Boundary sample:
- O301A has 1 seat to demonstrate ranking.
- O101B has 0 seats to demonstrate no-seat rejection boundary, if zero capacity is allowed. Whether zero capacity is valid is To be confirmed.

#### Student Academic Profiles

| student_id | completed_credits | grade_average | completed_disciplines | review_status |
|---|---:|---:|---|---|
| S001 | 110 | 8.4 | MATH101, CS201 | complete |
| S002 | 90 | 9.2 | MATH101, CS201 | complete |
| S003 | To be confirmed | 7.8 | MATH101 | needs_secretary_review |

#### Applications

| application_id | student | offering | cycle | submission_timestamp | status | expected_result |
|---|---|---|---|---|---|---|
| A001 | S001 | O301A | CYCLE1 | 2026-01-10 09:00 | submitted | enrolled due to higher completed credits |
| A002 | S002 | O301A | CYCLE1 | 2026-01-10 08:50 | submitted | rejected due to no seats/rank too low |
| A003 | S003 | O301A | CYCLE1 | 2026-01-10 10:00 | submitted | blocked before decision due to unresolved academic data |
| A004 | S002 | O201A | CYCLE1 | 2026-01-10 08:45 | canceled | canceled before decision |
| A005 | S002 | O201A | CYCLE1 | 2026-01-10 09:30 | submitted | new timestamp after reapply |

#### Cycle State Samples

| cycle_id | cycle_number | status | Notes |
|---|---:|---|---|
| CYCLE_DRAFT | 1 | Draft/Setup | Secretary still configuring |
| CYCLE_OPEN | 1 | Open for Applications | Students can apply/cancel |
| CYCLE_CLOSED | 1 | Closed | Ready for Secretary to run decision |
| CYCLE_PROCESSING | 1 | Decision Processing | Edits locked |
| CYCLE_PUBLISHED | 1 | Results Published | Results locked |

### Validation Error Copy for Key Fields

| Field / Action | Error Copy |
|---|---|
| Missing discipline code | “Enter a discipline code.” |
| Missing discipline name | “Enter a discipline name.” |
| Missing credit value | “Enter the credit value.” |
| Missing offering discipline | “Select a discipline for this offering.” |
| Missing academic period | “Enter the academic period.” |
| Missing section code | “Enter the section code.” |
| Missing seat capacity | “Enter the seat capacity.” |
| Invalid cycle number | “Cycle number must be 1, 2, or 3.” |
| Application end before start | “Application end must be after application start.” |
| Missing completed credits | “Completed credits are required before running the decision.” |
| Missing grade average | “Grade average is required before running the decision.” |
| Student applies twice to same offering | “You already have an active application for this offering.” |
| Student applies outside open cycle | “Applications are not open for this cycle.” |
| Run decision with unresolved data | “Resolve all student academic data before running the decision.” |
| Run decision while processing | “Decision processing is already in progress.” |
| Publish after already published | “Results are already published and locked.” |

## File and External Integration Spec (Required when applicable)

No external university system integration is included in MVP. Completed credits, completed prerequisites, and grade average are manually preloaded by the Secretary.

| Item | Description |
|---|---|
| Supported Formats | Not applicable for confirmed MVP. Manual data entry is confirmed. Import/export To be confirmed. |
| Size Limits | To be confirmed. |
| Fields/Parameters | Not applicable unless import/export is later confirmed. |
| Parsing/Processing Rules | Not applicable for confirmed MVP. |
| Processing States | Decision run states are covered under Decision Run state machine. |
| Error Types | Not applicable for files/integration. Decision errors are covered in exception sections. |
| User Feedback | Not applicable for files/integration. |
| Output Template | Audit export/results export not confirmed. |
| External System State | University SSO and external academic system integration are out of scope for MVP. |

## Core Object State Machines (Required)

### Cycle State Enum
| State | User-visible Name | Meaning | Is Terminal | List Display Copy | Detail Page Display | Available Actions |
|---|---|---|---|---|---|---|
| Draft/Setup | Draft/Setup | Secretary is configuring cycle before applications open | No | Draft/Setup | Setup not open to students yet | Edit; open applications: To be confirmed |
| Open for Applications | Open for Applications | Students can apply/cancel/reapply | No | Open | Applications are open until end date/time | Student apply/cancel; Secretary close: To be confirmed |
| Closed | Closed | Application window is closed and ready for decision | No | Closed | Ready to run decision | Secretary Run Decision |
| Decision Processing | Decision Processing | Decision run is in progress; edits locked | No | Processing | Decision processing is running | No edits; wait for completion |
| Results Published | Results Published | Final results are visible and locked | Yes | Published | Results are final and locked for MVP | View results |

### Cycle State Transitions
| Current State | Trigger Action/Event | Precondition | Target State | Acting Role | Success Feedback | Failure Handling | Repeatable |
|---|---|---|---|---|---|---|---|
| Draft/Setup | Open application period | Required setup complete: To be confirmed | Open for Applications | Secretary | Status changes to Open | Show setup validation errors | No |
| Open for Applications | Application period closes / Secretary closes | End date reached or Secretary action: To be confirmed | Closed | System/Secretary: To be confirmed | Status changes to Closed | To be confirmed | No |
| Closed | Run Decision | No unresolved academic data; user is Secretary | Decision Processing | Secretary | Processing indicator shown | Block run with unresolved data copy | No while processing |
| Decision Processing | Run completes | Processing successful | Closed with completed unpublished run / To be confirmed | System | Results ready to review | Failure state To be confirmed | No |
| Closed | Publish Results | Completed unpublished run exists | Results Published | Secretary | Published status and locked results | Show missing run/blocker copy | No; idempotent if already published |
| Results Published | Attempt rerun/edit result | Results already published | Results Published | Secretary | Show locked message | “Results are already published and locked.” | Not allowed |

Terminal-state rule:
- Once Results Published, results are locked for MVP.
- No rerun, versioning, reopening, or post-publication edit is supported in MVP.

### Application State Enum
| State | User-visible Name | Meaning | Is Terminal | List Display Copy | Detail Page Display | Available Actions |
|---|---|---|---|---|---|---|
| submitted | Submitted | Student has an active application during an open cycle | No | Submitted | Application submitted with timestamp | Cancel while cycle is open |
| canceled | Canceled | Student canceled application before decision | Yes for that application record | Canceled | This application was canceled | None; student may submit a new application if cycle open |
| decision_pending | Decision Pending | Cycle closed or decision not published yet | No | Pending decision | Waiting for decision results | View only |
| enrolled | Enrolled | Student was allocated a seat | Yes | Enrolled | You are enrolled | View result |
| rejected | Rejected | Student was not allocated a seat or failed prerequisite | Yes | Rejected | Rejection reason shown | Reapply in next cycle if available |

### Application State Transitions
| Current State | Trigger Action/Event | Precondition | Target State | Acting Role | Success Feedback | Failure Handling | Repeatable |
|---|---|---|---|---|---|---|---|
| None | Submit application | Cycle Open; no active application for same offering | submitted | Student | Confirmation/status page with timestamp | Show validation/error copy | One active application per offering |
| submitted | Cancel application | Cycle Open | canceled | Student | Application marked canceled | If cycle not open, show not allowed copy | No; repeated cancel shows already canceled |
| canceled | Submit again | Cycle Open | submitted, new application record | Student | New timestamp shown | Same as submit failure | Yes, creates new application |
| submitted | Cycle closes | Cycle moves to Closed | decision_pending | System | Status shown as pending | To be confirmed | No |
| decision_pending | Results published with allocated seat | Student is eligible and within capacity | enrolled | System | Enrolled result visible | To be confirmed | No |
| decision_pending | Results published without seat/prerequisite | Ineligible or rank below capacity | rejected | System | Rejection reason visible | To be confirmed | No |

Idempotency:
- Repeated submit for the same offering while an active application exists must not create duplicates.
- Repeated cancel on an already canceled application should not change timestamp/state.
- Cancel/reapply creates a new application timestamp and does not preserve previous priority timestamp.

### Student Academic Profile State Enum
| State | User-visible Name | Meaning | Is Terminal | List Display Copy | Detail Page Display | Available Actions |
|---|---|---|---|---|---|---|
| complete | Complete | Required academic data is present | No | Complete | Data ready for decision | Secretary edit |
| needs_secretary_review | Needs Secretary Review | Required academic data is missing/incomplete | No | Needs review | Data must be completed before decision | Secretary edit/resolve |

### Student Academic Profile State Transitions
| Current State | Trigger Action/Event | Precondition | Target State | Acting Role | Success Feedback | Failure Handling | Repeatable |
|---|---|---|---|---|---|---|---|
| needs_secretary_review | Save complete data | Completed credits, grade average, completed prerequisites provided | complete | Secretary | Profile saved as complete | Field validation errors | Yes |
| complete | Remove required data or data becomes incomplete | Secretary edit leaves missing field | needs_secretary_review | Secretary/System | Profile flagged for review | To be confirmed | Yes |
| needs_secretary_review | Run decision attempted | Unresolved data exists in applicant set | needs_secretary_review | Secretary/System | Decision blocked | “Resolve all student academic data before running the decision.” | Repeatable after correction |

### Decision Run State Enum
| State | User-visible Name | Meaning | Is Terminal | List Display Copy | Detail Page Display | Available Actions |
|---|---|---|---|---|---|---|
| processing | Processing | Ranking/allocation is running | No | Processing | Edits locked while decision runs | Wait |
| completed_unpublished | Completed, Unpublished | Results generated but not published | No | Ready to publish | Secretary can review and publish or correct/rerun | Publish; rerun after corrections |
| failed | Failed | Decision run did not complete | Yes for that run | Failed | Failure details To be confirmed | Retry after resolving issue: To be confirmed |
| overwritten | Overwritten | Previous unpublished run was replaced by rerun | Yes | Overwritten | Old unpublished result replaced | None |
| published | Published | Results from run were published and locked | Yes | Published | Results locked | View results |

### Decision Run State Transitions
| Current State | Trigger Action/Event | Precondition | Target State | Acting Role | Success Feedback | Failure Handling | Repeatable |
|---|---|---|---|---|---|---|---|
| None | Run Decision | Cycle Closed; no unresolved academic data; Secretary role | processing | Secretary | Processing state shown | Block with specific error | No while processing |
| processing | Processing completes | Algorithm succeeds | completed_unpublished | System | Results ready to review | If fails, failed state To be confirmed | No |
| completed_unpublished | Correct setup/data and rerun | Results not published | overwritten + new processing run | Secretary | Latest run replaces previous unpublished result | To be confirmed | Yes before publication |
| completed_unpublished | Publish Results | Secretary confirms publication | published | Secretary | Results published and locked | To be confirmed | No |
| published | Attempt rerun | Results already published | published | Secretary | Locked message | “Results are already published and locked.” | Not allowed |

### Enrollment Result State Enum
| State | User-visible Name | Meaning | Is Terminal | List Display Copy | Detail Page Display | Available Actions |
|---|---|---|---|---|---|---|
| enrolled | Enrolled | Student received seat in offering | Yes | Enrolled | Student is enrolled in offering | View |
| rejected | Rejected | Student did not receive seat | Yes | Rejected | Reason shown | View; reapply in next cycle if open |

### Enrollment Result State Transitions
| Current State | Trigger Action/Event | Precondition | Target State | Acting Role | Success Feedback | Failure Handling | Repeatable |
|---|---|---|---|---|---|---|---|
| None | Decision run computes result | Eligible and within capacity | enrolled | System | Result included in unpublished run | To be confirmed | Recomputed only before publication |
| None | Decision run computes result | Prerequisite not complete or rank below capacity | rejected | System | Reason included in unpublished run | To be confirmed | Recomputed only before publication |
| enrolled/rejected unpublished | Rerun before publication | Secretary corrects data/setup before publish | enrolled or rejected based on latest run | System | Latest unpublished result replaces prior | To be confirmed | Yes before publication |
| enrolled/rejected published | Results published | Secretary publishes | enrolled/rejected locked | Secretary/System | Student can view final result | To be confirmed | No post-publication change |

## Data Lifecycle (Required when applicable)

### Application Lifecycle

| Stage | Record Created? | State | User-visible Location | Available Actions | Deletable? | Enters Stats/History? |
|---|---|---|---|---|---|---|
| Before application | No | None | Available Offerings | Apply if cycle open | Not applicable | No |
| Submit application | Yes | submitted | Application Confirmation; My Applications & Results | Cancel while open | No hard delete; cancel only | Yes |
| Cancel application | Existing record retained | canceled | My Applications & Results: To be confirmed | Reapply if cycle open | No hard delete | Yes; audit log |
| Reapply | New record created | submitted | Application Confirmation; My Applications & Results | Cancel while open | No hard delete | Yes; new timestamp |
| Cycle closes | Existing record updated/displayed | decision_pending | My Applications & Results | View only | No | Yes |
| Results published | Result linked | enrolled or rejected | My Applications & Results | View result | No | Yes |

Notes:
1. The application record is created when the student submits an application.
2. In-progress/submitted applications appear in the student's list.
3. Failed submission records are To be confirmed.
4. Deletion is not supported; cancellation is retained.
5. Version history is not confirmed beyond audit log.
6. Reapply creates a new application and timestamp; the old application remains canceled.
7. First-time empty state: “You have not applied to any offerings yet. Browse available offerings to apply.”

### Cycle and Decision Lifecycle

| Stage | Record Created? | State | User-visible Location | Available Actions | Deletable? | Enters Stats/History? |
|---|---|---|---|---|---|---|
| Secretary creates cycle | Yes | Draft/Setup | Secretary Cycle Management Dashboard | Edit setup | Delete To be confirmed | Audit To be confirmed |
| Applications open | Existing cycle | Open for Applications | Student Available Offerings; Secretary Dashboard | Student apply/cancel | No after applications: To be confirmed | Yes |
| Applications close | Existing cycle | Closed | Student/Secretary status | Secretary run decision | No | Yes |
| Run decision | Decision run created | Decision Processing | Secretary Cycle Detail/Results | Wait | No | Yes; audit log |
| Run completed | Result records created/unpublished | Completed unpublished | Secretary Results | Publish or correct/rerun before publish | Prior unpublished run overwritten on rerun | Yes |
| Results published | Existing results locked | Results Published | Student Results; Secretary Results | View only | No | Yes |

Notes:
1. Decision run record is created when Secretary clicks Run Decision.
2. Failed runs are retained: To be confirmed.
3. Published results are locked; no post-publication rerun/versioning in MVP.
4. Rerun before publication overwrites previous unpublished result.
5. First-time Secretary empty state: “No cycles yet. Create a cycle to start enrollment setup.”

## Core Flow

### Flow
1. Secretary registers disciplines/courses with code, name, credit value, and prerequisite discipline list.
2. Secretary creates specific offerings/sections for an academic period with section code/name and seat capacity.
3. Secretary configures up to 3 enrollment cycles, each with its own application window and decision phase.
4. Secretary manually preloads student academic data: completed credits, completed prerequisites, and grade average.
5. Cycle enters Open for Applications.
6. Students browse available offerings and apply.
7. Students may apply to multiple offerings in the same cycle, but only once per specific offering.
8. While the cycle is open, students may cancel an application and submit again; the new application gets a new timestamp.
9. Application period closes and the cycle moves to Closed.
10. Secretary reviews unresolved academic data. If any required data is incomplete, the decision run is blocked until resolved.
11. Secretary clicks Run Decision.
12. System locks edits during Decision Processing.
13. System evaluates each offering independently:
    - Only eligible students are considered.
    - Prerequisites must be completed.
    - Ranking order: completed credits descending, grade average descending, submission timestamp ascending, student ID ascending.
    - Students within seat capacity are enrolled.
    - Others are rejected with reason.
14. After processing, Secretary reviews unpublished results.
15. If setup/preload mistakes are found before publication, Secretary corrects them and reruns; latest unpublished run overwrites previous unpublished result.
16. Secretary publishes results.
17. Published results are locked.
18. Students view enrolled/rejected status and reason.
19. Rejected students are not carried over; they may reapply in the next cycle if available.

## User Flow

```mermaid
flowchart TD
  A["Target users: Student and Secretary"] --> B{"Which role enters?"}
  B --> C["Secretary opens cycle dashboard"]
  B --> D["Student opens available offerings"]
  C --> E["Secretary registers disciplines and prerequisites"]
  E --> F["Secretary creates offerings with seats"]
  F --> G["Secretary creates cycle 1 to 3"]
  G --> H["Secretary preloads student academic data"]
  H --> I["Cycle opens for applications"]
  I --> D
  D --> J["Student views offering details"]
  J --> K{"Cycle open and no active application?"}
  K --> L["Student submits application"]
  K --> M["System shows application not available"]
  L --> N["System shows submitted status and timestamp"]
  N --> O{"Student wants to change while open?"}
  O --> P["Student cancels application"]
  P --> Q["System marks old application canceled"]
  Q --> L
  O --> R["Student waits for decision"]
  R --> S["Cycle closes"]
  S --> T["Secretary checks unresolved academic data"]
  T --> U{"Any data needs Secretary review?"}
  U --> V["Secretary completes missing academic data"]
  V --> W["Secretary clicks Run Decision"]
  U --> W
  W --> X["System shows Decision Processing and locks edits"]
  X --> Y["System generates unpublished results"]
  Y --> Z{"Secretary finds mistake before publish?"}
  Z --> AA["Secretary corrects data and reruns decision"]
  AA --> X
  Z --> AB["Secretary publishes results"]
  AB --> AC["System locks published results"]
  AC --> AD["Student views enrolled or rejected result"]
  AD --> AE{"Rejected?"}
  AE --> AF["Student may reapply in next cycle"]
  AE --> AG["Student remains enrolled"]
```

## Key Action Feedback and Page Navigation (Required)

| Action | Trigger Entry Point | Precondition | Loading/Processing State | Success Feedback | Default Landing After Success | Failure Feedback | User Recovery Actions | Return Path |
|---|---|---|---|---|---|---|---|---|
| Create/save discipline | Secretary Discipline Edit | Secretary role; required fields present | Save button loading | Toast/banner: “Discipline saved.” Copy To be confirmed | Discipline detail or Disciplines list: To be confirmed | Field-level validation | Correct fields and save again | Back to Disciplines |
| Create/save offering | Secretary Offering Edit | Secretary role; discipline, period, section, capacity present | Save button loading | Toast/banner: “Offering saved.” Copy To be confirmed | Offering detail or Offerings list: To be confirmed | Field-level validation | Correct fields and save again | Back to Offerings |
| Create/save cycle | Secretary Cycle Detail/Edit | Secretary role; cycle number 1–3; valid dates | Save button loading | Toast/banner: “Cycle saved.” Copy To be confirmed | Cycle Detail | Field-level validation | Correct fields and save again | Back to Cycle Management Dashboard |
| Save student academic data | Student Academic Detail/Edit | Secretary role; completed credits, grade average, completed prerequisites provided for complete status | Save button loading | Toast/banner: “Student academic data saved.” | Student Academic Detail | Field-level validation; unresolved review status remains | Complete required data | Back to Student Academic Data |
| Submit application | Student Offering Detail | Student role; cycle Open; no active application for same offering | Button loading | Confirmation/status page with timestamp | Application Confirmation/Status | Error banner/inline message | Return to offering list, cancel existing application, or retry | Back to Offering Detail / Available Offerings |
| Cancel application | Student Application Status | Student role; application submitted; cycle Open | Button loading | Status changes to Canceled; toast/banner | My Applications & Results or Application Status | If cycle not open: “Applications are not open for this cycle.” | View status or apply in next cycle | Back to My Applications & Results |
| Reapply | Student Offering Detail after cancellation | Cycle Open; canceled prior application allowed | Button loading | New submitted application with new timestamp | Application Confirmation/Status | Same as submit failure | Retry after resolving issue | Back to Offering Detail |
| Run Decision | Secretary Cycle Detail / Results | Cycle Closed; no unresolved academic data; Secretary role | Decision Processing page/state; edits locked | Banner/status: results ready to review | Results page for the cycle | Blocker banner for unresolved data; processing failure To be confirmed | Resolve data, retry run | Back to Cycle Detail |
| Rerun Decision before publication | Secretary Results | Completed unpublished run exists; results not published | Decision Processing state; edits locked | Banner/status: latest run ready; old unpublished result overwritten | Results page | Failure To be confirmed | Correct data/setup and retry | Back to Results |
| Publish Results | Secretary Results | Completed unpublished run exists; Secretary role | Button loading | Banner/status: “Results published and locked.” Copy To be confirmed | Results page with Published status | Failure To be confirmed; already published locked copy | Retry if failure; view locked results if already published | Back to Cycle Detail or Results |
| View final result | Student My Applications & Results | Results Published | Page loading | Result detail shown with enrolled/rejected reason | Application/Result Detail | No permission or not published status | Return to list; wait if not published | Back to My Applications & Results |
| View audit log | Secretary Audit Log | Secretary role | Page loading | Audit entries displayed | Audit Log | Empty/no permission state | Adjust filters or return | Back to prior Secretary page |

## User Stories

### US001: Secretary registers disciplines and prerequisites
**As a** Secretary  
**I want** to register disciplines with prerequisite lists  
**So that** the system can validate student eligibility during enrollment decisions.

**Acceptance Criteria**:
- AC-001 Given a Secretary is on the Discipline Edit page with valid code, name, credit value, and prerequisite list  
  When the Secretary saves the discipline  
  Then the system stores the discipline and shows a save success feedback.
- AC-002 Given a Secretary leaves the discipline code blank  
  When the Secretary saves the discipline  
  Then the system blocks saving and shows “Enter a discipline code.”
- AC-003 Given a Student attempts to access the Discipline Edit page directly  
  When the page loads  
  Then the system hides the edit function and shows the no-permission page.
- AC-004 Given the Disciplines list has no records  
  When the Secretary opens Disciplines  
  Then the page shows an empty state prompting creation of the first discipline.

### US002: Secretary creates offering and cycle
**As a** Secretary  
**I want** to create specific offerings and enrollment cycles  
**So that** students can apply during controlled application windows.

**Acceptance Criteria**:
- AC-005 Given a Secretary creates an offering with discipline, academic period, section code, and seat capacity  
  When the Secretary saves  
  Then the offering is available for cycle setup and student browsing when applicable.
- AC-006 Given the cycle number is 4  
  When the Secretary saves the cycle  
  Then the system blocks saving and shows “Cycle number must be 1, 2, or 3.”
- AC-007 Given the application end date is before the start date  
  When the Secretary saves the cycle  
  Then the system blocks saving and shows “Application end must be after application start.”
- Given seat capacity is at the confirmed boundary value  
  When the Secretary saves the offering  
  Then the system behavior depends on the valid minimum capacity, which is To be confirmed.
  → Resolved by Q-010: zero capacity is invalid; see AC-040.

### US003: Secretary preloads and resolves academic data
**As a** Secretary  
**I want** to preload completed credits, prerequisites, and grade average  
**So that** decision runs can fairly rank students without external integration.

**Acceptance Criteria**:
- AC-008 Given a student profile has completed credits, grade average, and completed prerequisite list  
  When the Secretary saves  
  Then the profile status becomes complete.
- AC-009 Given completed credits are missing  
  When the Secretary saves or attempts to run decision  
  Then the student is marked needs Secretary review and decision run is blocked until resolved.
- AC-010 Given a Student views their own academic data  
  When the page loads  
  Then they see only their own completed credits, grade average, prerequisites, and review status.
- AC-011 Given a Student attempts to edit academic data  
  When they access the edit action  
  Then the system denies the action because only Secretary can edit.

### US004: Student applies to an offering
**As a** Student  
**I want** to browse available offerings and apply  
**So that** I can request enrollment in courses during an open cycle.

**Acceptance Criteria**:
- AC-012 Given the cycle is Open for Applications and the student has no active application for the offering  
  When the student submits an application  
  Then the system creates a submitted application with the current submission timestamp and shows confirmation.
- AC-013 Given the student already has an active application for the same offering  
  When the student tries to apply again  
  Then the system does not create a duplicate and shows “You already have an active application for this offering.”
- AC-014 Given the cycle is Closed  
  When the student tries to apply  
  Then the system blocks the action and shows “Applications are not open for this cycle.”
- AC-015 Given the offerings list is empty  
  When the student opens Available Offerings  
  Then the system shows an empty state explaining that no offerings are currently open.

### US005: Student cancels and reapplies
**As a** Student  
**I want** to cancel and submit again while the cycle is open  
**So that** I can change my application without complex editing.

**Acceptance Criteria**:
- AC-016 Given a student has a submitted application and the cycle is Open for Applications  
  When the student cancels the application  
  Then the application status becomes canceled and an audit log entry is recorded.
- AC-017 Given the student reapplies to the same offering after cancellation  
  When the new application is submitted  
  Then the system creates a new application with a new submission timestamp.
- AC-018 Given the student tries to cancel after the cycle is Closed  
  When they click cancel  
  Then the system blocks cancellation and shows that applications are not open.
- AC-019 Given the student clicks cancel repeatedly on an already canceled application  
  When the repeated action occurs  
  Then the system keeps the application canceled and does not create duplicate state changes.

### US006: Secretary runs automated decision
**As a** Secretary  
**I want** to run the decision after applications close  
**So that** the system can allocate seats without manual ranking.

**Acceptance Criteria**:
- AC-020 Given the cycle is Closed, all academic data is complete, and applications exist  
  When the Secretary clicks Run Decision  
  Then the system enters Decision Processing, locks edits, ranks eligible applicants, and produces unpublished results.
- AC-021 Given at least one applicant has unresolved academic data  
  When the Secretary clicks Run Decision  
  Then the system blocks the run and shows “Resolve all student academic data before running the decision.”
- AC-022 Given two eligible students apply for one seat  
  When one has more completed credits  
  Then the student with more completed credits is ranked first.
- AC-023 Given two eligible students have equal completed credits and grade average  
  When decision runs  
  Then the earlier submission timestamp ranks first; if still tied, student ID determines order.
- AC-024 Given the Secretary clicks Run Decision while processing is already in progress  
  When the repeated action occurs  
  Then the system does not start a duplicate run and shows “Decision processing is already in progress.”
- Given decision processing exceeds the expected time  
  When timeout occurs  
  Then failure/timeout handling is To be confirmed.
  → Resolved by Q-018: failed/timeout handling; see AC-058.

### US007: Secretary publishes locked results
**As a** Secretary  
**I want** to review unpublished results and publish them  
**So that** students can see final enrollment outcomes.

**Acceptance Criteria**:
- AC-025 Given a completed unpublished decision run exists  
  When the Secretary publishes results  
  Then results become visible to students and the cycle status becomes Results Published.
- AC-026 Given results are already published  
  When the Secretary tries to rerun or publish again  
  Then the system keeps results locked and shows “Results are already published and locked.”
- AC-027 Given the Secretary finds a setup/data mistake before publication  
  When the Secretary corrects data and reruns  
  Then the latest unpublished run overwrites the previous unpublished result.
- AC-028 Given a Student tries to view another student's result  
  When they access the result directly  
  Then the system denies access and shows the no-permission page.

### US008: Student views final result
**As a** Student  
**I want** to see whether I was enrolled or rejected and why  
**So that** I understand the outcome and next step.

**Acceptance Criteria**:
- AC-029 Given results are published and the student was allocated a seat  
  When the student opens My Applications & Results  
  Then the application shows Enrolled.
- AC-030 Given results are published and the student was rejected because prerequisites were not completed  
  When the student opens the result  
  Then the page shows the prerequisite rejection reason.
- AC-031 Given results are published and the student was rejected because seats were filled by higher-ranked applicants  
  When the student opens the result  
  Then the page shows the no seats/rank too low reason.
- AC-032 Given the student was rejected in cycle 1  
  When cycle 2 opens  
  Then the student is not automatically carried over and may apply again manually.

### US009: Secretary views audit log
**As a** Secretary  
**I want** to view an internal audit log for result-affecting changes  
**So that** I can troubleshoot enrollment decisions.

**Acceptance Criteria**:
- AC-033 Given seat capacity, prerequisites, completed credits, grade average, cancel/reapply, decision run/rerun, or publication changes occur  
  When the Secretary opens Audit Log  
  Then the system shows an audit entry with timestamp, actor, action, object, and summary.
- AC-034 Given a Student attempts to open Audit Log  
  When the page loads  
  Then the system shows a no-permission page.
- AC-035 Given there are no audit entries  
  When the Secretary opens Audit Log  
  Then the page shows an empty audit state.
- Given the Secretary requests audit export  
  When export is not confirmed for MVP  
  Then the product behavior is To be confirmed.
  → Resolved by Q-016: audit export is out of scope for MVP; see AC-062.

## Acceptance Criteria Writing Rules (Mandatory)

Every P0 feature above has at least one success and one failure/edge-case acceptance criterion represented in the user stories. Covered categories include:
1. Success path.
2. Missing required field.
3. Insufficient permission.
4. Empty data.
5. Failure/timeout.
6. Repeated action or idempotency.
7. Boundary data example.

## Exception Handling

The user requested “no exception path for now, just the happy one,” but later confirmed some operational exceptions around unresolved academic data, edit locking, and rerun before publication. Required exception handling below is therefore minimal and marked To be confirmed where not specified.

### EH001: Unresolved academic data before decision
- Trigger: Secretary clicks Run Decision while one or more applicants have incomplete completed credits, completed prerequisites, or grade average.
- System behavior: Block the decision run.
- User feedback: “Resolve all student academic data before running the decision.”
- Recovery / fallback: Secretary updates academic data to complete status and retries Run Decision.

### EH002: Attempt to edit during Decision Processing
- Trigger: Secretary attempts to edit setup/preload data while decision run is processing.
- System behavior: Edits are locked until run finishes.
- User feedback: To be confirmed.
- Recovery / fallback: Wait for processing to complete, then correct data and rerun before publication if needed.

### EH003: Mistake discovered before results publication
- Trigger: Secretary identifies wrong seat capacity, prerequisite, completed credits, or grade average after a decision run but before publication.
- System behavior: Secretary may correct data/setup and rerun; latest unpublished run overwrites previous unpublished result.
- User feedback: To be confirmed.
- Recovery / fallback: Rerun decision before publication.

### EH004: Mistake discovered after results publication
- Trigger: Secretary discovers wrong setup/preload data after Results Published.
- System behavior: Results remain locked; no rerun/versioning after publication in MVP.
- User feedback: “Results are already published and locked.”
- Recovery / fallback: To be confirmed outside MVP.

### EH005: Student applies twice to same offering
- Trigger: Student tries to submit a second active application for the same specific offering.
- System behavior: Do not create duplicate active application.
- User feedback: “You already have an active application for this offering.”
- Recovery / fallback: Student may cancel existing application while cycle is open and then reapply with a new timestamp.

### EH006: Student applies outside open cycle
- Trigger: Student attempts to apply when cycle is not Open for Applications.
- System behavior: Block submission.
- User feedback: “Applications are not open for this cycle.”
- Recovery / fallback: Student waits for next open cycle if available.

### EH007: Decision run timeout/failure
- Trigger: Decision run does not complete or system error occurs.
- System behavior: To be confirmed.
- User feedback: To be confirmed.
- Recovery / fallback: To be confirmed.

## Exceptions, Empty States, Loading States, and Recovery Paths (Required)

| Scenario | Trigger Condition | Page/Component the User Sees | Copy | Actionable CTA | Data Retained? | Retryable? | Fallback/Degradation Strategy |
|---|---|---|---|---|---|---|---|
| Initial empty state: no offerings | Student opens Available Offerings and no offerings are open | Empty state | “No offerings are currently open for applications.” Copy To be confirmed | Return later / view applications: To be confirmed | Yes | Not applicable | Student waits for open cycle |
| Initial empty state: no applications | Student opens My Applications & Results with no applications | Empty state | “You have not applied to any offerings yet.” | Browse Available Offerings | Yes | Not applicable | Direct to Available Offerings |
| Initial empty state: no cycles | Secretary opens dashboard with no cycles | Empty state | “No cycles yet. Create a cycle to start enrollment setup.” | Create Cycle | Yes | Not applicable | Create cycle |
| Loading: save form | Secretary saves discipline/offering/cycle/student data | Button/page loading state | “Saving…” Copy To be confirmed | None while saving | Unsaved form data retained: To be confirmed | Yes after failure | Keep user on edit page |
| Success: application submitted | Student submits valid application | Confirmation/status page | Submission timestamp shown | View My Applications | Yes | Not applicable | N/A |
| Failure: duplicate application | Student applies again to same offering with active application | Inline/banner error | “You already have an active application for this offering.” | View existing application / cancel if open | Existing application retained | Yes after cancellation | Prevent duplicates |
| Partial success | Some offerings have valid applications but some students have unresolved data | Secretary decision run attempt | Blocker state | “Resolve all student academic data before running the decision.” | Applications retained | Yes after data resolution | No decision run until all required data complete |
| Timeout: decision run | Processing exceeds expected time | Decision Processing page | To be confirmed | To be confirmed | Applications/data retained: To be confirmed | To be confirmed | To be confirmed |
| No permission | User opens page/action outside role scope | No-permission page | “You do not have permission to access this page.” Assumption / to be confirmed | Return to home | Data retained | Not applicable | Hide unauthorized nav; block direct URL |
| No network/offline | Browser loses connectivity | In-page/banner error | To be confirmed | Retry | Form data retained: To be confirmed | Yes | To be confirmed |
| Empty data: unresolved academic profile | Academic profile lacks required data | Student Academic Data list/detail | “Needs Secretary review.” | Secretary edits profile | Profile retained | Yes | Block decision until resolved |
| Data conflict: edit during processing | Secretary tries to edit while decision processing | Disabled fields/banner | To be confirmed | Wait for processing | Existing data retained | Yes after processing | Lock edits until processing completes |
| User cancellation: cancel application | Student cancels while cycle open | Application status page | Application marked canceled | Reapply if desired | Canceled record retained | Yes; new application | New timestamp on reapply |
| System degradation/fallback | Decision run cannot complete | Results/processing page | To be confirmed | To be confirmed | Existing applications retained: To be confirmed | To be confirmed | Manual ranking is not desired; fallback To be confirmed |
| Published locked state | Secretary attempts rerun after publication | Results page/banner | “Results are already published and locked.” | View Results | Published results retained | No | Handle corrections outside MVP |

## Scope Boundaries

### In Scope
- One responsive web app for both Student and Secretary.
- Two roles only: Student and Secretary.
- Secretary registers disciplines/courses.
- Secretary defines prerequisites for each discipline.
- Secretary creates specific course offerings/sections with academic period, section code/name, and seat capacity.
- Secretary registers enrollment cycles, maximum 3 cycles.
- Each cycle has its own application window and decision phase.
- Students apply to specific offerings during open cycles.
- Students can apply to multiple offerings in the same cycle.
- Students can have only one active application per specific offering.
- Students can cancel and reapply while the cycle is open; reapply creates a new timestamp.
- Secretary manually preloads completed credits, completed prerequisites, and grade average.
- Missing/incomplete academic data is marked needs Secretary review.
- Decision run is manually triggered by Secretary after application period closes.
- Decision run blocks if unresolved academic data exists.
- Decision processing locks edits until run finishes.
- Automated ranking:
  1. Eligible students only.
  2. Completed credits descending.
  3. Grade average descending.
  4. Earlier submission timestamp.
  5. Student ID final deterministic tie-breaker.
- Allocation is independent per offering.
- Students may be enrolled in multiple offerings in the same cycle.
- Secretary can correct setup/preload data and rerun only before results are published.
- Latest unpublished rerun overwrites previous unpublished result.
- Published results are locked for MVP.
- Students see own final enrolled/rejected result and reason.
- Secretary sees enrolled list, rejected list, remaining seats, and cycle results.
- Secretary-visible audit log inside the product.

### Out of Scope
- Native mobile app.
- University SSO.
- External university system integration.
- Separate Admin role.
- Instructor/professor role.
- Instructor and schedule fields for MVP.
- Manual Secretary override.
- Waitlist.
- Email/SMS notifications.
- Student confirmation/decline.
- Automatic carry-over to next cycle.
- Cross-offering enrollment maximum.
- Student preference ranking.
- Professor approval.
- Schedule conflict detection.
- Rerun/versioning after publication.
- Published result editing.
- Audit export, unless later confirmed.
- Import/export templates, unless later confirmed.

### Open Questions
1. Should MVP account setup use seeded accounts only, email/password, or another approach?
2. What is the expected pilot scale: number of students, offerings, cycles, and applications per cycle?
3. What are valid numeric ranges for completed credits, grade average, credit value, and seat capacity?
4. Should zero-seat offerings be allowed?
5. Should Secretary be able to delete disciplines, offerings, cycles, or student profiles, and under what constraints?
6. Should students see remaining seats and/or rank position?
7. What is the exact responsive navigation pattern for desktop and mobile?
8. Should audit log export be explicitly out of scope or included as simple CSV?

### P0 Open-Item Blocker Table (Required)

| Open Item | Affected P0 Feature | Affected Page/Flow | Risk if Unconfirmed | Blocks Prototype? | Blocks Development? | Default Assumption for Prototype |
|---|---|---|---|---|---|---|
| Login/account setup method | F001 | Entry/login and role access | Authentication scope may expand unexpectedly | Yes | Yes | Use demo role switcher and seeded demo users |
| Responsive navigation mode | F001, all role workbenches | Page navigation | Prototype navigation cannot be finalized | Yes | No | Use desktop top navigation with mobile collapsed menu |
| Student/Secretary default landing pages | F001 | Entry after login/switch | Prototype cannot demonstrate role paths consistently | Yes | No | Student lands on Available Offerings; Secretary lands on Cycle Management Dashboard |
| Permission default policy | F001 | All pages/actions | Unauthorized access behavior may be inconsistent | Yes | Yes | Hide unauthorized nav and show no-permission page on direct URL |
| Pilot dataset scale | F007 | Decision run performance metric | Cannot validate under-5-minute run target | No | Yes | Demo with 3 students, 3 offerings, 1 cycle |
| Numeric validation ranges | F002, F003, F004, F007 | Discipline/offering/student data forms and ranking | Invalid data may enter decision algorithm | Yes | Yes | Use non-negative completed credits, grade average 0–10, positive seat capacity for prototype |
| Zero-seat offering validity | F003, F007 | Offering setup and decision boundary | Boundary behavior unclear | Yes | Yes | Treat seat capacity as positive integer; zero invalid in prototype |
| Delete behavior for manageable objects | F002, F003, F004 | Secretary management pages | Data integrity with applications/results unclear | No | Yes | Hide delete actions in prototype except application cancellation |
| Student visibility of remaining seats/rank | F005, F009 | Student offering/result pages | Could affect transparency expectations | No | No | Show result reason but not rank position; hide remaining seats from student |
| Audit export scope | F010 | Audit Log | Hidden export work may be added | No | Yes | In-product audit view only; no export |
| Decision run failure/timeout behavior | F007 | Run Decision | Recovery behavior unclear for non-happy path | Yes | Yes | Show failed processing state with Retry button in prototype |
| Cycle close/open trigger details | F003, F005, F007 | Cycle lifecycle | Ambiguity between automatic date transition and Secretary action | Yes | Yes | Secretary manually controls opening/closing in prototype while dates are displayed |

## Roles and Permission Matrix (Required)

Default policy for unresolved cells: Assumption / to be confirmed.
- Students can only view their own applications, results, and academic data.
- Secretary can view and manage all MVP setup and operational data.
- Fields with no confirmed visibility rule default to hidden from roles outside the object owner/creator.
- Actions with no confirmed permission default to view-only and no edit/delete.
- Unauthorized navigation is hidden; direct URL access shows a no-permission page.
- Role source: seeded account or email/password account assignment; exact account method To be confirmed.

| Page/Feature/Field/Action | Student | Secretary | Behavior with No Permission |
|---|---|---|---|
| Navigation: Available Offerings | Visible | Hidden by default | Hidden nav; direct access To be confirmed |
| Navigation: My Applications & Results | Visible | Hidden by default | Hidden nav; direct access To be confirmed |
| Navigation: My Academic Data | Visible | Hidden by default | Hidden nav; direct access To be confirmed |
| Navigation: Cycle Management Dashboard | Hidden | Visible | No-permission page |
| Navigation: Disciplines | Hidden | Visible | No-permission page |
| Navigation: Offerings management | Hidden | Visible | No-permission page |
| Navigation: Student Academic Data management | Hidden | Visible | No-permission page |
| Navigation: Results management | Hidden | Visible | No-permission page |
| Navigation: Audit Log | Hidden | Visible | No-permission page |
| Browse available offerings | Allowed for open/relevant offerings | Secretary management view only | No-permission page or hidden action |
| View offering detail | Allowed | Allowed in management context | No-permission page |
| Create/edit discipline | Not allowed | Allowed | Hide button; direct access no-permission |
| Create/edit offering | Not allowed | Allowed | Hide button; direct access no-permission |
| Create/edit cycle | Not allowed | Allowed | Hide button; direct access no-permission |
| View own academic data | Allowed | Can view all students' academic data | Student direct access to other student: no-permission |
| Edit academic data | Not allowed | Allowed | Hide button; direct access no-permission |
| Submit application | Allowed when cycle open | Not allowed as Secretary | Hide/disable action |
| Cancel own application | Allowed while cycle open | To be confirmed; default view-only | Hide/disable action |
| Apply more than once to same offering | Not allowed if active application exists | Not applicable | Error copy shown |
| View own result | Allowed after publication | Can view all results | Student access to other result: no-permission |
| View enrolled/rejected lists | Not allowed globally; own result only | Allowed | No-permission page |
| Run decision | Not allowed | Allowed when cycle closed and data complete | Hide button; direct access no-permission |
| Rerun before publication | Not allowed | Allowed before publication | Hide button; direct access no-permission |
| Publish results | Not allowed | Allowed with completed unpublished run | Hide button; direct access no-permission |
| Rerun after publication | Not allowed | Not allowed in MVP | Locked message |
| View audit log | Not allowed | Allowed | No-permission page |
| Export audit log | Not allowed | To be confirmed; default out of scope | Action hidden |

## Non-functional Requirements

### NFR
- Performance: Decision run should complete in under 5 minutes for the pilot dataset. Pilot scale is To be confirmed.
- Security: Students can only see their own academic data, applications, statuses, and final results. Secretary can see/manage all MVP data. University SSO is out of scope for MVP. Exact login method is To be confirmed.
- Compatibility: One responsive web app for Secretary and students. Secretary mainly uses PC web; students can use mobile or PC browser.
- Accessibility: To be confirmed.
- Reliability: Published results are locked for MVP. Decision processing locks edits. Audit log records result-affecting changes.

### Platform Support and Device Capabilities (Required)

| Item | Description |
|---|---|
| First-release Platform | Responsive web app for both roles. No native mobile app for MVP. |
| Design Baseline | Secretary mainly PC web; students mobile or PC browser. Exact PC minimum resolution and mobile baseline size To be confirmed. |
| Navigation Mode | To be confirmed. Prototype assumption: top navigation/desktop responsive menu, collapsed menu on mobile. |
| System Capabilities | No camera, photo library, location, share, files, notifications, or microphone confirmed for MVP. |
| Permission Requests | No device permission requests confirmed. |
| Safe Area/Keyboard/Back | Mobile browser safe area, keyboard handling, and back behavior To be confirmed. |
| Browser/OS Version | To be confirmed. |
| Responsive Range | To be confirmed; must support PC browser and mobile browser for students. |

## Risks and Assumptions

### Risks
- Account/login scope is unresolved between seeded accounts and email/password.
- Pilot performance target cannot be validated until dataset scale is confirmed.
- Numeric validation ranges are not confirmed, which affects fairness and data quality.
- Cycle opening/closing automation versus Secretary control is not fully specified.
- Decision failure/timeout recovery is not specified because the user initially requested happy path only.
- Delete behavior for setup objects is undefined and could affect data integrity.
- Audit export is not confirmed and may become hidden scope if not explicitly excluded.

### Assumptions
- Prototype uses a role switcher instead of real login.
- Secretary and Student are the only roles.
- Secretary includes all setup and preload permissions.
- Navigation defaults to Student Available Offerings and Secretary Cycle Management Dashboard.
- Unauthorized navigation is hidden; direct access shows no-permission page.
- Manual data entry is used for student academic preload; no import/export is required.
- Published results are final and locked.
- Allocation is independent per offering with no cross-offering cap.
- Rejected students manually reapply in the next cycle; no carry-over.

## Suggested Follow-up Questions

1. Should MVP use pre-seeded accounts only, email/password, or another authentication setup?
2. What pilot scale should the under-5-minute decision run target support?
3. What are the valid ranges for grade average, completed credits, discipline credit value, and seat capacity?
4. Should Secretary manually open/close cycles, should status change automatically by date/time, or both?
5. Should students see remaining seats and rank position, or only final result and reason?
6. Should delete actions be available for disciplines, offerings, cycles, and student academic profiles before applications/results exist?
7. Should audit log export be explicitly out of scope for MVP?
8. What desktop and mobile browser baselines should the responsive web app support?

## Appendix

### Source Note
This PRD is generated from the complete conversation history between the user and PM Agent. Information not explicitly confirmed is marked as To be confirmed.

## Normalization Addendum

This section was added during normalization. Everything above it is the client's PRD v1.0 text, with only IDs inserted (`AC-*` on user-story criteria, `PAGE-*` in the Route Inventory) plus one normalization note. Every "To be confirmed" that blocked a downstream stage was asked and recorded in `.ab/questions.json`; the answers are summarized here and turned into binary acceptance criteria below.

### Resolved Open Items

| Question | Source open item | Decision |
|---|---|---|
| Q-001 | F007 "excludes unresolved data" vs F004 / US006 / EH001 "blocked" | Block the run while any applicant in the cycle has unresolved academic data |
| Q-002 | Open Question 1, login/account setup | Seeded Student and Secretary accounts, email + password sign-in; no self-registration, password reset or account-management UI |
| Q-003 | Cycle open/close trigger | Secretary opens and closes cycles manually; application dates are informational |
| Q-004 | Cycle ↔ offering linkage (`linked_offering_ids`) | A cycle covers every offering of its academic period; cycles 1–3 per period run sequentially; available seats = seat capacity minus seats enrolled by earlier published cycles of the period |
| Q-005 | Open Question 2, pilot scale | Provisional: up to ~1,000 students, ~100 offerings, ~5,000 applications per cycle |
| Q-006 | Design source | None; UI derived from this PRD's page specs, layout and visuals by the implementer |
| Q-007 | Which profiles block Run Decision | Only students with an active application in the cycle; an applicant with no profile counts as unresolved |
| Q-008 | Cycle status after a run completes | Returns to Closed with the run Ready to publish |
| Q-009 | Re-applying to an offering already enrolled in | Blocked |
| Q-010 | Open Question 4, zero-seat offerings | Invalid; capacity is a whole number of 1 or more |
| Q-011 | Open Question 3, numeric ranges | Completed credits whole number ≥ 0; grade average 0–10 with up to 2 decimals; credit value whole number ≥ 1 |
| Q-012 | Discipline code uniqueness, prerequisites | Code unique ignoring case; no self-prerequisite; direct prerequisites only |
| Q-013 | Offering uniqueness | Discipline + academic period + section code unique |
| Q-014 | Open Question 5, delete behavior | No delete actions in MVP (application cancellation only) |
| Q-015 | Open Question 6, student visibility of seats/rank | Hidden from students |
| Q-016 | Open Question 8, audit export | Out of scope for MVP |
| Q-017 | Search/filter on lists | None in MVP; Results show one cycle at a time grouped by offering; lists paginate at 50 rows |
| Q-018 | EH007, decision failure/timeout | Run marked failed, cycle back to Closed, edits unlocked, results unchanged, Secretary may run again; 10-minute limit |
| Q-019 | EH002 feedback | All setup/preload edits locked during processing, with banner |
| Q-020 | Canceled applications in student list | Shown; all cycles; newest first |
| Q-021 | My Academic Data actions | Read-only |
| Q-022 | Discipline/offering status fields | Not in MVP; students see the open cycle's offerings that still have seats |
| Q-023 | Copy marked "Copy To be confirmed" | Draft copy becomes final |
| Q-024 | Publication confirmation | Confirmation dialog before publishing |
| Q-025 | Cancel with unsaved changes | Discard prompt |
| Q-026 | `decision_action_date` | Optional, informational, Secretary-only |
| Q-027 | Secretary cancelling student applications | Not allowed (view only) |
| Q-028 | Open Question 7, navigation | Top navigation on desktop, collapsed menu on mobile; role landing pages as in the Navigation Skeleton |
| Q-029 | Cycle open preconditions | At least one offering in the period; previous cycle of the period published |
| Q-030 | Cycle field editing | Draft/Setup only |
| Q-031 | Audit before/after values | Stored and shown as before → after |
| Q-032 | Sign-in errors | Generic incorrect-credentials message |
| Q-033 | Capacity reduced below enrolled seats | Allowed; available seats floor at 0 |
| Q-034 | Browser/OS baseline | Latest 2 versions of Chrome, Edge, Firefox, Safari; iOS Safari 16+; current Chrome Android; 360–1920 px |
| Q-035 | Accessibility | Labelled fields, keyboard operation, visible focus, adequate contrast; no formal audit |
| Q-036 | No network/offline | Banner with Retry; form inputs kept |

### Assumptions Running as Provisional

- Q-005: pilot scale is a placeholder (~1,000 students, ~100 offerings, ~5,000 applications per cycle). The "decision run under 5 minutes" target is sized against it until the client confirms real numbers.

### Normalized Acceptance Criteria

Binary criteria derived from the resolved questions. Each ends with the question it comes from.

#### Sign-in and access

- AC-036 Given a seeded Student or Secretary account, When the user signs in on Sign In with the correct email and password, Then a Student lands on Available Offerings and a Secretary lands on Cycle Management Dashboard. (Q-002, Q-028)
- AC-037 Given a wrong password or an inactive account, When the user submits Sign In, Then sign-in is refused and the page shows “Email or password is incorrect.” (Q-032)
- AC-038 Given a visitor who is not signed in, When they open any Student or Secretary route, Then they are redirected to Sign In. (Q-032)
- AC-039 Given a signed-in Student, When they open a Secretary route directly, Then the No Permission page shows “You do not have permission to access this page.” with a return-to-home action. (Q-023)
- AC-079 Given a signed-in Student, When any page loads, Then the navigation shows exactly Available Offerings, My Applications & Results and My Academic Data; a Secretary sees exactly Cycle Management Dashboard, Disciplines, Offerings, Student Academic Data, Results and Audit Log. (Q-028)
- AC-080 Given a signed-in user, When they choose Sign out in the header, Then the session ends and Sign In is shown. (Q-028)

#### Field validation

- AC-040 Given a Secretary enters seat capacity 0, When they save the offering, Then saving is blocked with “Seat capacity must be a whole number of 1 or more.”; with capacity 1 the offering saves and shows “Offering saved.” (Q-010, Q-023)
- AC-041 Given a Secretary enters completed credits −1 or 10.5, When they save the academic profile, Then saving is blocked with “Completed credits must be a whole number of 0 or more.” (Q-011)
- AC-042 Given a Secretary enters grade average 10.01 or −0.1, When they save, Then saving is blocked with “Grade average must be between 0 and 10.”; values 0 and 10 save. (Q-011)
- AC-043 Given a Secretary enters credit value 0, When they save the discipline, Then saving is blocked with “Credit value must be a whole number of 1 or more.” (Q-011)
- AC-044 Given discipline code `CS201` exists, When a Secretary saves another discipline with code `cs201`, Then saving is blocked with “A discipline with this code already exists.” (Q-012)
- AC-045 Given a Secretary edits a discipline, When they add that same discipline to its own prerequisite list and save, Then saving is blocked with “A discipline cannot be its own prerequisite.” (Q-012)
- AC-046 Given an offering for the same discipline, academic period and section code exists, When a Secretary saves a duplicate, Then saving is blocked with “An offering with this discipline, period, and section already exists.” (Q-013)
- AC-052 Given cycle 1 already exists for academic period 2026 Spring, When a Secretary saves another cycle 1 for 2026 Spring, Then saving is blocked with “This cycle number is already used for this academic period.” (Q-004)
- AC-068 Given a Secretary has unsaved changes on an edit form, When they click Cancel, Then “Discard unsaved changes?” is shown with Discard and Keep editing; Discard returns to the parent page without saving. (Q-025)
- AC-078 Given valid input, When a Secretary saves an offering, a cycle or student academic data, Then the page shows “Offering saved.”, “Cycle saved.” or “Student academic data saved.” respectively. (Q-023)

#### Cycle lifecycle

- AC-047 Given a Draft/Setup cycle whose period has at least one offering and, for cycle 2 or 3, whose previous cycle is Results Published, When the Secretary clicks Open applications, Then the cycle status becomes Open for Applications and the dashboard shows “Open”. (Q-003, Q-029)
- AC-048 Given a Draft/Setup cycle whose period has no offerings, When the Secretary clicks Open applications, Then the cycle stays Draft/Setup and shows “Add at least one offering for this period before opening the cycle.” (Q-029)
- AC-049 Given cycle 1 of a period is not Results Published, When the Secretary tries to open cycle 2 of that period, Then the cycle stays Draft/Setup and shows “The previous cycle must publish results before this cycle can open.” (Q-029)
- AC-050 Given an Open for Applications cycle, When the Secretary clicks Close applications, Then the cycle becomes Closed and the student's submitted applications in it show “Pending decision”. (Q-003)
- AC-051 Given a cycle still Open for Applications after its `application_end_at`, When a student applies, Then the application is accepted; Given a Draft/Setup cycle whose dates include today, When a student applies, Then it is blocked with “Applications are not open for this cycle.” (Q-003)
- AC-069 Given a cycle is no longer Draft/Setup, When the Secretary opens Cycle Detail, Then cycle number, academic period and dates are read-only and only the actions allowed by the current status are shown. (Q-030)

#### Seats, offerings and applications

- AC-053 Given offering O201A has seat capacity 2 and cycle 1 of its period published 2 enrolled students, When cycle 2 runs, Then no student is enrolled in O201A in cycle 2 and all its cycle-2 applicants are rejected with the no seats/rank too low reason; with 1 enrolled in cycle 1, at most 1 is enrolled in cycle 2. (Q-004)
- AC-054 Given an Open cycle where an offering has 0 available seats for that cycle, When a student opens Available Offerings, Then that offering is not listed. (Q-022)
- AC-055 Given a student was enrolled in an offering by a published earlier cycle, When they apply to the same offering in a later cycle, Then no application is created and the page shows “You are already enrolled in this offering.” (Q-009)
- AC-064 Given any student page, When it loads, Then neither remaining seats nor rank position is shown. (Q-015)
- AC-065 Given a student has a canceled application in cycle 1 and a submitted one in cycle 2, When they open My Applications & Results, Then both are listed newest first, the canceled one with status Canceled. (Q-020)
- AC-066 Given a student opens My Academic Data, When the page loads, Then it has no edit controls; if their profile needs review it shows “Needs Secretary review.” (Q-021)
- AC-071 Given a Secretary views a student's application, When the view loads, Then no Cancel action is offered. (Q-027)
- AC-072 Given a student cancels a submitted application in an Open cycle, When the cancel succeeds, Then the status shows Canceled and a toast shows “Application canceled.” (Q-023)
- AC-073 Given an offering's seat capacity is reduced below the seats enrolled by earlier published cycles, When the Secretary saves, Then the save succeeds, published results are unchanged, and the offering's available seats for later cycles are 0. (Q-033)

#### Decision run and publication

- AC-056 Given a Closed cycle where a student with no application in it has `needs_secretary_review` data and every applicant's data is complete, When the Secretary clicks Run Decision, Then the run starts; Given an applicant with no academic profile, Then the run is blocked with “Resolve all student academic data before running the decision.” (Q-001, Q-007)
- AC-057 Given a decision run completes, When the Secretary opens Results, Then the cycle status is Closed, the run shows “Ready to publish”, and the page lists enrolled and rejected applicants per offering with reasons, rank position and remaining seats, while students still see “Pending decision”. (Q-008)
- AC-058 Given a decision run errors or has not completed within 10 minutes, When processing stops, Then the run is marked Failed, the page shows “Decision run failed. No results were changed. Run the decision again.”, the cycle returns to Closed, edits are unlocked, any earlier unpublished results remain, and Run Decision is available again. (Q-018)
- AC-059 Given a decision run is processing, When the Secretary opens any discipline, offering, cycle or academic profile edit page, Then the fields are disabled and the page shows “Editing is locked while decision processing is in progress.” (Q-019)
- AC-060 Given a completed unpublished run, When the Secretary clicks Publish Results, Then “Publish results for this cycle? Published results are final and cannot be changed.” is shown; Cancel leaves results unpublished; Publish sets the cycle to Results Published and shows “Results published and locked.” (Q-023, Q-024)
- AC-061 Given an applicant whose completed disciplines do not include every direct prerequisite of the offering's discipline, When the decision runs, Then that applicant is rejected with the prerequisite not completed reason regardless of credits or grade average. (Q-012)

#### Lists, audit and errors

- AC-062 Given a Secretary opens Audit Log, When the page loads, Then no export action is shown. (Q-016)
- AC-063 Given a Secretary changes an offering's seat capacity from 2 to 3, When they open Audit Log, Then the newest entry shows action seat capacity changed, the actor, the offering and “2 → 3”. (Q-031)
- AC-067 Given a Secretary views disciplines, offerings, cycles or academic profiles, When any list or detail page loads, Then no delete action is shown. (Q-014)
- AC-070 Given the network request for a page or form fails, When the error occurs, Then a banner shows “Connection problem. Check your network and try again.” with Retry, and form inputs are kept. (Q-036)
- AC-074 Given a list has more than 50 records, When it loads, Then it shows 50 rows per page with pagination controls. (Q-017)
- AC-075 Given a student has no applications, When they open My Applications & Results, Then the page shows “You have not applied to any offerings yet.” with a Browse Available Offerings action that opens Available Offerings. (source: Exceptions table)
- AC-076 Given there are no cycles, When the Secretary opens Cycle Management Dashboard, Then the page shows “No cycles yet. Create a cycle to start enrollment setup.” with a Create Cycle action. (source: Cycle and Decision Lifecycle)
- AC-077 Given no audit entries exist, When the Secretary opens Audit Log, Then the page shows an empty state reading “No changes recorded.” (source: Secretary Page Map)
