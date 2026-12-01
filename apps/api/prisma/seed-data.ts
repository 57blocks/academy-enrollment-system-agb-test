/** Fixed sample data of db:fresh (PRD sample users plus S004–S055, disciplines, periods, cycles in every state). */
export const SECRETARY = { id: "SEC001", name: "Marta Silva", email: "secretary@example.edu" };
export const NAMED_STUDENTS = [
  { id: "S001", name: "Ana Costa", email: "ana@example.edu" },
  { id: "S002", name: "Bruno Lima", email: "bruno@example.edu" },
  { id: "S003", name: "Clara Rocha", email: "clara@example.edu" },
];
export const studentId = (n: number) => `S${String(n).padStart(3, "0")}`;
export const INACTIVE_STUDENT = { id: "S900", name: "Inactive Student", email: "inactive@example.edu" };

export const FIXED_DISCIPLINES = [
  { code: "MATH101", name: "Calculus I", creditValue: 4, prerequisites: [] as string[] },
  { code: "CS201", name: "Data Structures", creditValue: 4, prerequisites: ["MATH101"] },
  { code: "CS301", name: "Algorithms", creditValue: 4, prerequisites: ["CS201"] },
];
export const extraDiscipline = (n: number) => ({ code: `ELEC${String(n).padStart(3, "0")}`, name: `Elective ${n}`, creditValue: 2 + (n % 3), prerequisites: [] as string[] });
