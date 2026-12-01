import { SECRETARY, expect, listAll, signIn, test } from "./fixtures";

test.describe("no delete actions (Q-014)", () => {
  test("AT-078 discipline, offering, cycle and student academic pages (lists and details) show no delete action", async ({ page, apiAs }) => {
    const api = await apiAs(SECRETARY);
    const first = async (path: string) => (await listAll(api, path))[0];
    const [discipline, offering, cycle, student] = await Promise.all([first("/api/disciplines"), first("/api/offerings"), first("/api/cycles"), first("/api/students")]);
    await signIn(page, SECRETARY);
    const paths = [
      "/secretary/disciplines", `/secretary/disciplines/${discipline.id}`,
      "/secretary/offerings", `/secretary/offerings/${offering.id}`,
      "/secretary/cycles", `/secretary/cycles/${cycle.id}`,
      "/secretary/students", `/secretary/students/${student.studentId}`,
    ];
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByTestId("app-nav")).toBeVisible();
      await expect(page.locator("main")).toBeVisible();
      await expect(page.getByRole("button", { name: /delete|remove|trash/i }), path).toHaveCount(0);
      await expect(page.getByRole("link", { name: /delete|remove/i }), path).toHaveCount(0);
      await expect(page.locator('[data-testid*="delete"], [aria-label*="delete" i]'), path).toHaveCount(0);
    }
  });
});
