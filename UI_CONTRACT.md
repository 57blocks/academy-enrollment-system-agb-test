# UI Contract

> Anchors are derived from the page specs in .ab/prd.json; this project has no design source (Q-006).
> Names follow the derivation rules (route short name + control name + type suffix). They are already a commitment: add new anchors, never rename or remove.
> Anchors absent when the page first renders end with `[when: …]`.

## Shared shell (all signed-in pages)

- `app-header` — header bar; consumed by AC-079 navigation checks
- `app-nav` — role navigation list (Student: Available Offerings, My Applications & Results, My Academic Data; Secretary: Cycle Management Dashboard, Disciplines, Offerings, Student Academic Data, Results, Audit Log); AC-079
- `app-user-name` — current user's name in the header; AC-079
- `app-sign-out-btn` — Sign out button; AC-080
- `app-mobile-menu-btn` — collapsed-menu toggle on narrow screens; Q-028 [when: viewport narrower than the desktop breakpoint]
- `app-toast` — save/cancel feedback toast; AC-072, AC-078 [when: after a successful save or cancel]
- `app-network-error` — network error banner “Connection problem. Check your network and try again.” with Retry; AC-070 [when: when a request fails for network reasons]
- `app-network-retry-btn` — Retry button inside the network banner; AC-070 [when: when the network banner is shown]
- `app-edit-lock-banner` — banner “Editing is locked while decision processing is in progress.”; AC-059 [when: while a decision run is processing]
- `app-pagination` — pagination controls under any list longer than 50 rows; AC-074 [when: when a list has more than 50 records]
- `app-discard-modal` — “Discard unsaved changes?” dialog with Discard / Keep editing; AC-068 [when: when leaving an edit form with unsaved changes]
- `app-discard-confirm-btn` — Discard button in the discard dialog; AC-068 [when: when the discard dialog is open]

## PAGE-001 Sign In (/sign-in)

- `sign-in-email-input` — Email input; enter account email
- `sign-in-password-input` — Password input; enter password
- `sign-in-sign-in-btn` — Sign in button; Student → Available Offerings /student/offerings; Secretary → Cycle Management Dashboard /secretary/cycles; on failure shows “Email or password is incorrect.”
- `sign-in-error` — error message area; AC-037 [when: after a failed sign-in]

## PAGE-002 Available Offerings (/student/offerings)

- `available-offerings-offering-row-link` — Offering row link; open Offering Detail /student/offerings/:offeringId
- `available-offerings-view-my-applications-link` — View my applications link; open My Applications & Results /student/applications
- `available-offerings-loading` — loading state container [when: while data loads]
- `available-offerings-empty` — empty state container [when: when there are no records]
- `available-offerings-error` — error state container [when: when the request fails]
- `available-offerings-cycle-status` — current cycle status text; AC-015
- `available-offerings-apply-link` — Apply link on an eligible offering not yet applied to [when: offering open and eligible]
- `available-offerings-eligibility` — eligibility or enrolled summary per row
- `available-offerings-row` — one offering row (repeated); AC-054, AC-064 [when: when at least one offering is listed]

## PAGE-003 Offering Detail (/student/offerings/:offeringId)

- `offering-detail-apply-btn` — Apply button; submit application, then open Application Confirmation/Status /student/applications/:applicationId; errors shown inline
- `offering-detail-back-link` — Back link; return to Available Offerings /student/offerings
- `offering-detail-loading` — loading state container [when: while data loads]
- `offering-detail-empty` — empty state container [when: when there are no records]
- `offering-detail-error` — inline apply error (duplicate / not open / already enrolled); AC-013, AC-014, AC-055 [when: when applying fails]
- `offering-detail-prerequisites` — prerequisite list; AC-012
- `offering-detail-unavailable` — status shown instead of Apply when the offering is unavailable [when: when the cycle is not open or the student already applied]

## PAGE-004 Application Confirmation/Status (/student/applications/:applicationId)

- `application-confirmation-status-cancel-application-btn` — Cancel Application button; mark application canceled, toast “Application canceled.”
- `application-confirmation-status-back-to-my-applications-link` — Back to My Applications link; open My Applications & Results /student/applications
- `application-confirmation-status-browse-offerings-link` — Browse offerings link; open Available Offerings /student/offerings
- `application-confirmation-status-loading` — loading state container [when: while data loads]
- `application-confirmation-status-empty` — empty state container [when: when there are no records]
- `application-confirmation-status-error` — cancel error “Applications are not open for this cycle.”; AC-018 [when: when cancelling fails]
- `application-confirmation-status-timestamp` — submission timestamp; AC-012, AC-017
- `application-confirmation-status-status` — status badge (Submitted / Canceled / Pending decision / Enrolled / Rejected); AC-016, AC-029
- `application-confirmation-status-reason` — result reason text; AC-030, AC-031 [when: when results are published]

