import { SECRETARY, expect, listAll, page1, selectByText, signIn, stubApi, test, uid } from "./fixtures";

test.describe("disciplines (Secretary)", () => {
  test("AT-004 Disciplines page with zero disciplines shows disciplines-empty prompting creation, with a link to /secretary/disciplines/new", async ({ page }) => {
    await stubApi(page, "secretary", { "GET /api/disciplines": page1([]) });
    await page.goto("/secretary/disciplines");
    const empty = page.getByTestId("disciplines-empty");
    await expect(empty).toBeVisible();
    await expect(empty.locator('a[href="/secretary/disciplines/new"]')).toBeVisible();
    await expect(page.getByTestId("disciplines-row")).toHaveCount(0);
  });

  test("AT-007 Secretary edits a discipline name then clicks Cancel → app-discard-modal “Discard unsaved changes?”; Keep editing keeps the typed value; app-discard-confirm-btn returns to /secretary/disciplines and the stored name is unchanged", async ({ page, apiAs }) => {
    const api = await apiAs(SECRETARY);
    const first = (await (await api.get("/api/disciplines?pageSize=50")).json()).items[0];
    await signIn(page, SECRETARY);
    await page.goto(`/secretary/disciplines/${first.id}`);
    const name = page.getByTestId("discipline-detail-edit-name-input");
    await expect(name).toHaveValue(first.name);

    await name.fill(`${first.name} (edited)`);
    await page.getByTestId("discipline-detail-edit-cancel-btn").click();
    const modal = page.getByTestId("app-discard-modal");
    await expect(modal).toContainText("Discard unsaved changes?");
    await modal.getByRole("button", { name: /keep editing/i }).click();
    await expect(modal).toBeHidden();
    await expect(name).toHaveValue(`${first.name} (edited)`);

    await page.getByTestId("discipline-detail-edit-cancel-btn").click();
    await page.getByTestId("app-discard-confirm-btn").click();
    await expect(page).toHaveURL(/\/secretary\/disciplines$/);
    const stored = await (await api.get(`/api/disciplines/${first.id}`)).json();
    expect(stored.name).toBe(first.name);
  });

  test("AT-008 Secretary signs in, creates discipline CS401 with prerequisite CS301 on /secretary/disciplines/new → app-toast “Discipline saved.” and the list shows it with prerequisite count 1", async ({ page, apiAs }) => {
    const code = `CS4${uid()}`.toUpperCase();
    await signIn(page, SECRETARY);
    await page.getByTestId("app-nav").getByRole("link", { name: "Disciplines", exact: true }).click();
    await page.getByTestId("disciplines-create-discipline-btn").click();
    await expect(page).toHaveURL(/\/secretary\/disciplines\/new$/);

    await page.getByTestId("discipline-detail-edit-code-input").fill(code);
    await page.getByTestId("discipline-detail-edit-name-input").fill("Distributed Systems");
    await page.getByTestId("discipline-detail-edit-credit-value-input").fill("4");
    await selectByText(page, "discipline-detail-edit-prerequisites-select", "CS301");
    await page.getByTestId("discipline-detail-edit-save-btn").click();
    await expect(page.getByTestId("app-toast")).toContainText("Discipline saved.");

    // the list (page in the URL, 50 per page) shows the new row
    const api = await apiAs(SECRETARY);
    const all = await listAll(api, "/api/disciplines");
    const created = all.find((d) => d.code === code);
    expect(created, "the discipline is stored").toBeTruthy();
    expect(created.prerequisiteCount).toBe(1);
    const position = all.findIndex((d) => d.code === code);
    await page.goto(`/secretary/disciplines?page=${Math.floor(position / 50) + 1}`);
    const row = page.getByTestId("disciplines-row").filter({ hasText: code });
    await expect(row).toBeVisible();
    await expect(row).toContainText("4"); // credit value
  });

  test("AT-087 the prerequisite picker with 55+ disciplines lists all of them (more than one API page)", async ({ page, apiAs }) => {
    const api = await apiAs(SECRETARY);
    const all = await listAll(api, "/api/disciplines");
    expect(all.length).toBeGreaterThanOrEqual(55);
    await signIn(page, SECRETARY);
    await page.goto("/secretary/disciplines/new");
    const picker = page.getByTestId("discipline-detail-edit-prerequisites-select");
    await expect(picker).toBeVisible();
    await expect(picker.locator('option:not([value=""])')).toHaveCount(all.length);
    // the 51st discipline (beyond the first API page) is selectable
    await selectByText(page, "discipline-detail-edit-prerequisites-select", all[50].code);
  });
});
