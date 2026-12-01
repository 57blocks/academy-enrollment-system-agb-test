import { USERS, expect, json, test } from "./fixtures";

test.describe("network failures", () => {
  test("AT-069 a data request fails at network level → app-network-error “Connection problem. Check your network and try again.”; app-network-retry-btn refetches; typed form input is kept", async ({ page, consoleErrors }) => {
    consoleErrors.allow(/.*/); // the app may log the failed fetch; the banner is what the user must see
    let failing = true;
    await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/auth/me") return json(route, { user: USERS.secretary });
      if (url.pathname === "/api/disciplines" && route.request().method() === "GET") {
        if (failing) return route.abort("failed");
        return json(route, { items: [], page: 1, pageSize: 50, total: 0 });
      }
      return json(route, { code: "NOT_FOUND", message: "not stubbed" }, 404);
    });

    await page.goto("/secretary/disciplines/new");
    await page.getByTestId("discipline-detail-edit-code-input").fill("KEEP-ME");
    const banner = page.getByTestId("app-network-error");
    await expect(banner).toContainText("Connection problem. Check your network and try again.");
    await expect(page.getByTestId("app-network-retry-btn")).toBeVisible();
    await expect(page.getByTestId("discipline-detail-edit-code-input")).toHaveValue("KEEP-ME");

    failing = false;
    await page.getByTestId("app-network-retry-btn").click();
    await expect(banner).toBeHidden();
    await expect(page.getByTestId("discipline-detail-edit-code-input")).toHaveValue("KEEP-ME"); // inputs survive the retry
  });
});
