import { expect, test } from "./fixtures";

test.describe("global console-error fixture", () => {
  test("AT-093 the global fixture records console errors and uncaught exceptions from any page", async ({ page, consoleErrors }) => {
    await page.goto("/");
    expect(consoleErrors.list).toEqual([]); // a clean page logs nothing
    await page.evaluate(() => console.error("boom from the page"));
    await expect.poll(() => consoleErrors.list).toEqual(["boom from the page"]);
    await page.evaluate(() => setTimeout(() => { throw new Error("uncaught boom"); }, 0));
    await expect.poll(() => consoleErrors.list.length).toBe(2);
    expect(consoleErrors.list[1]).toContain("uncaught boom");
    // Without this acknowledgement the fixture would fail this very test at teardown — that is the rule under test.
    consoleErrors.acknowledge();
    expect(consoleErrors.list).toEqual([]);
  });
});
