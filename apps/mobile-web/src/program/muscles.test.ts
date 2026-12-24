import { ZONES } from "@motion-arena/motion-scoring";
import { describe, expect, it } from "vitest";
import { EXERCISES } from "./catalog";
import { EXERCISE_MUSCLES, trainedLevel, trainedLoad } from "./muscles";

const marked = (id: string) => ZONES.filter((z) => trainedLevel(id, z) !== "gering");

describe("Muskelmarkierung nach Übung", () => {
  it("kennt jede Übung des Katalogs (und keine anderen)", () => {
    expect(Object.keys(EXERCISE_MUSCLES).sort()).toEqual(EXERCISES.map((e) => e.id).sort());
  });
  it("markiert bei Bein- und Po-Übungen nur Beine und Po", () => {
    for (const e of EXERCISES.filter((x) => x.area === "Beine" || x.area === "Po")) {
      expect(marked(e.id).length).toBeGreaterThan(0);
      expect(marked(e.id).filter((z) => !/^(oberschenkel|gesaess|wade)/.test(z)), e.id).toEqual([]);
    }
  });
  it("markiert bei Rumpf-Übungen den Rumpf und bei Armkreisen nur die Schultern", () => {
    for (const e of EXERCISES.filter((x) => x.area === "Rumpf")) expect(trainedLevel(e.id, "rumpf"), e.id).toBe("hoch");
    expect(marked("arm-circles")).toEqual(["schulterL", "schulterR"]);
  });
  it("markiert in der Pause nichts und bleibt ohne Messung leer", () => {
    expect(marked("")).toEqual([]);
    expect(trainedLoad("squat", null)).toBeNull();
  });
});
