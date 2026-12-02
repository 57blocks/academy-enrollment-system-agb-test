/**
 * A1 acceptance audit — one test per finding. These are expected to FAIL until the finding is fixed.
 * Assertions state what docs/PRD.md requires, as seen by the user.
 */
import { SECRETARY, expect, json, seedPassword, test, uid } from "../fixtures";
import {
  NEW_PASSWORD, apiLogin, closeAndRun, createCycle, createDiscipline, createOffering, importStudents, ok, secretaryApi, setProfile, signInAs,
} from "./a1-helpers";


test("A1-F01 Offering Detail tells an already-enrolled student “You are already enrolled in this offering.” (AC-055), not that applications are closed", async ({ page, playwright, baseURL }) => {
  test.setTimeout(180_000);
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1F1${tag}`);
  const period = `A1V-F01 ${tag}`;
  const off = await createOffering(sec, d.id, period, 3);
  await setProfile(sec, s.id, 10, 7, []);
  const c1 = await createCycle(sec, period, 1);
  const api = await apiLogin(playwright, baseURL!, s.email, NEW_PASSWORD);
  await ok(api.post("/api/student/applications", { data: { offeringId: off.id } }), "apply c1");
  await closeAndRun(sec, c1.id);
  await ok(sec.post(`/api/cycles/${c1.id}/publication`), "publish c1");
  await createCycle(sec, period, 2); // cycle 2 of the same period is Open

  await signInAs(page, s.email, NEW_PASSWORD);
  // entry 1: the list → detail
  await page.goto("/student/offerings");
  await page.getByRole("link", { name: new RegExp(`A1F1${tag}-A`) }).click();
  await expect(page.locator("main")).toContainText("You are already enrolled in this offering.");
  await expect(page.locator("main")).not.toContainText("Applications are not open for this cycle.");
  // entry 2: deep link to the detail
  await page.goto(`/student/offerings/${off.id}`);
  await expect(page.locator("main")).toContainText("You are already enrolled in this offering.");
});

test("A1-F01b Offering Detail with an active application offers a way to the existing application (view / cancel), per the duplicate-application recovery CTA", async ({ page, playwright, baseURL }) => {
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1F1B${tag}`);
  const period = `A1V-F01b ${tag}`;
  const off = await createOffering(sec, d.id, period, 3);
  await createCycle(sec, period);
  const app = await ok<{ id: string }>((await apiLogin(playwright, baseURL!, s.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: off.id } }), "apply");
  await signInAs(page, s.email, NEW_PASSWORD);
  await page.goto(`/student/offerings/${off.id}`);
  await expect(page.locator("main")).toContainText("You already have an active application for this offering.");
  await expect(page.locator(`main a[href="/student/applications/${app.id}"]`)).toBeVisible();
});

test("A1-F02 Offering Detail shows the cycle status and the cycle application window (R-081.8, R-107.3)", async ({ page, playwright, baseURL }) => {
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1F2${tag}`);
  const period = `A1V-F02 ${tag}`;
  const off = await createOffering(sec, d.id, period, 3);
  await createCycle(sec, period);
  const detail = await ok<any>((await apiLogin(playwright, baseURL!, s.email, NEW_PASSWORD)).get(`/api/student/offerings/${off.id}`), "detail");
  await signInAs(page, s.email, NEW_PASSWORD);
  await page.goto(`/student/offerings/${off.id}`);
  const main = page.locator("main");
  await expect(main).toContainText(/Open/); // cycle status
  const end = new Date(detail.cycle.applicationEndAt).toLocaleDateString("en-US");
  const start = new Date(detail.cycle.applicationStartAt).toLocaleDateString("en-US");
  await expect(main).toContainText(start);
  await expect(main).toContainText(end);
});

test("A1-F03 Available Offerings shows each offering's academic period and cycle; with two open cycles in different periods no offering is labelled with the other period (R-080.1, R-106.3)", async ({ page, playwright, baseURL }) => {
  test.setTimeout(120_000);
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1F3${tag}`);
  const p1 = `A1V-F03a ${tag}`;
  const p2 = `A1V-F03b ${tag}`;
  await createOffering(sec, d.id, p1, 3);
  await createOffering(sec, d.id, p2, 3);
  await createCycle(sec, p1);
  await createCycle(sec, p2);
  await signInAs(page, s.email, NEW_PASSWORD);
  await page.goto("/student/offerings");
  const rows = page.getByTestId("available-offerings-row").filter({ hasText: `A1F3${tag}` });
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: p1 })).toHaveCount(1);
  await expect(rows.filter({ hasText: p2 })).toHaveCount(1);
});