## PAGE-005 My Applications & Results (/student/applications)

- `applications-application-row-link` — Application row link; open Application Confirmation/Status /student/applications/:applicationId
- `applications-browse-available-offerings-link` — Browse Available Offerings link; open Available Offerings /student/offerings
- `applications-pagination-btn` — Pagination button; show next/previous 50 applications in place
- `applications-loading` — loading state container [when: while data loads]
- `applications-empty` — empty state container [when: when there are no records]
- `applications-error` — error state container [when: when the request fails]
- `applications-row` — one application row (repeated); AC-065, AC-050 [when: when the student has applications]

## PAGE-006 My Academic Data (/student/academic-data)

- `academic-data-loading` — loading state container [when: while data loads]
- `academic-data-empty` — empty state container [when: when there are no records]
- `academic-data-error` — error state container [when: when the request fails]
- `academic-data-completed-credits` — completed credits; AC-010
- `academic-data-grade-average` — grade average; AC-010
- `academic-data-completed-disciplines` — completed disciplines; AC-010
- `academic-data-review-status` — review status (“Needs Secretary review.” when incomplete); AC-066

## PAGE-007 Cycle Management Dashboard (/secretary/cycles)

- `cycles-create-cycle-btn` — Create Cycle button; open Cycle Detail /secretary/cycles/new
- `cycles-cycle-row-link` — Cycle row link; open Cycle Detail /secretary/cycles/:cycleId
- `cycles-unresolved-data-indicator-link` — Unresolved data indicator link; open Student Academic Data /secretary/students
- `cycles-pagination-btn` — Pagination button; show next/previous 50 cycles in place
- `cycles-loading` — loading state container [when: while data loads]
- `cycles-empty` — empty state container [when: when there are no records]
- `cycles-error` — error state container [when: when the request fails]
- `cycles-row` — one cycle row with status text (repeated); AC-047
- `cycles-action-error` — message when a row action is refused [when: a row action fails]
- `cycles-row-action-btn` — next-action button on a row (Open applications / Close applications / Run Decision / Publish Results)
- `cycles-unresolved-indicator` — unresolved academic data indicator for a closed cycle; AC-056 [when: when a closed cycle has applicants with unresolved data]

## PAGE-008 Cycle Detail (/secretary/cycles/:cycleId)

- `cycle-detail-save-btn` — Save button; save cycle, toast “Cycle saved.”
- `cycle-detail-open-applications-btn` — Open applications button; cycle → Open for Applications
- `cycle-detail-close-applications-btn` — Close applications button; cycle → Closed
- `cycle-detail-run-decision-btn` — Run Decision button; start decision run, then open Results /secretary/results
- `cycle-detail-view-results-link` — View results link; open Results /secretary/results
- `cycle-detail-back-link` — Back link; return to Cycle Management Dashboard /secretary/cycles
- `cycle-detail-cycle-number-input` — Cycle number input; set cycle number 1–3
- `cycle-detail-academic-period-input` — Academic period input; set academic period
- `cycle-detail-application-start-input` — Application start input; set application_start_at
- `cycle-detail-application-end-input` — Application end input; set application_end_at
- `cycle-detail-decision-action-date-input` — Decision action date input; set optional decision_action_date
- `cycle-detail-loading` — loading state container [when: while data loads]
- `cycle-detail-empty` — empty state container [when: when there are no records]
- `cycle-detail-error` — blocker / validation message; AC-007, AC-021, AC-048, AC-049, AC-052 [when: when an action is refused]
- `cycle-detail-status` — cycle status text; AC-047, AC-050
- `cycle-detail-processing` — Decision Processing indicator; AC-020 [when: while a run is processing]
- `cycle-detail-publish-results-btn` — Publish Results button; opens the publish confirmation [when: closed cycle with unpublished results]
- `cycle-detail-publish-confirmation-modal` — publish confirmation dialog [when: after the triggering action]
- `cycle-detail-offerings` — offerings of the cycle's academic period; list
- `cycle-detail-offerings-empty` — empty state “No offerings for this period yet.” [when: no offerings]
- `cycle-detail-offering-row` — one offering (repeated) [when: offerings exist]
- `cycle-detail-applications-empty` — “No applications yet.” [when: no applications]
- `cycle-detail-application-row` — one application (repeated) [when: applications exist]
- `cycle-detail-applications-pagination-btn` — pagination under the applications list [when: more than 50 applications]
- `cycle-detail-run-status` — decision state of the cycle's run (Ready to publish / Failed / Published) [when: cycle is not Draft/Open]
- `cycle-detail-run-failed` — failure banner “Decision run failed. No results were changed. Run the decision again.”; AC-058 [when: when the latest run failed]

