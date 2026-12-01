import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../../test/helpers";

afterAll(async () => {
  await prisma.$disconnect();
});

// Every statement below must be refused by a CHECK constraint, so no row is changed.
const refused: [string, string][] = [
  ["seat_capacity 0", `UPDATE offerings SET seat_capacity = 0`],
  ["credit_value 0", `UPDATE disciplines SET credit_value = 0`],
  ["negative completed_credits", `UPDATE academic_profiles SET completed_credits = -1`],
  ["grade_average above 10", `UPDATE academic_profiles SET grade_average = 42`],
  ["grade_average below 0", `UPDATE academic_profiles SET grade_average = -0.5`],
  ["cycle_number 4", `UPDATE enrollment_cycles SET cycle_number = 4`],
  ["a discipline as its own prerequisite", `UPDATE discipline_prerequisites SET prerequisite_id = discipline_id`],
];

describe("database domain checks", () => {
  for (const [name, sql] of refused) {
    it(`refuses ${name}`, async () => {
      await expect(prisma.$executeRawUnsafe(sql)).rejects.toThrow(/check constraint|ck_/i);
    });
  }
});