test("A1-F04 My Applications & Results shows the rejection reason in the list for every rejected application (both reasons) (R-083.4, R-109.4)", async ({ page, playwright, baseURL }) => {
  test.setTimeout(180_000);
  const [winner, loser] = importStudents(2);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const x = await createDiscipline(sec, `A1F4X${tag}`);
  const y = await createDiscipline(sec, `A1F4Y${tag}`, [x.id]);
  const period = `A1V-F04 ${tag}`;
  const oneSeat = await createOffering(sec, x.id, period, 1, "A");
  const needsPrereq = await createOffering(sec, y.id, period, 5, "B");
  await setProfile(sec, winner.id, 90, 9, []);
  await setProfile(sec, loser.id, 10, 5, []);
  const c = await createCycle(sec, period);
  const w = await apiLogin(playwright, baseURL!, winner.email, NEW_PASSWORD);
  const l = await apiLogin(playwright, baseURL!, loser.email, NEW_PASSWORD);
  await ok(w.post("/api/student/applications", { data: { offeringId: oneSeat.id } }), "w");
  await ok(l.post("/api/student/applications", { data: { offeringId: oneSeat.id } }), "l1");
  await ok(l.post("/api/student/applications", { data: { offeringId: needsPrereq.id } }), "l2");
  await closeAndRun(sec, c.id);
  await ok(sec.post(`/api/cycles/${c.id}/publication`), "publish");
  await signInAs(page, loser.email, NEW_PASSWORD);
  await page.goto("/student/applications");
  const rows = page.getByTestId("applications-row");
  await expect(rows.filter({ hasText: `A1F4X${tag}` })).toContainText("No seats left");
  await expect(rows.filter({ hasText: `A1F4Y${tag}` })).toContainText("Prerequisites not completed");
});

test("A1-F05 Secretary can see a cycle's linked offerings and its applications before any decision run (R-090.5, R-090.9, R-127)", async ({ page, playwright, baseURL }) => {
  test.setTimeout(120_000);
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1F5${tag}`);
  const period = `A1V-F05 ${tag}`;
  await createOffering(sec, d.id, period, 3);
  const empty = await createCycle(sec, `${period} empty`, 1, false);
  const off = await createOffering(sec, d.id, `${period}`, 4, "B");
  const c = await createCycle(sec, period);
  await ok((await apiLogin(playwright, baseURL!, s.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: off.id } }), "apply");
  await signInAs(page, SECRETARY, seedPassword());
  await page.goto(`/secretary/cycles/${c.id}`);
  const main = page.locator("main");
  await expect(main).toContainText(`A1F5${tag}`); // linked offerings
  await expect(main).toContainText(s.name); // the application (student, offering, timestamp, status)
  await expect(main).toContainText(/Submitted/);
  await page.goto(`/secretary/cycles/${empty.id}`);
  await expect(page.locator("main")).toContainText(/no applications/i); // empty applications state
});

test("A1-F06 Saving an academic profile with missing data says which field is required: credits and grade average copy (R-327, R-328, R-096.7)", async ({ page, playwright, baseURL }) => {
  const [s] = importStudents(1);
  await signInAs(page, SECRETARY, seedPassword());
  // missing completed credits
  await page.goto(`/secretary/students/${s.id}`);
  await page.getByLabel("Grade average").fill("7.5");
  await page.getByTestId("student-academic-detail-edit-save-btn").click();
  await expect(page.locator("main")).toContainText("Completed credits are required before running the decision.");
  // missing grade average
  await page.goto(`/secretary/students/${s.id}`);
  await page.getByLabel("Completed credits").fill("12");
  await page.getByLabel("Grade average").fill("");
  await page.getByTestId("student-academic-detail-edit-save-btn").click();
  await expect(page.locator("main")).toContainText("Grade average is required before running the decision.");
});

test("A1-F07 Student Academic Data shows completed prerequisites in the list; the detail shows the student ID and last update (R-095.4, R-117.4, R-118.1, R-233.2)", async ({ page, playwright, baseURL }) => {
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1F7${tag}`);
  await setProfile(sec, s.id, 20, 8, [d.id]);
  await signInAs(page, SECRETARY, seedPassword());
  await page.goto("/secretary/students");
  await expect(page.locator("main tbody tr").first()).toBeVisible();
  let row = page.locator("main tbody tr").filter({ hasText: s.id });
  for (let i = 0; i < 5 && (await row.count()) === 0; i++) {
    await page.getByRole("button", { name: "Next" }).click();
    row = page.locator("main tbody tr").filter({ hasText: s.id });
  }
  await expect(row).toContainText(`A1F7${tag}`);
  await page.goto(`/secretary/students/${s.id}`);
  await expect(page.locator("main")).toContainText(s.id);
  await expect(page.locator("main")).toContainText(/updated/i);
});