## PAGE-009 Disciplines (/secretary/disciplines)

- `disciplines-create-discipline-btn` — Create Discipline button; open Discipline Detail/Edit /secretary/disciplines/new
- `disciplines-discipline-row-link` — Discipline row link; open Discipline Detail/Edit /secretary/disciplines/:disciplineId
- `disciplines-pagination-btn` — Pagination button; show next/previous 50 disciplines in place
- `disciplines-loading` — loading state container [when: while data loads]
- `disciplines-empty` — empty state container [when: when there are no records]
- `disciplines-error` — error state container [when: when the request fails]
- `disciplines-row` — one discipline row (repeated); AC-004 [when: when disciplines exist]

## PAGE-010 Discipline Detail/Edit (/secretary/disciplines/:disciplineId)

- `discipline-detail-edit-prerequisites-select` — Prerequisites select; choose prerequisite disciplines
- `discipline-detail-edit-save-btn` — Save button; save, toast “Discipline saved.”
- `discipline-detail-edit-cancel-btn` — Cancel button; discard prompt if dirty, return to Disciplines /secretary/disciplines
- `discipline-detail-edit-code-input` — Code input; set discipline code
- `discipline-detail-edit-name-input` — Name input; set discipline name
- `discipline-detail-edit-credit-value-input` — Credit value input; set credit value
- `discipline-detail-edit-loading` — loading state container [when: while data loads]
- `discipline-detail-edit-empty` — empty state container [when: when there are no records]
- `discipline-detail-edit-error` — field validation message; AC-002, AC-043, AC-044, AC-045 [when: when saving fails validation]

## PAGE-011 Offerings (/secretary/offerings)

- `offerings-create-offering-btn` — Create Offering button; open Offering Detail/Edit /secretary/offerings/new
- `offerings-offering-row-link` — Offering row link; open Offering Detail/Edit /secretary/offerings/:offeringId
- `offerings-pagination-btn` — Pagination button; show next/previous 50 offerings in place
- `offerings-loading` — loading state container [when: while data loads]
- `offerings-empty` — empty state container [when: when there are no records]
- `offerings-error` — error state container [when: when the request fails]
- `offerings-row` — one offering row (repeated) [when: when offerings exist]

## PAGE-012 Offering Detail/Edit (/secretary/offerings/:offeringId)

- `offering-detail-edit-discipline-select` — Discipline select; set offering discipline
- `offering-detail-edit-save-btn` — Save button; save, toast “Offering saved.”
- `offering-detail-edit-cancel-btn` — Cancel button; return to Offerings /secretary/offerings
- `offering-detail-edit-view-results-link` — View results link; open Results /secretary/results
- `offering-detail-edit-academic-period-input` — Academic period input; set academic period
- `offering-detail-edit-section-code-input` — Section code input; set section code
- `offering-detail-edit-seat-capacity-input` — Seat capacity input; set seat capacity
- `offering-detail-edit-loading` — loading state container [when: while data loads]
- `offering-detail-edit-empty` — empty state container [when: when there are no records]
- `offering-detail-edit-error` — field validation message; AC-040, AC-046 [when: when saving fails validation]

## PAGE-013 Student Academic Data (/secretary/students)

- `students-student-row-link` — Student row link; open Student Academic Detail/Edit /secretary/students/:studentId
- `students-pagination-btn` — Pagination button; show next/previous 50 students in place
- `students-loading` — loading state container [when: while data loads]
- `students-empty` — empty state container [when: when there are no records]
- `students-error` — error state container [when: when the request fails]
- `students-row` — one student row with review status (repeated); AC-074 [when: when students exist]

## PAGE-014 Student Academic Detail/Edit (/secretary/students/:studentId)

