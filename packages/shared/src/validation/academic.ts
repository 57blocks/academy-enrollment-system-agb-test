import { z } from "zod";
import { COPY } from "../errors";
import { uuid } from "./helpers";

export const MSG = {
  creditsRequired: COPY.creditsRequired,
  gradeRequired: COPY.gradeRequired,
  credits: "Completed credits must be a whole number of 0 or more.",
  grade: "Grade average must be between 0 and 10.",
  creditsMax: "Completed credits must not exceed 100000.",
  disciplinesMax: "Select no more than 500 disciplines.",
};

export const profileSchema = z.object({
  completedCredits: z
    .number({ invalid_type_error: MSG.credits, required_error: MSG.credits })
    .int(MSG.credits)
    .min(0, MSG.credits)
    .max(100000, MSG.creditsMax)
    .nullable(),
  gradeAverage: z
    .number({ invalid_type_error: MSG.grade, required_error: MSG.grade })
    .min(0, MSG.grade)
    .max(10, MSG.grade)
    .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, MSG.grade) // up to 2 decimals (Q-011)
    .nullable(),
  completedDisciplineIds: z.array(uuid("Select valid disciplines."), { invalid_type_error: "Select valid disciplines.", required_error: "Select valid disciplines." }).max(500, MSG.disciplinesMax),
});
