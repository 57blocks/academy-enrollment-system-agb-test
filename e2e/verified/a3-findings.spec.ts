/**
 * A3 acceptance audit (round 3) — one test per finding. Expected to FAIL until the finding is fixed.
 * Assertions state what docs/PRD.md requires, as the user sees it. Data goes through the product's own write API
 * and the account-import script; sign-in goes through the real Sign In page.
 */
import { SECRETARY, expect, json, seedPassword, test, uid } from "../fixtures";
import {
  NEW_PASSWORD, apiLogin, closeAndRun, createCycle, createDiscipline, createOffering, importStudents, ok, secretaryApi, setProfile, signInAs,
} from "./a1-helpers";

test("A3-F01 Cycle Detail shows the decision state of the cycle's run: Ready to publish after a run, Failed after a failed run (R-090.4, R-112.4)", async ({ page, playwright, baseURL }) => {
  test.setTimeout(120_000);
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A3F1${tag}`);
  const period = `A3V-F01 ${tag}`;
  const off = await createOffering(sec, d.id, period, 2);
  await setProfile(sec, s.id, 10, 7, []);
  const c = await createCycle(sec, period);
  await ok((await apiLogin(playwright, baseURL!, s.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: off.id } }), "apply");
  await closeAndRun(sec, c.id);

  await signInAs(page, SECRETARY, seedPassword());
  // completed, unpublished run (real backend)
  await page.goto(`/secretary/cycles/${c.id}`);
  await expect(page.getByTestId("cycle-detail-publish-results-btn")).toBeVisible();
  await expect(page.locator("main")).toContainText("Ready to publish");

  // failed run: the results endpoint reports the latest run as failed
  await page.route((u) => u.pathname === `/api/cycles/${c.id}/results`, async (r) => {
    const real = await (await r.fetch()).json();
    await json(r, { ...real, latestRun: { ...real.latestRun, status: "failed", failureMessage: "Decision run failed. No results were changed. Run the decision again." } });
  });
  await page.goto(`/secretary/cycles/${c.id}`);
  await expect(page.getByTestId("cycle-detail-run-decision-btn")).toBeVisible();
  await expect(page.locator("main")).toContainText(/Failed|Decision run failed/);
});

test("A3-F02 Cycle Detail applications list shows each application's result reason (both rejection reasons and enrolled) and lists newest first (R-127.5, R-131.1)", async ({ page, playwright, baseURL }) => {
  test.setTimeout(180_000);
  const [winner, loser, noPrereq] = importStudents(3);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const x = await createDiscipline(sec, `A3F2X${tag}`);
  const y = await createDiscipline(sec, `A3F2Y${tag}`, [x.id]);
  const period = `A3V-F02 ${tag}`;
  const oneSeat = await createOffering(sec, x.id, period, 1, "A");
  const needsPrereq = await createOffering(sec, y.id, period, 5, "B");
  await setProfile(sec, winner.id, 90, 9, []);
  await setProfile(sec, loser.id, 10, 5, []);
  await setProfile(sec, noPrereq.id, 50, 8, []);
  const c = await createCycle(sec, period);
  // submitted in this order: winner, loser, noPrereq (newest)
  await ok((await apiLogin(playwright, baseURL!, winner.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: oneSeat.id } }), "winner");
  await ok((await apiLogin(playwright, baseURL!, loser.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: oneSeat.id } }), "loser");
  await ok((await apiLogin(playwright, baseURL!, noPrereq.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: needsPrereq.id } }), "noPrereq");
  await closeAndRun(sec, c.id);
  await ok(sec.post(`/api/cycles/${c.id}/publication`), "publish");

  await signInAs(page, SECRETARY, seedPassword());
  await page.goto(`/secretary/cycles/${c.id}`);
  const rows = page.getByTestId("cycle-detail-application-row");
  await expect(rows).toHaveCount(3);
  // newest first
  await expect(rows.first()).toContainText(noPrereq.name);
  await expect(rows.last()).toContainText(winner.name);
  // the eligibility / result reason of every application
  await expect(rows.filter({ hasText: loser.name })).toContainText(/No seats/i);
  await expect(rows.filter({ hasText: noPrereq.name })).toContainText(/Prerequisites? not completed/i);
  await expect(rows.filter({ hasText: winner.name })).toContainText(/allocated a seat|Enrolled/i);
});

test("A3-F03 Available Offerings shows the student's status for an offering they are already enrolled in (earlier published cycle), not “Eligible” (R-080.4, R-106.5, AC-055)", async ({ page, playwright, baseURL }) => {
  test.setTimeout(180_000);
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A3F3${tag}`);
  const period = `A3V-F03 ${tag}`;
  const off = await createOffering(sec, d.id, period, 3);
  await setProfile(sec, s.id, 10, 7, []);
  const c1 = await createCycle(sec, period, 1);
  await ok((await apiLogin(playwright, baseURL!, s.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: off.id } }), "apply c1");
  await closeAndRun(sec, c1.id);
  await ok(sec.post(`/api/cycles/${c1.id}/publication`), "publish c1");
  await createCycle(sec, period, 2); // cycle 2 Open, the offering still has seats so it is listed

  await signInAs(page, s.email, NEW_PASSWORD);
  await page.goto("/student/offerings");
  const row = page.getByTestId("available-offerings-row").filter({ hasText: `A3F3${tag}` });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(/Enrolled|already enrolled/i);
  await expect(row).not.toContainText("Eligible: prerequisites completed.");
});

