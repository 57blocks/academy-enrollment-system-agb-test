/**
 * A1 acceptance audit — main flows verified by hand, from the real Sign In page.
 * Data: own prefix (A1V…), created through the product's write API and the account-import script.
 */
import { SECRETARY, expect, expectToast, seedPassword, test, uid } from "../fixtures";
import {
  NEW_PASSWORD, apiLogin, closeAndRun, createCycle, createDiscipline, createOffering, importStudents, ok, secretaryApi, setProfile, signInAs,
} from "./a1-helpers";

test.describe.configure({ mode: "serial" });

test("A1 new identity (not in the seed): first visit from the home page, empty states, apply, cancel (toast), reapply with a new timestamp; list newest first with Canceled", async ({ page, playwright, baseURL }) => {
  test.setTimeout(180_000);
  const [me] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1VN${tag}`);
  const period = `A1V-NEW ${tag}`;
  const off = await createOffering(sec, d.id, period, 2);
  await createCycle(sec, period);

  // clean browser → home → Sign In
  await page.context().clearCookies();
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);
  await page.getByTestId("sign-in-email-input").fill(me.email);
  await page.getByTestId("sign-in-password-input").fill(NEW_PASSWORD);
  await page.getByTestId("sign-in-sign-in-btn").click();
  await expect(page).toHaveURL(/\/student\/offerings/);
  await expect(page.getByText(me.name)).toBeVisible(); // header shows this identity, not a seeded name

  await page.getByRole("link", { name: "My Applications & Results" }).click();
  await expect(page.getByText("You have not applied to any offerings yet.")).toBeVisible();
  await page.getByRole("link", { name: "My Academic Data" }).click();
  await expect(page.getByText("Needs Secretary review.")).toBeVisible();
  await expect(page.locator("main input, main select, main button")).toHaveCount(0); // read-only

  await page.getByRole("link", { name: "Available Offerings" }).first().click();
  await page.getByRole("link", { name: new RegExp(`A1VN${tag}-A`) }).click();
  await page.getByTestId("offering-detail-apply-btn").click();
  await expect(page).toHaveURL(/\/student\/applications\//);
  await expect(page.getByTestId("application-confirmation-status-status")).toContainText("Submitted");
  const firstTs = await page.getByTestId("application-confirmation-status-timestamp").innerText();

  await page.getByTestId("application-confirmation-status-cancel-application-btn").click();
  await expectToast(page, "Application canceled.");
  await expect(page.getByTestId("application-confirmation-status-status")).toContainText("Canceled");

  await page.goto(`/student/offerings/${off.id}`);
  await page.waitForTimeout(1100); // the new submission must get a later timestamp
  await page.getByTestId("offering-detail-apply-btn").click();
  await expect(page.getByTestId("application-confirmation-status-status")).toContainText("Submitted");
  expect(await page.getByTestId("application-confirmation-status-timestamp").innerText()).not.toBe(firstTs);

  await page.goto("/student/applications");
  const rows = page.locator("main li");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("Submitted");
  await expect(rows.nth(1)).toContainText("Canceled");

  // the new identity's own data only
  const mine = await apiLogin(playwright, baseURL!, me.email, NEW_PASSWORD);
  const list = await ok<{ items: { offeringId: string }[] }>(mine.get("/api/student/applications"), "own applications");
  expect(list.items.every((a) => a.offeringId === off.id)).toBe(true);
});

test("A1 Secretary runs and publishes a decision through the UI: ranking by credits, timestamp, prerequisite rejection; students see Enrolled and both rejection reasons", async ({ page, playwright, baseURL }) => {
  test.setTimeout(240_000);
  const [s1, s2, s3, s4] = importStudents(4);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const x = await createDiscipline(sec, `A1VX${tag}`);
  const y = await createDiscipline(sec, `A1VY${tag}`, [x.id]);
  const period = `A1V-RUN ${tag}`;
  const off = await createOffering(sec, y.id, period, 2);
  const cycle = await createCycle(sec, period);
  await setProfile(sec, s1.id, 50, 8, [x.id]); // tie with s2 on credits/grade, applies first
  await setProfile(sec, s2.id, 50, 8, [x.id]);
  await setProfile(sec, s3.id, 90, 9.5, []); // most credits but prerequisite missing
  await setProfile(sec, s4.id, 40, 9.9, [x.id]); // fewer credits, better grade

  for (const s of [s1, s2, s3, s4]) {
    const api = await apiLogin(playwright, baseURL!, s.email, NEW_PASSWORD);
    await ok(api.post("/api/student/applications", { data: { offeringId: off.id } }), `apply ${s.id}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  await ok(sec.patch(`/api/cycles/${cycle.id}/status`, { data: { status: "closed" } }), "close");

  await signInAs(page, SECRETARY, seedPassword());
  await page.goto(`/secretary/cycles/${cycle.id}`);
  await page.getByTestId("cycle-detail-run-decision-btn").click();
  await page.goto(`/secretary/results?cycleId=${cycle.id}`);
  await expect(page.getByTestId("results-run-status")).toContainText("Ready to publish");
  const main = page.locator("main");
  await expect(main).toContainText(`#1 ${s1.name}`);
  await expect(main).toContainText(`#2 ${s2.name}`);
  await expect(main).toContainText(`${s4.name} (${s4.id}) — No seats left`);
  await expect(main).toContainText(`${s3.name} (${s3.id}) — Prerequisites not completed.`);

  // students still see Pending decision before publication
  const s4api = await apiLogin(playwright, baseURL!, s4.email, NEW_PASSWORD);
  const pending = await ok<{ items: { status: string }[] }>(s4api.get("/api/student/applications"), "s4 list");
  expect(pending.items[0].status).toBe("decision_pending");

  await page.getByTestId("results-publish-results-btn").click();
  await expect(page.getByText("Publish results for this cycle? Published results are final and cannot be changed.")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("results-run-status")).toContainText("Ready to publish");
  await page.getByTestId("results-publish-results-btn").click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Results published and locked.")).toBeVisible();

  // republish / rerun are refused with the locked copy
  const again = await sec.post(`/api/cycles/${cycle.id}/publication`);
  expect((await again.json()).message).toBe("Results are already published and locked.");
  const rerun = await sec.post(`/api/cycles/${cycle.id}/decision-runs`);
  expect((await rerun.json()).message).toBe("Results are already published and locked.");

  for (const [s, text] of [[s1, "Enrolled"], [s4, "No seats left"], [s3, "Prerequisites not completed"]] as const) {
    await signInAs(page, s.email, NEW_PASSWORD);
    await page.goto("/student/applications");
    await page.locator("main li a").first().click();
    await expect(page.locator("main")).toContainText(text);
    await expect(page.locator("main")).not.toContainText(/\brank\b|#\d|remaining|seats:/i);
  }
});

test("A1 cycle 2 gets only the seats left by cycle 1; a full offering is not listed; an enrolled student cannot apply again", async ({ playwright, baseURL }) => {
  test.setTimeout(180_000);
  const [s1, s2, s3] = importStudents(3);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1VS${tag}`);
  const period = `A1V-SEATS ${tag}`;
  const full = await createOffering(sec, d.id, period, 1, "A");
  const roomy = await createOffering(sec, d.id, period, 2, "B");
  for (const s of [s1, s2, s3]) await setProfile(sec, s.id, 30, 7, []);
  const c1 = await createCycle(sec, period, 1);
  const a1 = await apiLogin(playwright, baseURL!, s1.email, NEW_PASSWORD);
  await ok(a1.post("/api/student/applications", { data: { offeringId: full.id } }), "s1 full");
  await ok(a1.post("/api/student/applications", { data: { offeringId: roomy.id } }), "s1 roomy");
  await closeAndRun(sec, c1.id);
  await ok(sec.post(`/api/cycles/${c1.id}/publication`), "publish c1");

  const c2 = await createCycle(sec, period, 2);
  const a2 = await apiLogin(playwright, baseURL!, s2.email, NEW_PASSWORD);
  const listed = await ok<{ items: { id: string }[] }>(a2.get("/api/student/offerings"), "available");
  const ids = listed.items.map((i) => i.id);
  expect(ids).not.toContain(full.id);
  expect(ids).toContain(roomy.id);
  const again = await a1.post("/api/student/applications", { data: { offeringId: roomy.id } });
  expect(again.status()).toBe(409);
  expect((await again.json()).message).toBe("You are already enrolled in this offering.");
  const a3 = await apiLogin(playwright, baseURL!, s3.email, NEW_PASSWORD);
  await ok(a2.post("/api/student/applications", { data: { offeringId: roomy.id } }), "s2 roomy");
  await ok(a3.post("/api/student/applications", { data: { offeringId: roomy.id } }), "s3 roomy");
  await closeAndRun(sec, c2.id);
  const res = await ok<any>(sec.get(`/api/cycles/${c2.id}/results`), "results c2");
  const o = res.offerings.find((x: any) => x.offeringId === roomy.id);
  expect(o.availableSeats).toBe(1);
  expect(o.enrolled).toHaveLength(1);
  expect(o.rejected.map((r: any) => r.reason)).toEqual(["no_seats_rank_too_low"]);
});
