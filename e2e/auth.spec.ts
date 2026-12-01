import { ANA, SECRETARY, expect, signIn, test } from "./fixtures";

test.describe("sign-in, session and navigation", () => {
  test("AT-060 Sign In form: Secretary lands on /secretary/cycles, Ana lands on /student/offerings (real form, no dev login shortcut)", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByTestId("sign-in-email-input").fill(SECRETARY);
    await page.getByTestId("sign-in-password-input").fill(process.env.DEV_SEED_PASSWORD!);
    await page.getByTestId("sign-in-sign-in-btn").click();
    await expect(page).toHaveURL(/\/secretary\/cycles$/);

    await signIn(page, ANA);
    await expect(page).toHaveURL(/\/student\/offerings$/);

    // a wrong password stays on Sign In and shows the PRD copy
    await page.context().clearCookies();
    await page.goto("/sign-in");
    await page.getByTestId("sign-in-email-input").fill(ANA);
    await page.getByTestId("sign-in-password-input").fill("not-the-password");
    await page.getByTestId("sign-in-sign-in-btn").click();
    await expect(page.getByTestId("sign-in-error")).toHaveText("Email or password is incorrect.");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("AT-063 no session: opening /secretary/cycles and /student/offerings redirects to /sign-in", async ({ page }) => {
    for (const path of ["/secretary/cycles", "/student/offerings"]) {
      await page.context().clearCookies();
      await page.goto(path);
      await expect(page).toHaveURL(/\/sign-in/);
      await expect(page.getByTestId("sign-in-sign-in-btn")).toBeVisible();
    }
  });

  test("AT-065 Ana opens /secretary/disciplines directly → no-permission-message; no-permission-return-to-home-link leads to /student/offerings", async ({ page }) => {
    await signIn(page, ANA);
    await page.goto("/secretary/disciplines");
    await expect(page.getByTestId("no-permission-message")).toHaveText("You do not have permission to access this page.");
    await page.getByTestId("no-permission-return-to-home-link").click();
    await expect(page).toHaveURL(/\/student\/offerings$/);
  });

  test("AT-066 same tab: Ana signs in, signs out, Secretary signs in, clicks Disciplines in app-nav → the discipline list renders (not No Permission)", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByTestId("sign-in-email-input").fill(ANA);
    await page.getByTestId("sign-in-password-input").fill(process.env.DEV_SEED_PASSWORD!);
    await page.getByTestId("sign-in-sign-in-btn").click();
    await expect(page).toHaveURL(/\/student\/offerings$/);
    await page.getByTestId("app-sign-out-btn").click();
    await expect(page).toHaveURL(/\/sign-in/);

    await page.getByTestId("sign-in-email-input").fill(SECRETARY);
    await page.getByTestId("sign-in-password-input").fill(process.env.DEV_SEED_PASSWORD!);
    await page.getByTestId("sign-in-sign-in-btn").click();
    await expect(page).toHaveURL(/\/secretary\/cycles$/);
    await page.getByTestId("app-nav").getByRole("link", { name: "Disciplines", exact: true }).click();
    await expect(page).toHaveURL(/\/secretary\/disciplines$/);
    await expect(page.getByTestId("no-permission-message")).toHaveCount(0);
    await expect(page.getByTestId("disciplines-row").first()).toBeVisible(); // nothing of Ana's cached state leaks into the next session
  });

  test("AT-067 app-nav lists exactly Available Offerings, My Applications & Results, My Academic Data for Ana and exactly the six Secretary items for the Secretary", async ({ page }) => {
    const items = () => page.getByTestId("app-nav").getByRole("link").allInnerTexts().then((t) => t.map((s) => s.trim()));
    await signIn(page, ANA);
    await expect(page.getByTestId("app-nav")).toBeVisible();
    expect(await items()).toEqual(["Available Offerings", "My Applications & Results", "My Academic Data"]);
    await expect(page.getByTestId("app-user-name")).toContainText("Ana");

    await signIn(page, SECRETARY);
    await expect(page.getByTestId("app-nav")).toBeVisible();
    expect(await items()).toEqual(["Cycle Management Dashboard", "Disciplines", "Offerings", "Student Academic Data", "Results", "Audit Log"]);
  });

  test("AT-068 sign out → Sign In page; browser Back does not restore the page and GET /api/auth/me → 401", async ({ page }) => {
    await signIn(page, ANA);
    await page.getByTestId("app-sign-out-btn").click();
    await expect(page).toHaveURL(/\/sign-in/);
    await page.goBack(); // the history may hold only about:blank before Sign In: either way no protected page comes back
    await expect(page.getByTestId("app-nav")).toHaveCount(0);
    expect(page.url()).not.toMatch(/\/(student|secretary)\//);
    const me = await page.request.get("/api/auth/me");
    expect(me.status()).toBe(401);
  });
});
