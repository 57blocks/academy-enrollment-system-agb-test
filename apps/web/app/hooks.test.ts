import { describe, expect, it } from "vitest";
import type { Cycle } from "./api/services";
import { anyCycleProcessing } from "./hooks";

const cycle = (i: number, status: Cycle["status"]): Cycle => ({ id: `c${i}`, cycleNumber: 1, academicPeriod: `P${i}`, applicationStartAt: "", applicationEndAt: "", decisionActionDate: null, status });

/** 120 cycles over pages of 50; the one in `processingAt` (0-based) is processing. */
const fakeList = (processingAt: number | null) => {
  const all = Array.from({ length: 120 }, (_, i) => cycle(i, i === processingAt ? "decision_processing" : "closed"));
  const calls: number[] = [];
  const list = async (page: number) => {
    calls.push(page);
    return { items: all.slice((page - 1) * 50, page * 50), page, pageSize: 50, total: all.length };
  };
  return { list, calls };
};

describe("anyCycleProcessing", () => {
  it("finds a processing cycle that is past the first page", async () => {
    const { list, calls } = fakeList(105);
    expect(await anyCycleProcessing(list)).toBe(true);
    expect(calls).toEqual([1, 2, 3]);
  });
  it("is false after walking every page when none is processing", async () => {
    const { list, calls } = fakeList(null);
    expect(await anyCycleProcessing(list)).toBe(false);
    expect(calls).toEqual([1, 2, 3]);
  });
});
