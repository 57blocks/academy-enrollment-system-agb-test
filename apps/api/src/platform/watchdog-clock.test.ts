import { afterAll, describe, expect, it } from "vitest";
import { makeCycle, prisma, startApp, stopApps, uid } from "../../test/helpers";

afterAll(stopApps);

describe("decision watchdog uses the app's injected clock", () => {
  it("the startup pass fails a run that is stale by the injected clock, not by the wall clock", async () => {
    const cycle = await makeCycle({ academicPeriod: `WD ${uid()}`, status: "decision_processing" });
    const secretaryUser = await prisma.user.findFirstOrThrow({ where: { role: "secretary" } });
    const run = await prisma.decisionRun.create({
      data: { cycleId: cycle.id, status: "processing", triggeredById: secretaryUser.id, isRerun: false, startedAt: new Date() },
    });

    // Wall-clock the run is brand new; the injected clock says 11 minutes have passed.
    await startApp({ clock: () => new Date(Date.now() + 11 * 60_000) });

    expect((await prisma.decisionRun.findUniqueOrThrow({ where: { id: run.id } })).status).toBe("failed");
    expect((await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: cycle.id } })).status).toBe("closed");
  });
});
