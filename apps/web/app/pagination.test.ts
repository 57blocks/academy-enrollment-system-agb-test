import { describe, expect, it } from "vitest";
import { clampPage, pageCount } from "./pagination";

describe("clampPage", () => {
  it("pulls a page past the end back to the last page", () => {
    expect(clampPage(99, 51)).toBe(2);
    expect(clampPage(2, 50)).toBe(1); // rows were removed: a single page remains
    expect(clampPage(5, 0)).toBe(1);
  });
  it("leaves valid pages alone", () => {
    expect(clampPage(1, 120)).toBe(1);
    expect(clampPage(3, 120)).toBe(3);
  });
  it("counts pages", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(101)).toBe(3);
  });
});
