import { describe, expect, it } from "vitest";
import { fromLocalInput, keepIsoIfUnchanged, toLocalInput } from "./ui";

describe("keepIsoIfUnchanged", () => {
  const withSeconds = "2026-03-01T10:00:45.000Z";

  it("keeps the stored value (seconds included) when the input was not edited", () => {
    expect(keepIsoIfUnchanged(toLocalInput(withSeconds), withSeconds)).toBe(withSeconds);
  });

  it("converts the input when the user changed it", () => {
    const edited = "2026-03-02T11:30";
    expect(keepIsoIfUnchanged(edited, withSeconds)).toBe(fromLocalInput(edited));
  });

  it("converts the input when there is no stored value", () => {
    expect(keepIsoIfUnchanged("2026-03-02T11:30", null)).toBe(fromLocalInput("2026-03-02T11:30"));
  });
});
