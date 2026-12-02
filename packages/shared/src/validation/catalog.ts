import { z } from "zod";
import { text, uuid } from "./helpers";

export const MSG = {
  code: "Enter a discipline code.",
  name: "Enter a discipline name.",
  credit: "Credit value must be a whole number of 1 or more.",
  creditRequired: "Enter the credit value.",
  seat: "Seat capacity must be a whole number of 1 or more.",
  seatRequired: "Enter the seat capacity.",
  section: "Enter the section code.",
  period: "Enter the academic period.",
  discipline: "Select a discipline for this offering.",
  prerequisites: "Select valid prerequisites.",
};

/** Missing (or null) → the PRD's "Enter the …" copy; present but not a whole number of 1 or more → `message`. */
const wholeAtLeast1 = (message: string, required: string) =>
  z.preprocess(
    (v) => (v === null ? undefined : v),
    z.number({ required_error: required, invalid_type_error: message }).int(message).min(1, message).max(100000, message),
  );

const prerequisiteIds = z.array(uuid(MSG.prerequisites), { invalid_type_error: MSG.prerequisites, required_error: MSG.prerequisites }).max(200);

export const disciplineCreateSchema = z.object({
  code: text(MSG.code, 20),
  name: text(MSG.name, 200),
  creditValue: wholeAtLeast1(MSG.credit, MSG.creditRequired),
  prerequisiteIds,
});
export const disciplineUpdateSchema = z.object({
  code: text(MSG.code, 20).optional(),
  name: text(MSG.name, 200).optional(),
  creditValue: wholeAtLeast1(MSG.credit, MSG.creditRequired).optional(),
  prerequisiteIds: prerequisiteIds.optional(),
});

export const offeringCreateSchema = z.object({
  disciplineId: uuid(MSG.discipline),
  academicPeriod: text(MSG.period, 50),
  sectionCode: text(MSG.section, 20),
  seatCapacity: wholeAtLeast1(MSG.seat, MSG.seatRequired),
});
export const offeringUpdateSchema = z.object({
  disciplineId: uuid(MSG.discipline).optional(),
  academicPeriod: text(MSG.period, 50).optional(),
  sectionCode: text(MSG.section, 20).optional(),
  seatCapacity: wholeAtLeast1(MSG.seat, MSG.seatRequired).optional(),
});
