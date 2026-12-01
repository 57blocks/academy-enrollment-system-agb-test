import { SECRETARY, expect, page1, signIn, stubApi, test } from "./fixtures";

test.describe("audit log page", () => {
  test("AT-058 Audit Log with zero entries → audit-log-empty “No changes recorded.”", async ({ page }) => {
    await stubApi(page, "secretary", { "GET /api/audit-log": page1([]) });
    await page.goto("/secretary/audit-log");
    await expect(page.getByTestId("audit-log-empty")).toHaveText("No changes recorded.");
    await expect(page.getByTestId("audit-log-row")).toHaveCount(0);
  });

  test("AT-059 Secretary opens Audit Log → entries render and no export control exists", async ({ page }) => {
    await signIn(page, SECRETARY);
    await page.goto("/secretary/audit-log");
    await expect(page.getByTestId("audit-log-row").first()).toBeVisible();
    await expect(page.getByTestId("audit-log-row")).toHaveCount(50);
    const row = page.getByTestId("audit-log-row").first();
    await expect(row).toContainText(/\d{4}/); // timestamp
    await expect(page.getByRole("button", { name: /export|download|csv/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /export|download|csv/i })).toHaveCount(0);
  });

  test("a saved ?page= past the last page lands on the last page, not on 'No changes recorded.'", async ({ page }) => {
    await signIn(page, SECRETARY);
    await page.goto("/secretary/audit-log?page=999");
    await expect(page.getByTestId("audit-log-row").first()).toBeVisible();
    await expect(page.getByTestId("audit-log-empty")).toHaveCount(0);
    await expect(page.getByTestId("audit-log-pagination-btn").first()).toBeVisible();
  });
});