test("A3-F04 Available Offerings offers Apply on an open, eligible offering the student has not applied to (R-080.6, R-106.9)", async ({ page, playwright, baseURL }) => {
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A3F4${tag}`);
  const period = `A3V-F04 ${tag}`;
  await createOffering(sec, d.id, period, 3);
  await setProfile(sec, s.id, 10, 7, []);
  await createCycle(sec, period);
  await signInAs(page, s.email, NEW_PASSWORD);
  await page.goto("/student/offerings");
  const row = page.getByTestId("available-offerings-row").filter({ hasText: `A3F4${tag}` });
  await expect(row).toHaveCount(1);
  await expect(row.getByRole("button", { name: /Apply/ }).or(row.getByRole("link", { name: /^Apply/ }))).toBeVisible();
});

test("A3-F05 Seat counts use the singular for one seat (Cycle Detail offerings: “1 seat”, not “1 seats”)", async ({ page, playwright, baseURL }) => {
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A3F5${tag}`);
  const period = `A3V-F05 ${tag}`;
  await createOffering(sec, d.id, period, 1);
  const c = await createCycle(sec, period, 1, false);
  await signInAs(page, SECRETARY, seedPassword());
  await page.goto(`/secretary/cycles/${c.id}`);
  const row = page.getByTestId("cycle-detail-offering-row").filter({ hasText: `A3F5${tag}` });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText("1 seats");
});

test("A3-F06 At 360 px wide no Secretary or Student page scrolls sideways as a whole (Q-034 layouts 360–1920 px)", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const widths: string[] = [];
  await signInAs(page, SECRETARY, seedPassword());
  for (const p of ["/secretary/cycles", "/secretary/disciplines", "/secretary/offerings", "/secretary/students", "/secretary/results", "/secretary/audit-log"]) {
    await page.goto(p);
    await expect(page.locator("main h1")).toBeVisible();
    await page.waitForLoadState("networkidle");
    widths.push(`${p} ${await page.evaluate(() => document.documentElement.scrollWidth)}`);
  }
  await signInAs(page, "ana@example.edu", seedPassword());
  for (const p of ["/student/offerings", "/student/applications", "/student/academic-data"]) {
    await page.goto(p);
    await expect(page.locator("main h1")).toBeVisible();
    await page.waitForLoadState("networkidle");
    widths.push(`${p} ${await page.evaluate(() => document.documentElement.scrollWidth)}`);
  }
  expect(widths.filter((w) => Number(w.split(" ")[1]) > 361)).toEqual([]);
});
