import { ANA, BRUNO, SECRETARY, expect, page1, signIn, stubApi, test, uid } from "./fixtures";

const cycle = (status: string) => ({
  id: "c-mock-1", cycleNumber: 1, academicPeriod: "2026 Mock", applicationStartAt: "2026-01-01T00:00:00Z",
  applicationEndAt: "2026-02-01T00:00:00Z", decisionActionDate: null, status,
});
const offeringBody = {
  id: "o-mock-1", disciplineId: "d-1", disciplineCode: "CS201", disciplineName: "Data Structures", academicPeriod: "2026 Mock", sectionCode: "A", seatCapacity: 2,
};
const run = (status: string) => ({ id: "r-mock-1", cycleId: "c-mock-1", status, startedAt: "2026-02-02T10:00:00Z", completedAt: "2026-02-02T10:00:03Z", failureMessage: null });

test.describe("edit lock and results (rendering)", () => {
  test("AT-041 offering edit page while the API reports a processing run → app-edit-lock-banner “Editing is locked while decision processing is in progress.” and inputs disabled", async ({ page }) => {
    await stubApi(page, "secretary", {
      "GET /api/offerings/o-mock-1": offeringBody,
      "GET /api/cycles": page1([cycle("decision_processing")]),
      "GET /api/cycles/c-mock-1": cycle("decision_processing"),
      "GET /api/disciplines": page1([{ id: "d-1", code: "CS201", name: "Data Structures", creditValue: 4, prerequisiteCount: 1 }]),
      "GET /api/decision-runs/r-mock-1": run("processing"),
    });
    await page.goto("/secretary/offerings/o-mock-1");
    await expect(page.getByTestId("app-edit-lock-banner")).toContainText("Editing is locked while decision processing is in progress.");
    await expect(page.getByTestId("offering-detail-edit-seat-capacity-input")).toBeDisabled();
    await expect(page.getByTestId("offering-detail-edit-section-code-input")).toBeDisabled();
    await expect(page.getByTestId("offering-detail-edit-academic-period-input")).toBeDisabled();
    await expect(page.getByTestId("offering-detail-edit-save-btn")).toBeDisabled();
  });

  test("AT-052 Secretary Results page rows offer no cancel action for applications", async ({ page }) => {
    const results = {
      cycleId: "c-mock-1", cycleStatus: "closed", latestRun: run("completed_unpublished"),
      offerings: [{
        offeringId: "o-mock-1", disciplineCode: "CS201", sectionCode: "A", seatCapacity: 2, availableSeats: 2, remainingSeats: 1,
        enrolled: [{ applicationId: "a1", studentId: "S001", name: "Ana Costa", rankPosition: 1, completedCredits: 110, gradeAverage: 8.4, submittedAt: "2026-02-01T10:00:00Z" }],
        rejected: [{ applicationId: "a2", studentId: "S002", name: "Bruno Lima", rankPosition: 2, reason: "no_seats_rank_too_low" }],
      }],
    };
    await stubApi(page, "secretary", {
      "GET /api/cycles": page1([cycle("closed")]),
      "GET /api/cycles/c-mock-1": cycle("closed"),
      "GET /api/cycles/c-mock-1/results": results,
      "GET /api/decision-runs/r-mock-1": run("completed_unpublished"),
    });
    await page.goto("/secretary/results");
    await expect(page.getByTestId("results-enrolled-row")).toHaveCount(1);
    await expect(page.getByTestId("results-rejected-row")).toHaveCount(1);
    await expect(page.getByRole("button", { name: /cancel/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /cancel/i })).toHaveCount(0);
    await expect(page.locator('[data-testid*="cancel"]')).toHaveCount(0);
    await expect(page.getByTestId("results-run-status")).toContainText("Ready to publish");
  });
});

test.describe("publication (real backend, own data)", () => {
  test("AT-046 Results page: results-publish-results-btn shows “Publish results for this cycle? Published results are final and cannot be changed.”; Cancel leaves Ready to publish; Publish shows “Results published and locked.” and the cycle reads Results Published", async ({ page, apiAs }) => {
    const sec = await apiAs(SECRETARY);
    const ana = await apiAs(ANA);
    const bruno = await apiAs(BRUNO);
    const period = `E2E ${uid()}`;
    const post = async (api: typeof sec, url: string, data?: unknown) => {
      const res = await api.post(url, data === undefined ? {} : { data });
      expect(res.ok(), `${url}: ${res.status()} ${await res.text()}`).toBe(true);
      return res.json();
    };
    const discipline = await post(sec, "/api/disciplines", { code: `E${uid()}`.toUpperCase(), name: "E2E Publish", creditValue: 3, prerequisiteIds: [] });
    const offering = await post(sec, "/api/offerings", { disciplineId: discipline.id, academicPeriod: period, sectionCode: "A", seatCapacity: 1 });
    const cycle = await post(sec, "/api/cycles", {
      cycleNumber: 1, academicPeriod: period,
      applicationStartAt: new Date(Date.now() + 60_000).toISOString(), applicationEndAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
    const patch = async (status: string) => expect((await sec.patch(`/api/cycles/${cycle.id}/status`, { data: { status } })).ok()).toBe(true);
    await patch("open_for_applications");
    await post(ana, "/api/student/applications", { offeringId: offering.id });
    await post(bruno, "/api/student/applications", { offeringId: offering.id });
    await patch("closed");
    const started = await post(sec, `/api/cycles/${cycle.id}/decision-runs`);
    await expect.poll(async () => (await (await sec.get(`/api/decision-runs/${started.id}`)).json()).status, { timeout: 30_000 }).toBe("completed_unpublished");

    await signIn(page, SECRETARY);
    await page.goto("/secretary/results");
    await page.getByTestId("results-cycle-selector-select").selectOption(cycle.id); // option value = cycle id
    await expect(page.getByTestId("results-run-status")).toContainText("Ready to publish");

    await page.getByTestId("results-publish-results-btn").click();
    const modal = page.getByTestId("results-publish-confirmation-modal");
    await expect(modal).toContainText("Publish results for this cycle? Published results are final and cannot be changed.");
    await modal.getByRole("button", { name: "Cancel" }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByTestId("results-run-status")).toContainText("Ready to publish");

    await page.getByTestId("results-publish-results-btn").click();
    await modal.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByTestId("app-toast")).toContainText("Results published and locked.");
    await expect(page.getByTestId("results-run-status")).toContainText("Published");
    await page.goto(`/secretary/cycles/${cycle.id}`);
    await expect(page.getByTestId("cycle-detail-status")).toContainText("Results Published");
  });
});
