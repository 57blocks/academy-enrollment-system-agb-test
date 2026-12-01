import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, bruno, closeCreatedOpenCycles, makeClosedScenario, makeCycle, makeOffering, prisma, rounds, secretary, startApp, stopApps,
  uid, waitForNoProcessingRun, waitForRun,
} from "../../test/helpers";

let app: FastifyInstance;
let sec: Client;
let student: Client;
beforeAll(async () => {
  await waitForNoProcessingRun();
  app = await startApp({ decisionJobDelayMs: 250 });
  sec = await secretary(app);
  student = await bruno(app);
});
afterAll(async () => {
  await closeCreatedOpenCycles();
  await stopApps();
});
afterEach(waitForNoProcessingRun);

describe("concurrency (each round builds fresh data and fires both requests at once)", () => {
  it(`AT-082 start a run ∥ PATCH offering seat capacity → in every round the PATCH either commits before the lock or gets 423; no capacity change while the run is processing`, async () => {
    for (let i = 0; i < rounds(); i++) {
      const s = await makeClosedScenario({ seats: 1 });
      const [started, patch] = await Promise.all([
        sec.post(`/api/cycles/${s.cycle.id}/decision-runs`),
        sec.patch(`/api/offerings/${s.offering.id}`, { seatCapacity: 7 }),
      ]);
      expect(started.status, `round ${i}`).toBe(202);
      expect([200, 423], `round ${i}: PATCH ${patch.raw}`).toContain(patch.status);
      const capacity = (await prisma.offering.findUniqueOrThrow({ where: { id: s.offering.id } })).seatCapacity;
      expect(capacity, `round ${i}`).toBe(patch.status === 200 ? 7 : 1); // committed only if it was not refused
      if (patch.status === 423) {
        expect(patch.body.code).toBe("EDIT_LOCKED");
        expect(await prisma.auditLogEntry.count({ where: { objectId: s.offering.id } })).toBe(0);
      }
      // while the run is still processing the lock row exists, and a late PATCH is refused
      const during = await sec.patch(`/api/offerings/${s.offering.id}`, { seatCapacity: 9 });
      expect(during.status, `round ${i} (during)`).toBe(423);
      await waitForRun(sec, started.body.id);
      expect(await prisma.editLock.count()).toBe(0);
    }
  });

  it("AT-083 close the cycle ∥ POST application → no application is created after the cycle became closed", async () => {
    for (let i = 0; i < rounds(); i++) {
      const period = `P${uid()}`;
      const offering = await makeOffering({ academicPeriod: period });
      const cycle = await makeCycle({ academicPeriod: period, status: "open_for_applications" });
      const [apply, close] = await Promise.all([
        student.post("/api/student/applications", { offeringId: offering.id }),
        sec.patch(`/api/cycles/${cycle.id}/status`, { status: "closed" }),
      ]);
      expect(close.status, `round ${i}`).toBe(200);
      expect([201, 409], `round ${i}: ${apply.raw}`).toContain(apply.status);
      const count = await prisma.application.count({ where: { cycleId: cycle.id } });
      expect(count, `round ${i}`).toBe(apply.status === 201 ? 1 : 0);
      if (apply.status === 409) expect(apply.body.message).toBe("Applications are not open for this cycle.");
      // once closed, a further apply is always refused
      const late = await student.post("/api/student/applications", { offeringId: offering.id });
      expect(late.status).toBe(409);
      expect(await prisma.application.count({ where: { cycleId: cycle.id } })).toBe(count);
    }
  });

  it("AT-084 publish ∥ rerun on the same cycle → never both a published cycle and a processing run; the loser gets 409", async () => {
    for (let i = 0; i < rounds(); i++) {
      const s = await makeClosedScenario({ seats: 1 });
      const first = await sec.post(`/api/cycles/${s.cycle.id}/decision-runs`);
      expect(first.status).toBe(202);
      await waitForRun(sec, first.body.id);

      const [publication, rerun] = await Promise.all([
        sec.post(`/api/cycles/${s.cycle.id}/publication`),
        sec.post(`/api/cycles/${s.cycle.id}/decision-runs`),
      ]);
      const published = [200, 201].includes(publication.status);
      const rerunStarted = rerun.status === 202;
      expect(Number(published) + Number(rerunStarted), `round ${i}: publication ${publication.status} / rerun ${rerun.status}`).toBe(1);
      if (published) expect(rerun.status).toBe(409);
      else expect(publication.status).toBe(409);

      const cycle = await prisma.enrollmentCycle.findUniqueOrThrow({ where: { id: s.cycle.id } });
      const processing = await prisma.decisionRun.count({ where: { cycleId: s.cycle.id, status: "processing" } });
      expect(cycle.status === "results_published" && processing > 0, `round ${i}: published cycle with a processing run`).toBe(false);
      if (rerunStarted) await waitForRun(sec, rerun.body.id);
    }
  });
});
