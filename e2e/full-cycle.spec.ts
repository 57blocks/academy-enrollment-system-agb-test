import { BRUNO, SECRETARY, expect, expectToast, listAll, localDateTime, selectByText, signIn, test, uid } from "./fixtures";

test("AT-085 full cycle through the UI, own data: discipline + offering (“Offering saved.”), capacity 1 → 2, cycle created and opened, a student's profile completed; the student applies, cancels and re-applies; Secretary closes, runs the decision, sees enrolled rows with rank, publishes; the student sees Enrolled; Audit Log shows the capacity change “1 → 2”, the cancel and the publication", async ({ page, apiAs }) => {
  test.setTimeout(240_000);
  const tag = uid();
  const code = `FC${tag}`.toUpperCase();
  const period = `E2E ${tag}`;

  // --- Secretary: catalog setup ---------------------------------------------------------------------------
  await signIn(page, SECRETARY);
  await page.goto("/secretary/disciplines/new");
  await page.getByTestId("discipline-detail-edit-code-input").fill(code);
  await page.getByTestId("discipline-detail-edit-name-input").fill("Full Cycle Course");
  await page.getByTestId("discipline-detail-edit-credit-value-input").fill("3");
  await page.getByTestId("discipline-detail-edit-save-btn").click();
  await expectToast(page, "Discipline saved.");

  await page.goto("/secretary/offerings/new");
  await selectByText(page, "offering-detail-edit-discipline-select", code);
  await page.getByTestId("offering-detail-edit-academic-period-input").fill(period);
  await page.getByTestId("offering-detail-edit-section-code-input").fill("A");
  await page.getByTestId("offering-detail-edit-seat-capacity-input").fill("1");
  await page.getByTestId("offering-detail-edit-save-btn").click();
  await expectToast(page, "Offering saved.");

  const sec = await apiAs(SECRETARY);
  const offering = (await listAll(sec, `/api/offerings?academicPeriod=${encodeURIComponent(period)}`))[0];
  expect(offering, "the offering was stored").toBeTruthy();

  await page.goto(`/secretary/offerings/${offering.id}`);
  await page.getByTestId("offering-detail-edit-seat-capacity-input").fill("2");
  await page.getByTestId("offering-detail-edit-save-btn").click();
  await expectToast(page, "Offering saved.");

  // --- Secretary: cycle ---------------------------------------------------------------------------------------
  await page.goto("/secretary/cycles/new");
  await page.getByTestId("cycle-detail-cycle-number-input").fill("1");
  await page.getByTestId("cycle-detail-academic-period-input").fill(period);
  await page.getByTestId("cycle-detail-application-start-input").fill(localDateTime(1));
  await page.getByTestId("cycle-detail-application-end-input").fill(localDateTime(20));
  await page.getByTestId("cycle-detail-save-btn").click();
  await expectToast(page, "Cycle saved.");
  const cycle = (await listAll(sec, "/api/cycles")).find((c) => c.academicPeriod === period && c.cycleNumber === 1);
  expect(cycle, "the cycle was stored").toBeTruthy();
  await page.goto(`/secretary/cycles/${cycle.id}`);
  await page.getByTestId("cycle-detail-open-applications-btn").click();
  await expect(page.getByTestId("cycle-detail-status")).toContainText("Open for Applications");

  // --- Secretary: complete the student's academic profile ------------------------------------------------------
  await page.goto("/secretary/students/S002");
  await page.getByTestId("student-academic-detail-edit-completed-credits-input").fill("95");
  await page.getByTestId("student-academic-detail-edit-grade-average-input").fill("8.5");
  await page.getByTestId("student-academic-detail-edit-save-btn").click();
  await expectToast(page, "Student academic data saved.");
  await expect(page.getByTestId("student-academic-detail-edit-review-status")).toContainText("Complete");

  // --- Student: apply, cancel, re-apply ------------------------------------------------------------------------
  await signIn(page, BRUNO);
  await page.goto(`/student/offerings/${offering.id}`);
  await page.getByTestId("offering-detail-apply-btn").click();
  await expect(page.getByTestId("application-confirmation-status-status")).toContainText("Submitted");
  await page.getByTestId("application-confirmation-status-cancel-application-btn").click();
  await expectToast(page, "Application canceled.");
  await expect(page.getByTestId("application-confirmation-status-status")).toContainText("Canceled");
  await page.goto(`/student/offerings/${offering.id}`);
  await page.getByTestId("offering-detail-apply-btn").click();
  await expect(page.getByTestId("application-confirmation-status-status")).toContainText("Submitted");

  await page.goto("/student/applications");
  const mine = page.getByTestId("applications-row").filter({ hasText: code });
  await expect(mine).toHaveCount(2);
  await expect(mine.nth(0)).toContainText("Submitted"); // newest first
  await expect(mine.nth(1)).toContainText("Canceled");

  // --- Secretary: close, run, review, publish ----------------------------------------------------------------
  await signIn(page, SECRETARY);
  await page.goto(`/secretary/cycles/${cycle.id}`);
  await page.getByTestId("cycle-detail-close-applications-btn").click();
  await expect(page.getByTestId("cycle-detail-status")).toContainText("Closed");
  await page.getByTestId("cycle-detail-run-decision-btn").click();
  await expect(page).toHaveURL(/\/secretary\/results/);
  await expect(page.getByTestId("results-run-status")).toContainText("Ready to publish", { timeout: 60_000 });
  const block = page.getByTestId("results-offering").filter({ hasText: code });
  await expect(block.getByTestId("results-enrolled-row")).toHaveCount(1);
  await expect(block.getByTestId("results-enrolled-row")).toContainText("1"); // rank position
  await page.getByTestId("results-publish-results-btn").click();
  await page.getByTestId("results-publish-confirmation-modal").getByRole("button", { name: "Publish", exact: true }).click();
  await expectToast(page, "Results published and locked.");

  // --- Student sees the result ---------------------------------------------------------------------------------
  await signIn(page, BRUNO);
  await page.goto("/student/applications");
  await expect(page.getByTestId("applications-row").filter({ hasText: code }).filter({ hasText: "Enrolled" })).toHaveCount(1);

  // --- Audit log -------------------------------------------------------------------------------------------------
  await signIn(page, SECRETARY);
  await page.goto("/secretary/audit-log");
  const rows = page.getByTestId("audit-log-row");
  await expect(rows.filter({ hasText: "1 → 2" })).toHaveCount(1);
  await expect(rows.filter({ hasText: /cancel/i }).first()).toBeVisible();
  await expect(rows.filter({ hasText: /publish/i }).first()).toBeVisible();
});
