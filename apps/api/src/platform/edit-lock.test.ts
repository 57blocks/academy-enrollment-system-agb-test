import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { Client, PRD_COPY, makeCycle, makeDiscipline, makeOffering, makeStudent, prisma, secretary, startApp, stopApps, uid, waitForNoProcessingRun } from "../../test/helpers";

let app: FastifyInstance;
let sec: Client;
beforeAll(async () => {
  await waitForNoProcessingRun();
  app = await startApp();
  sec = await secretary(app);
});
afterAll(stopApps);
afterEach(async () => {
  await prisma.editLock.deleteMany();
});

describe("global edit lock (INV-005, DEC-009)", () => {
  it("AT-040 while edit_locks holds a row, PATCH offering / discipline / cycle and PUT profile → 423 EDIT_LOCKED “Editing is locked while decision processing is in progress.”; after release the same PATCH → 200", async () => {
    const offering = await makeOffering({ academicPeriod: `P${uid()}`, seatCapacity: 2 });
    const discipline = await makeDiscipline();
    const cycle = await makeCycle({ academicPeriod: `P${uid()}` });
    const student = await makeStudent();
    const writes = {
      offering: () => sec.patch(`/api/offerings/${offering.id}`, { seatCapacity: 5 }),
      discipline: () => sec.patch(`/api/disciplines/${discipline.id}`, { name: "Renamed" }),
      cycle: () => sec.patch(`/api/cycles/${cycle.id}`, { cycleNumber: 2 }),
      profile: () => sec.put(`/api/students/${student.id}/academic-profile`, { completedCredits: 5, gradeAverage: 5, completedDisciplineIds: [] }),
      createDiscipline: () => sec.post("/api/disciplines", { code: `L${uid()}`, name: "n", creditValue: 1, prerequisiteIds: [] }),
    };
    await prisma.editLock.create({ data: { id: "global", decisionRunId: "00000000-0000-4000-8000-000000000000" } });
    for (const [name, write] of Object.entries(writes)) {
      const res = await write();
      expect(res.status, name).toBe(423);
      expect(res.body.code, name).toBe("EDIT_LOCKED");
      expect(res.body.message, name).toBe(PRD_COPY.editLocked);
    }
    expect((await prisma.offering.findUniqueOrThrow({ where: { id: offering.id } })).seatCapacity).toBe(2);
    expect((await prisma.discipline.findUniqueOrThrow({ where: { id: discipline.id } })).name).not.toBe("Renamed");

    await prisma.editLock.deleteMany();
    for (const name of ["offering", "discipline", "cycle", "profile"] as const) {
      expect((await writes[name]()).status, `${name} after release`).toBe(200);
    }
    expect((await writes.createDiscipline()).status).toBe(201);
  });
});