test("A1-F08 Required-field copy from the PRD: “Enter the credit value.”, “Select a discipline for this offering.”, “Enter the seat capacity.” — form and API", async ({ page, playwright, baseURL }) => {
  const sec = await secretaryApi(playwright, baseURL!);
  const credit = await (await sec.post("/api/disciplines", { data: { code: `A1F8${uid()}`, name: "n", prerequisiteIds: [] } })).json();
  expect(credit.fieldErrors?.[0]?.message).toBe("Enter the credit value.");
  const off = await (await sec.post("/api/offerings", { data: { academicPeriod: "A1V-F08", sectionCode: "A" } })).json();
  const msgs = (off.fieldErrors ?? []).map((e: any) => e.message);
  expect(msgs).toContain("Select a discipline for this offering.");
  expect(msgs).toContain("Enter the seat capacity.");
  await signInAs(page, SECRETARY, seedPassword());
  await page.goto("/secretary/disciplines/new");
  await page.getByTestId("discipline-detail-edit-save-btn").click();
  await expect(page.locator("main")).toContainText("Enter the credit value.");
  await page.goto("/secretary/offerings/new");
  await page.getByTestId("offering-detail-edit-save-btn").click();
  await expect(page.locator("main")).toContainText("Select a discipline for this offering.");
  await expect(page.locator("main")).toContainText("Enter the seat capacity.");
});

test("A1-F09 A NUL character in any text field is rejected with 4xx, never 500 — every write endpoint and field", async ({ playwright, baseURL }) => {
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1F9${tag}`);
  const off = await createOffering(sec, d.id, `A1V-F09 ${tag}`, 2);
  const cyc = await createCycle(sec, `A1V-F09 ${tag}`, 1, false);
  const nul = "x\u0000y";
  const cases: [string, string, Record<string, unknown>][] = [
    ["POST", "/api/disciplines", { code: nul, name: "n", creditValue: 3, prerequisiteIds: [] }],
    ["POST", "/api/disciplines", { code: `A1N${tag}`, name: nul, creditValue: 3, prerequisiteIds: [] }],
    ["PATCH", `/api/disciplines/${d.id}`, { code: nul }],
    ["PATCH", `/api/disciplines/${d.id}`, { name: nul }],
    ["POST", "/api/offerings", { disciplineId: d.id, academicPeriod: nul, sectionCode: "A", seatCapacity: 2 }],
    ["POST", "/api/offerings", { disciplineId: d.id, academicPeriod: `A1V-F09b ${tag}`, sectionCode: nul, seatCapacity: 2 }],
    ["PATCH", `/api/offerings/${off.id}`, { academicPeriod: nul }],
    ["PATCH", `/api/offerings/${off.id}`, { sectionCode: nul }],
    ["POST", "/api/cycles", { cycleNumber: 1, academicPeriod: nul, applicationStartAt: "2027-01-01T00:00:00.000Z", applicationEndAt: "2027-02-01T00:00:00.000Z" }],
    ["PATCH", `/api/cycles/${cyc.id}`, { academicPeriod: nul }],
  ];
  const statuses: string[] = [];
  for (const [method, path, data] of cases) {
    const r = await sec.fetch(path, { method, data });
    statuses.push(`${method} ${path.replace(/[0-9a-f-]{36}/, ":id")} ${Object.keys(data).find((k) => data[k] === nul)} → ${r.status()}`);
  }
  expect(statuses.filter((s) => !/→ 4\d\d$/.test(s))).toEqual([]);
});

test("A1-F10 Circular prerequisites are refused (A requires B, B requires A)", async ({ playwright, baseURL }) => {
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const a = await createDiscipline(sec, `A1FAa${tag}`);
  const b = await createDiscipline(sec, `A1FAb${tag}`, [a.id]);
  const r = await sec.patch(`/api/disciplines/${a.id}`, { data: { prerequisiteIds: [b.id] } });
  expect(r.status()).toBeGreaterThanOrEqual(400);
});

test("A1-F11 Changing a student's completed prerequisites is recorded in the Audit Log (F010 prerequisites, result-affecting)", async ({ playwright, baseURL }) => {
  const [s] = importStudents(1);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1FB${tag}`);
  await setProfile(sec, s.id, 20, 8, []);
  await setProfile(sec, s.id, 20, 8, [d.id]);
  const audit = await ok<{ items: { objectId: string; actionType: string; summary: string }[] }>(sec.get("/api/audit-log?pageSize=20"), "audit");
  const forMe = audit.items.filter((e) => e.objectId === s.id || e.summary.includes(s.name));
  expect(forMe.some((e) => e.actionType === "prerequisites_changed" || /prerequisite|discipline/i.test(e.summary))).toBe(true);
});

