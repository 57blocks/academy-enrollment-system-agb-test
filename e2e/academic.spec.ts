import { ANA, CLARA, SECRETARY, expect, signIn, test } from "./fixtures";

test.describe("academic data", () => {
  test("AT-019 Ana on /student/academic-data sees 110 credits, grade 8.4, MATH101 and CS201 and no edit controls; Clara sees academic-data-review-status “Needs Secretary review.”", async ({ page }) => {
    await signIn(page, ANA);
    await page.goto("/student/academic-data");
    await expect(page.getByTestId("academic-data-completed-credits")).toContainText("110");
    await expect(page.getByTestId("academic-data-grade-average")).toContainText("8.4");
    const disciplines = page.getByTestId("academic-data-completed-disciplines");
    await expect(disciplines).toContainText("MATH101");
    await expect(disciplines).toContainText("CS201");
    await expect(page.getByTestId("academic-data-review-status")).not.toContainText("Needs Secretary review.");
    // read-only: no inputs, no save/edit actions
    await expect(page.locator("main input, main select, main textarea")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /save|edit|update/i })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^edit/i })).toHaveCount(0);

    await signIn(page, CLARA);
    await page.goto("/student/academic-data");
    await expect(page.getByTestId("academic-data-review-status")).toHaveText("Needs Secretary review.");
  });

  test("AT-070 Student Academic Data with 55 students → 50 students-row on page 1, app-pagination to page 2 shows the rest and the URL has ?page=2", async ({ page, apiAs }) => {
    const api = await apiAs(SECRETARY);
    const { total } = await (await api.get("/api/students?pageSize=50")).json();
    expect(total).toBeGreaterThanOrEqual(55);
    await signIn(page, SECRETARY);
    await page.goto("/secretary/students");
    await expect(page.getByTestId("students-row")).toHaveCount(50); // boundary: exactly one page, not 51 and not 49
    await expect(page.getByTestId("app-pagination")).toBeVisible();
    await page.getByTestId("students-pagination-btn").filter({ hasText: /next|2|›|»/i }).first().click();
    await expect(page).toHaveURL(/[?&]page=2\b/);
    await expect(page.getByTestId("students-row")).toHaveCount(Math.min(50, total - 50));
    // review status badges are shown
    await expect(page.getByTestId("students-row").first()).toContainText(/Complete|Needs review/);
  });
});
