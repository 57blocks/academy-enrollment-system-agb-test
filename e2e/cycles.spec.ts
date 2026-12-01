import { SECRETARY, expect, listAll, page1, signIn, stubApi, test } from "./fixtures";

test.describe("cycle dashboard and manual open/close", () => {
  test("AT-079 dashboard with zero cycles → cycles-empty “No cycles yet. Create a cycle to start enrollment setup.” with cycles-create-cycle-btn", async ({ page }) => {
    await stubApi(page, "secretary", { "GET /api/cycles": page1([]) });
    await page.goto("/secretary/cycles");
    await expect(page.getByTestId("cycles-empty")).toContainText("No cycles yet. Create a cycle to start enrollment setup.");
    await expect(page.getByTestId("cycles-create-cycle-btn")).toBeVisible();
  });

  test("AT-045 dashboard row for 2026 Summer cycle 1 shows cycles-unresolved-indicator; clicking it opens /secretary/students", async ({ page }) => {
    await signIn(page, SECRETARY);
    await page.goto("/secretary/cycles");
    const row = page.getByTestId("cycles-row").filter({ hasText: "2026 Summer" });
    await expect(row).toBeVisible();
    await expect(row.getByTestId("cycles-unresolved-indicator")).toBeVisible();
    await row.getByTestId("cycles-unresolved-data-indicator-link").click();
    await expect(page).toHaveURL(/\/secretary\/students$/);
  });

  test("AT-072 Secretary opens 2026 Fall cycle 1 (Draft, one offering) with cycle-detail-open-applications-btn → cycle-detail-status Open for Applications and the dashboard row shows “Open”", async ({ page, apiAs }) => {
    const api = await apiAs(SECRETARY);
    const cycles = await listAll(api, "/api/cycles");
    const fall = cycles.find((c) => c.academicPeriod === "2026 Fall" && c.cycleNumber === 1);
    expect(fall?.status).toBe("draft_setup");
    try {
      await signIn(page, SECRETARY);
      await page.goto(`/secretary/cycles/${fall.id}`);
      await page.getByTestId("cycle-detail-open-applications-btn").click();
      await expect(page.getByTestId("cycle-detail-status")).toContainText("Open for Applications");

      await page.goto("/secretary/cycles");
      await expect(page.getByTestId("cycles-row").filter({ hasText: "2026 Fall" })).toContainText("Open");
    } finally {
      // leave exactly one Open cycle (the seed's 2026 Spring cycle 2) for the student-facing specs
      await api.patch(`/api/cycles/${fall.id}/status`, { data: { status: "closed" } });
    }
  });
});