test("A1-F12 Cycle Management Dashboard offers each cycle's next action (open, close, run decision, publish) (R-089.5–R-089.8, R-111.4)", async ({ page, playwright, baseURL }) => {
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1FC${tag}`);
  const period = `A1V-F12 ${tag}`;
  await createOffering(sec, d.id, period, 2);
  await createCycle(sec, period, 1, true);
  await signInAs(page, SECRETARY, seedPassword());
  await page.goto("/secretary/cycles");
  await expect(page.locator("main tbody tr").first()).toBeVisible();
  let row = page.locator("main tbody tr").filter({ hasText: period });
  for (let i = 0; i < 5 && (await row.count()) === 0 && (await page.getByRole("button", { name: "Next" }).isEnabled()); i++) {
    await page.getByRole("button", { name: "Next" }).click();
    await page.waitForTimeout(500);
    row = page.locator("main tbody tr").filter({ hasText: period });
  }
  await expect(row).toHaveCount(1);
  await expect(row.getByRole("button", { name: /Close applications/ })).toBeVisible();
});

test("A1-F13 After publishing, Results does not keep showing an earlier failed rerun as the run status (R-097.7)", async ({ page }) => {
  await signInAs(page, SECRETARY, seedPassword());
  const cycleId = "00000000-0000-4000-8000-000000000013";
  await page.route((u) => u.pathname === "/api/cycles", (r) =>
    json(r, { items: [{ id: cycleId, cycleNumber: 1, academicPeriod: "A1 stub", applicationStartAt: "2026-11-01T00:00:00.000Z", applicationEndAt: "2026-11-20T00:00:00.000Z", decisionActionDate: null, status: "results_published" }], page: 1, pageSize: 50, total: 1 }));
  await page.route((u) => u.pathname === `/api/cycles/${cycleId}/results`, (r) =>
    json(r, { cycleId, cycleStatus: "results_published", latestRun: { id: "r2", cycleId, status: "failed", startedAt: "2026-11-21T10:00:00.000Z", completedAt: "2026-11-21T10:10:00.000Z", failureMessage: "timeout" }, resultsRunStatus: "published", offerings: [] }));
  await page.goto(`/secretary/results?cycleId=${cycleId}`);
  await expect(page.getByTestId("results-run-status")).toContainText("Published");
  await expect(page.locator("main")).not.toContainText("Run the decision again.");
});

test("A1-F14 Results of a published cycle stay self-consistent after a later capacity cut: available seats are never fewer than the students it enrolled", async ({ playwright, baseURL }) => {
  test.setTimeout(120_000);
  const [s1, s2] = importStudents(2);
  const sec = await secretaryApi(playwright, baseURL!);
  const tag = uid().toUpperCase();
  const d = await createDiscipline(sec, `A1FE${tag}`);
  const period = `A1V-F14 ${tag}`;
  const off = await createOffering(sec, d.id, period, 2);
  for (const s of [s1, s2]) await setProfile(sec, s.id, 10, 7, []);
  const c = await createCycle(sec, period);
  for (const s of [s1, s2]) await ok((await apiLogin(playwright, baseURL!, s.email, NEW_PASSWORD)).post("/api/student/applications", { data: { offeringId: off.id } }), "apply");
  await closeAndRun(sec, c.id);
  await ok(sec.post(`/api/cycles/${c.id}/publication`), "publish");
  await ok(sec.patch(`/api/offerings/${off.id}`, { data: { seatCapacity: 1 } }), "cut capacity");
  const res = await ok<any>(sec.get(`/api/cycles/${c.id}/results`), "results");
  const o = res.offerings.find((x: any) => x.offeringId === off.id);
  expect(o.enrolled).toHaveLength(2);
  expect(o.availableSeats).toBeGreaterThanOrEqual(o.enrolled.length);
});

test("A1-F15 Results shows the enrolled and rejected counts per offering (R-128.2, R-128.3)", async ({ page }) => {
  await signInAs(page, SECRETARY, seedPassword());
  const cycleId = "00000000-0000-4000-8000-000000000015";
  await page.route((u) => u.pathname === "/api/cycles", (r) =>
    json(r, { items: [{ id: cycleId, cycleNumber: 1, academicPeriod: "A1 stub", applicationStartAt: "2026-11-01T00:00:00.000Z", applicationEndAt: "2026-11-20T00:00:00.000Z", decisionActionDate: null, status: "closed" }], page: 1, pageSize: 50, total: 1 }));
  const enrolled = (n: number) => ({ applicationId: `e${n}`, studentId: `E${n}`, name: `Enrolled ${n}`, rankPosition: n, completedCredits: 10, gradeAverage: 7, submittedAt: "2026-11-02T00:00:00.000Z" });
  await page.route((u) => u.pathname === `/api/cycles/${cycleId}/results`, (r) =>
    json(r, { cycleId, cycleStatus: "closed", latestRun: { id: "r1", cycleId, status: "completed_unpublished", startedAt: "2026-11-21T10:00:00.000Z", completedAt: "2026-11-21T10:00:01.000Z", failureMessage: null }, resultsRunStatus: "completed_unpublished",
      offerings: [{ offeringId: "o1", disciplineCode: "A1STUB", sectionCode: "A", seatCapacity: 2, availableSeats: 2, remainingSeats: 0, enrolled: [enrolled(1), enrolled(2)], rejected: [{ applicationId: "x3", studentId: "R3", name: "Rejected 3", rankPosition: 3, reason: "no_seats_rank_too_low" }] }] }));
  await page.goto(`/secretary/results?cycleId=${cycleId}`);
  const main = page.locator("main");
  // a count, not a rank ("#2 Enrolled 2 (E2)" is a row, not a count)
  await expect(main).toContainText(/Enrolled\s*[:(]\s*2\b|(?<!#)\b2\s+enrolled(?!\s+\d)/i);
  await expect(main).toContainText(/Rejected\s*[:(]\s*1\b|(?<!#)\b1\s+rejected(?!\s+\d)/i);
});

test("A1-F16 A list whose request fails with a server error offers Retry (lists and the session check)", async ({ page }) => {
  await signInAs(page, SECRETARY, seedPassword());
  const fail = (r: any) => json(r, { code: "INTERNAL_ERROR", message: "Something went wrong. Try again." }, 500);
  for (const [path, api] of [["/secretary/cycles", "/api/cycles"], ["/secretary/disciplines", "/api/disciplines"], ["/secretary/audit-log", "/api/audit-log"]] as const) {
    const handler = (r: any) => fail(r);
    await page.route((u) => u.pathname === api, handler);
    await page.goto(path);
    await expect(page.getByText("Something went wrong. Try again.").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" }), `${path} offers Retry`).toBeVisible();
    await page.unroute((u) => u.pathname === api);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});

test("A1-F17 The web app serves security headers and a favicon (no console 404 on every page)", async ({ request }) => {
  const home = await request.get("/sign-in");
  const h = home.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(Boolean(h["x-frame-options"]) || /frame-ancestors/.test(h["content-security-policy"] ?? "")).toBe(true);
  const fav = await request.get("/favicon.ico");
  expect(fav.status()).toBeLessThan(400);
});
