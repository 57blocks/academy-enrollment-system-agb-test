import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  Client, ana, makeApplication, makeCycle, makeOffering, makeStudent, prisma, secretary, seedDiscipline, startApp, stopApps, uid,
} from "../../test/helpers";

let app: FastifyInstance;
let sec: Client;
beforeAll(async () => {
  app = await startApp();
  sec = await secretary(app);
});
afterAll(stopApps);

const put = (studentId: string, over: Record<string, unknown> = {}) =>
  sec.put(`/api/students/${studentId}/academic-profile`, { completedCredits: 60, gradeAverage: 7.8, completedDisciplineIds: [], ...over });

describe("academic profile API", () => {
  it("AT-017 PUT a needs-review student's profile {60, 7.8, [MATH101]} → reviewStatus complete; audit has completed_credits_changed", async () => {
    const math = await seedDiscipline("MATH101");
    const student = await makeStudent({ profile: { completedCredits: null, gradeAverage: 7.8, disciplineIds: [math.id] } });
    const res = await put(student.id, { completedDisciplineIds: [math.id] });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ studentId: student.id, completedCredits: 60, gradeAverage: 7.8, reviewStatus: "complete" });
    expect(res.body.completedDisciplines.map((d: any) => d.code)).toEqual(["MATH101"]);
    const audit = await prisma.auditLogEntry.findMany({ where: { objectId: student.id, actionType: "completed_credits_changed" } });
    expect(audit).toHaveLength(1);
    expect(audit[0].actorUserId).toBe("SEC001");
  });

  it("AT-018 PUT a profile with completedCredits null → needs_secretary_review, and decision-readiness of a Closed cycle where the student applied lists them as unresolved", async () => {
    const period = `P${uid()}`;
    const offering = await makeOffering({ academicPeriod: period });
    const cycle = await makeCycle({ academicPeriod: period, status: "closed" });
    const student = await makeStudent({ profile: { completedCredits: 100, gradeAverage: 8 } });
    await makeApplication({ studentId: student.id, offeringId: offering.id, cycleId: cycle.id });
    const before = await sec.get(`/api/cycles/${cycle.id}/decision-readiness`);
    expect(before.body).toMatchObject({ cycleId: cycle.id, canRun: true, unresolvedApplicants: [] });

    const res = await put(student.id, { completedCredits: null });
    expect(res.status).toBe(200);
    expect(res.body.reviewStatus).toBe("needs_secretary_review");
    const after = await sec.get(`/api/cycles/${cycle.id}/decision-readiness`);
    expect(after.status).toBe(200);
    expect(after.body.canRun).toBe(false);
    expect(after.body.unresolvedApplicants.map((u: any) => u.studentId)).toEqual([student.id]);
  });

  it("AT-020 PUT /api/students/S001/academic-profile as a Student → 403 FORBIDDEN and the profile is unchanged", async () => {
    const before = await prisma.academicProfile.findUniqueOrThrow({ where: { studentId: "S001" } });
    const student = await ana(app);
    const res = await student.put("/api/students/S001/academic-profile", { completedCredits: 1, gradeAverage: 1, completedDisciplineIds: [] });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("FORBIDDEN");
    const anonymous = await new Client(app).put("/api/students/S001/academic-profile", { completedCredits: 1, gradeAverage: 1, completedDisciplineIds: [] });
    expect(anonymous.status).toBe(401);
    const after = await prisma.academicProfile.findUniqueOrThrow({ where: { studentId: "S001" } });
    expect(after.completedCredits).toBe(before.completedCredits);
    expect(String(after.gradeAverage)).toBe(String(before.gradeAverage));
    expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime());
  });

  it("AT-021 completedCredits −1 and 10.5 → 400 “Completed credits must be a whole number of 0 or more.”, 0 → 200; gradeAverage −0.1 and 10.01 → 400 “Grade average must be between 0 and 10.”, 0 and 10 → 200", async () => {
    const student = await makeStudent();
    for (const completedCredits of [-1, 10.5]) {
      const res = await put(student.id, { completedCredits });
      expect(res.status).toBe(400);
      expect(res.body.fieldErrors).toContainEqual({ field: "completedCredits", message: "Completed credits must be a whole number of 0 or more." });
    }
    expect((await put(student.id, { completedCredits: 0 })).status).toBe(200);
    for (const gradeAverage of [-0.1, 10.01]) {
      const res = await put(student.id, { gradeAverage });
      expect(res.status).toBe(400);
      expect(res.body.fieldErrors).toContainEqual({ field: "gradeAverage", message: "Grade average must be between 0 and 10." });
    }
    expect((await put(student.id, { gradeAverage: 0 })).status).toBe(200);
    expect((await put(student.id, { gradeAverage: 10 })).status).toBe(200);
    const stored = await prisma.academicProfile.findUniqueOrThrow({ where: { studentId: student.id } });
    expect(Number(stored.gradeAverage)).toBe(10);
    expect(stored.completedCredits).toBe(60);
  });
});
