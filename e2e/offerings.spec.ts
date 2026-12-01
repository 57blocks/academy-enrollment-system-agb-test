import { SECRETARY, expect, expectToast, localDateTime, selectByText, signIn, test, uid } from "./fixtures";

test.describe("save feedback (Secretary)", () => {
  test("AT-015 Secretary saves an offering, a cycle and a student profile → app-toast shows “Offering saved.”, “Cycle saved.” and “Student academic data saved.” respectively", async ({ page }) => {
    const tag = uid();
    await signIn(page, SECRETARY);

    await page.goto("/secretary/offerings/new");
    await selectByText(page, "offering-detail-edit-discipline-select", "CS201");
    await page.getByTestId("offering-detail-edit-academic-period-input").fill(`Toast ${tag}`);
    await page.getByTestId("offering-detail-edit-section-code-input").fill("T1");
    await page.getByTestId("offering-detail-edit-seat-capacity-input").fill("5");
    await page.getByTestId("offering-detail-edit-save-btn").click();
    await expectToast(page, "Offering saved.");

    await page.goto("/secretary/cycles/new");
    await page.getByTestId("cycle-detail-cycle-number-input").fill("1");
    await page.getByTestId("cycle-detail-academic-period-input").fill(`Toast ${tag}`);
    await page.getByTestId("cycle-detail-application-start-input").fill(localDateTime(1));
    await page.getByTestId("cycle-detail-application-end-input").fill(localDateTime(20));
    await page.getByTestId("cycle-detail-save-btn").click();
    await expectToast(page, "Cycle saved.");

    await page.goto("/secretary/students/S010");
    await page.getByTestId("student-academic-detail-edit-completed-credits-input").fill("50");
    await page.getByTestId("student-academic-detail-edit-grade-average-input").fill("7.5");
    await page.getByTestId("student-academic-detail-edit-save-btn").click();
    await expectToast(page, "Student academic data saved.");
  });
});