- `student-academic-detail-edit-completed-disciplines-select` — Completed disciplines select; choose completed disciplines
- `student-academic-detail-edit-save-btn` — Save button; save, toast “Student academic data saved.”
- `student-academic-detail-edit-cancel-btn` — Cancel button; return to Student Academic Data /secretary/students
- `student-academic-detail-edit-completed-credits-input` — Completed credits input; set completed credits
- `student-academic-detail-edit-grade-average-input` — Grade average input; set grade average
- `student-academic-detail-edit-loading` — loading state container [when: while data loads]
- `student-academic-detail-edit-empty` — empty state container [when: when there are no records]
- `student-academic-detail-edit-error` — field validation message; AC-041, AC-042 [when: when saving fails validation]
- `student-academic-detail-edit-review-status` — review status text; AC-008, AC-009

## PAGE-015 Results (/secretary/results)

- `results-cycle-selector-select` — Cycle selector select; show results of selected cycle in place
- `results-rerun-decision-btn` — Rerun Decision button; start new run, previous unpublished overwritten
- `results-publish-results-btn` — Publish Results button; open publish confirmation modal
- `results-publish-confirmation-modal` — Publish confirmation modal; publish and lock, “Results published and locked.” [when: after the triggering action]
- `results-cycle-link-link` — Cycle link link; open Cycle Detail /secretary/cycles/:cycleId
- `results-audit-log-link` — Audit Log link; open Audit Log /secretary/audit-log
- `results-run-decision-btn` — Run Decision button; start the first decision run of a Closed cycle; processing state shown in place
- `results-loading` — loading state container [when: while data loads]
- `results-empty` — empty state container [when: when there are no records]
- `results-error` — blocker message (“Results are already published and locked.” etc.); AC-026 [when: when an action is refused]
- `results-counts` — enrolled and rejected totals [when: a run finished]
- `results-run-status` — run status (Processing / Ready to publish / Failed / Published); AC-057
- `results-offering` — one offering block with enrolled and rejected lists and remaining seats (repeated); AC-022, AC-023, AC-053, AC-057, AC-061 [when: when a completed run exists]
- `results-enrolled-row` — one enrolled applicant row with rank (repeated); AC-022, AC-023 [when: when a completed run exists]
- `results-rejected-row` — one rejected applicant row with reason (repeated); AC-061 [when: when a completed run has rejections]

## PAGE-016 Audit Log (/secretary/audit-log)

- `audit-log-pagination-btn` — Pagination button; show next/previous 50 entries in place
- `audit-log-loading` — loading state container [when: while data loads]
- `audit-log-empty` — empty state container [when: when there are no records]
- `audit-log-error` — error state container [when: when the request fails]
- `audit-log-row` — one audit entry with timestamp, actor, action, object, summary (repeated); AC-033, AC-063 [when: when entries exist]

## PAGE-017 No Permission (/no-permission)

- `no-permission-return-to-home-link` — Return to home link; open the role's landing page: Available Offerings /student/offerings or Cycle Management Dashboard /secretary/cycles
- `no-permission-message` — “You do not have permission to access this page.”; AC-039


## Copy catalogue (verbatim, shown in the anchors above)

User-facing messages quoted by acceptance criteria; implementations render them word for word (INV-006):

- “Enter a discipline code.”
- “Cycle number must be 1, 2, or 3.”
- “Application end must be after application start.”
- “You already have an active application for this offering.”
- “Resolve all student academic data before running the decision.”
- “Decision processing is already in progress.”
- “Seat capacity must be a whole number of 1 or more.”
- “Completed credits must be a whole number of 0 or more.”
- “Grade average must be between 0 and 10.”
- “Credit value must be a whole number of 1 or more.”
- “A discipline with this code already exists.”
- “A discipline cannot be its own prerequisite.”
- “An offering with this discipline, period, and section already exists.”
- “This cycle number is already used for this academic period.”
- “Add at least one offering for this period before opening the cycle.”
- “The previous cycle must publish results before this cycle can open.”
- “You are already enrolled in this offering.”
- “Publish results for this cycle? Published results are final and cannot be changed.”
- “2 → 3”
- “You have not applied to any offerings yet.”
- “No cycles yet. Create a cycle to start enrollment setup.”
- “No changes recorded.”

## Not built in this release

- Delete actions on disciplines, offerings, cycles and academic profiles — not in MVP (Q-014).
- Audit log export — out of scope (Q-016).
- Remaining seats and rank on student pages — hidden (Q-015).
- Demo role switcher — prototype-only demo helper, replaced by Sign In (Q-002).
