import { z } from "zod";
import { text } from "./helpers";

export const MSG = {
  number: "Cycle number must be 1, 2, or 3.",
  endAfterStart: "Application end must be after application start.",
  period: "Enter the academic period.",
  date: "Enter a valid date and time.",
};
const instant = z.string({ invalid_type_error: MSG.date, required_error: MSG.date }).datetime({ offset: true, message: MSG.date });
const cycleNumber = z.number({ invalid_type_error: MSG.number, required_error: MSG.number }).int(MSG.number).min(1, MSG.number).max(3, MSG.number);

export const cycleCreateSchema = z
  .object({
    cycleNumber,
    academicPeriod: text(MSG.period, 50),
    applicationStartAt: instant,
    applicationEndAt: instant,
    decisionActionDate: instant.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (new Date(v.applicationEndAt) <= new Date(v.applicationStartAt)) ctx.addIssue({ code: "custom", path: ["applicationEndAt"], message: MSG.endAfterStart });
  });

export const cycleUpdateSchema = z.object({
  cycleNumber: cycleNumber.optional(),
  academicPeriod: text(MSG.period, 50).optional(),
  applicationStartAt: instant.optional(),
  applicationEndAt: instant.optional(),
  decisionActionDate: instant.nullable().optional(),
});

export const cycleStatusSchema = z.object({
  status: z.enum(["open_for_applications", "closed"], { errorMap: () => ({ message: "Choose whether to open or to close applications." }) }),
});
