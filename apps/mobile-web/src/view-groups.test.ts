import { describe, expect, it } from "vitest";
import { VIEW_GROUPS, VIEW_MODES } from "./view-modes";

describe("Ansichtsgruppen", () => {
  it("jede Ansicht steht in genau einer Gruppe", () => {
    const grouped = VIEW_GROUPS.flatMap((g) => g.ids);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual(VIEW_MODES.map((m) => m.id).sort());
  });
});
