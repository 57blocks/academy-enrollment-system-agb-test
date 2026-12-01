import { ANA, BRUNO, CLARA, expect, json, listAll, page1, signIn, stubApi, test } from "./fixtures";

// The specs in this file run in order and share Bruno's applications in the seed's Open cycle (2026 Spring cycle 2).
test.describe.configure({ mode: "serial" });

test.describe("student application flow", () => {
  test("AT-026 Student opens /student/offerings when no cycle is Open → available-offerings-empty “No offerings are currently open for applications.”", async ({ page }) => {
    await stubApi(page, "student", { "GET /api/student/offerings": { cycle: null, items: [] } });
    await page.goto("/student/offerings");
    await expect(page.getByTestId("available-offerings-empty")).toContainText("No offerings are currently open for applications.");
    await expect(page.getByTestId("available-offerings-row")).toHaveCount(0);
  });

  test("AT-028 Bruno signs in through the Sign In form, opens CS201-A from Available Offerings, clicks offering-detail-apply-btn → status page shows Submitted and the submission timestamp", async ({ page }) => {
    await signIn(page, BRUNO);
    await expect(page).toHaveURL(/\/student\/offerings$/);
    await expect(page.getByTestId("available-offerings-cycle-status")).toBeVisible();
    await page.getByTestId("available-offerings-offering-row-link").filter({ hasText: "CS201" }).first().click();
    await expect(page).toHaveURL(/\/student\/offerings\/[^/]+$/);
    await page.getByTestId("offering-detail-apply-btn").click();
    await expect(page).toHaveURL(/\/student\/applications\/[^/]+$/);
    await expect(page.getByTestId("application-confirmation-status-status")).toContainText("Submitted");
    await expect(page.getByTestId("application-confirmation-status-timestamp")).toContainText(/\d/);
    // seats and rank are never shown to students (AC-064)
    await expect(page.locator("main")).not.toContainText(/seats? (left|remaining|available)|rank/i);
  });

  test("AT-029 Bruno cancels his submitted CS201-A application → status Canceled and app-toast “Application canceled.”; the Secretary's Audit Log shows application_canceled for it", async ({ page, apiAs }) => {
    const bruno = await apiAs(BRUNO);
    const mine = await listAll(bruno, "/api/student/applications");
    const target = mine.find((a) => a.disciplineCode === "CS201" && a.status === "submitted");
    expect(target, "AT-028 left a submitted CS201-A application").toBeTruthy();

    await signIn(page, BRUNO);
    await page.goto(`/student/applications/${target.id}`);
    await page.getByTestId("application-confirmation-status-cancel-application-btn").click();
    await expect(page.getByTestId("app-toast")).toContainText("Application canceled.");
    await expect(page.getByTestId("application-confirmation-status-status")).toContainText("Canceled");

    await signIn(page, "secretary@example.edu");
    await page.goto("/secretary/audit-log");
    // the same application id also has its "submitted" entry (AT-028): the canceled one is what this test is about
    const entry = page.getByTestId("audit-log-row").filter({ hasText: target.id }).filter({ hasText: /cancel/i });
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText("application canceled");
  });

  test("AT-053 published results: Ana sees Enrolled for CS301-A; Clara's CS301-A result shows the prerequisite reason and Bruno's the no seats / rank too low reason", async ({ page, apiAs }) => {
    const resultOf = async (email: string) => {
      const items = await listAll(await apiAs(email), "/api/student/applications");
      return items.find((a) => a.disciplineCode === "CS301" && a.academicPeriod === "2026 Spring" && a.cycleNumber === 1);
    };
    const [ana, clara, bruno] = await Promise.all([resultOf(ANA), resultOf(CLARA), resultOf(BRUNO)]);
    expect(ana).toMatchObject({ status: "enrolled" });
    expect(clara).toMatchObject({ status: "rejected", reason: "prerequisite_not_completed" });
    expect(bruno).toMatchObject({ status: "rejected", reason: "no_seats_rank_too_low" });

    await signIn(page, ANA);
    await page.goto(`/student/applications/${ana.id}`);
    await expect(page.getByTestId("application-confirmation-status-status")).toContainText("Enrolled");
    await signIn(page, CLARA);
    await page.goto(`/student/applications/${clara.id}`);
    await expect(page.getByTestId("application-confirmation-status-reason")).toContainText(/prerequisite/i);
    await signIn(page, BRUNO);
    await page.goto(`/student/applications/${bruno.id}`);
    await expect(page.getByTestId("application-confirmation-status-reason")).toContainText(/seats|rank/i);
    // another student's application is not reachable (AC-028)
    await page.goto(`/student/applications/${clara.id}`);
    await expect(page.getByTestId("no-permission-message")).toBeVisible();
  });

  test("AT-077 Bruno's list shows his canceled and submitted applications newest first, canceled marked Canceled; a student with none sees applications-empty “You have not applied to any offerings yet.” linking to Available Offerings", async ({ page, apiAs }) => {
    const mine = await listAll(await apiAs(BRUNO), "/api/student/applications");
    const times = mine.map((a) => new Date(a.submittedAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a)); // the API returns newest first
    expect(mine.some((a) => a.status === "canceled")).toBe(true);
    expect(mine.some((a) => a.status === "submitted")).toBe(true);

    await signIn(page, BRUNO);
    await page.goto("/student/applications");
    const rows = page.getByTestId("applications-row");
    await expect(rows).toHaveCount(Math.min(50, mine.length));
    await expect(rows.first()).toContainText(mine[0].disciplineCode);
    await expect(rows.filter({ hasText: "Canceled" }).first()).toBeVisible();
    await expect(rows.filter({ hasText: /Submitted|Pending decision/ }).first()).toBeVisible();

    // a student with no applications: the API answers an empty page (the session stays real)
    await page.route((url) => url.pathname === "/api/student/applications", (route) => json(route, page1([])));
    await page.goto("/student/applications");
    const empty = page.getByTestId("applications-empty");
    await expect(empty).toContainText("You have not applied to any offerings yet.");
    await empty.getByRole("link").click();
    await expect(page).toHaveURL(/\/student\/offerings$/);
  });
});
