import { describe, expect, it } from "vitest";
import { SETTLED_MS, trainerWay, type LastSet } from "./way";

const last = (o: Partial<LastSet> = {}): LastSet => ({ ex: "crunch", mirror: false, cut: false, up: 3000, ...o });

describe("Weg des Trainers zwischen Stand und Übung", () => {
  it("steht im Countdown, geht danach in Position und ist vor dem Satz unten", () => {
    expect(trainerWay("crunch", 3000, 0, null, null)).toMatchObject({ part: "hin", ms: 0, moving: false });
    expect(trainerWay("crunch", 3000, 7750, 2250, null)).toMatchObject({ part: "hin", ms: 1000, moving: true });
    expect(trainerWay("crunch", 3000, 10_000 - SETTLED_MS, SETTLED_MS, null).ms).toBe(3000);
  });

  it("steht nach dem Satz auf und bleibt die ganze Pause stehen", () => {
    expect(trainerWay("pushup", 3000, 500, null, last())).toMatchObject({ ex: "crunch", part: "auf", ms: 500, moving: true });
    for (const t of [3100, 15_000, 29_900]) expect(trainerWay("pushup", 3000, t, null, last())).toMatchObject({ ex: "pushup", part: "hin", ms: 0, moving: false });
  });

  it("steht auf derselben Seite auf, auf der der Satz endete", () => {
    expect(trainerWay("pushup", 3000, 0, null, last({ mirror: true })).mirror).toBe(true);
    expect(trainerWay("pushup", 3000, 5000, null, last({ mirror: true })).mirror).toBeUndefined();
  });

  it("wartet ohne Automatik im Stand", () => {
    expect(trainerWay("crunch", 3000, 1000, null, last())).toMatchObject({ part: "auf", ms: 1000 });
    expect(trainerWay("crunch", 3000, 60_000, null, last())).toMatchObject({ part: "hin", ms: 0, moving: false });
  });

  it("zeigt ohne eigenen Weg einfach die Ausgangslage", () => {
    expect(trainerWay("inchworm", 0, 0, 10_000, null)).toMatchObject({ ex: "inchworm", ms: 0, moving: false });
  });
});
