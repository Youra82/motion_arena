import { describe, expect, it } from "vitest";
import { SETTLED_MS, trainerWay, type LastSet } from "./way";

const last = (o: Partial<LastSet> = {}): LastSet => ({ ex: "crunch", mirror: false, cut: false, up: 3000, ...o });

describe("Weg des Trainers zwischen Stand und Übung", () => {
  it("steht im Countdown und ist rechtzeitig vor dem Satz unten", () => {
    expect(trainerWay("crunch", 3000, 0, 10_000, null)).toMatchObject({ part: "hin", ms: 0, moving: false });
    expect(trainerWay("crunch", 3000, 7750, 2250, null)).toMatchObject({ part: "hin", ms: 1000, moving: true });
    expect(trainerWay("crunch", 3000, 10_000 - SETTLED_MS, SETTLED_MS, null).ms).toBe(3000);
  });

  it("steht nach dem Satz auf, wartet im Stand und geht zur nächsten Übung", () => {
    expect(trainerWay("pushup", 3000, 500, 29_500, last())).toMatchObject({ ex: "crunch", part: "auf", ms: 500, moving: true });
    expect(trainerWay("pushup", 3000, 3100, 26_900, last())).toMatchObject({ ex: "pushup", part: "hin", ms: 0, moving: false });
    expect(trainerWay("pushup", 3000, 29_000, 1000, last())).toMatchObject({ ex: "pushup", part: "hin", ms: 2250 });
  });

  it("steht auf derselben Seite auf, auf der der Satz endete", () => {
    expect(trainerWay("pushup", 3000, 0, 30_000, last({ mirror: true })).mirror).toBe(true);
    expect(trainerWay("pushup", 3000, 5000, 25_000, last({ mirror: true })).mirror).toBeUndefined();
  });

  it("bleibt bei sehr kurzer Pause unten, wenn dieselbe Übung weitergeht", () => {
    expect(trainerWay("crunch", 3000, 0, 5000, last())).toMatchObject({ part: "da", moving: false });
    // andere Übung: nicht hetzen – er steht gleich da und geht rechtzeitig hin
    expect(trainerWay("pushup", 3000, 0, 5000, last())).toMatchObject({ ex: "pushup", part: "hin", moving: false });
  });

  it("wartet ohne Automatik im Stand", () => {
    expect(trainerWay("crunch", 3000, 1000, null, last())).toMatchObject({ part: "auf", ms: 1000 });
    expect(trainerWay("crunch", 3000, 60_000, null, last())).toMatchObject({ part: "hin", ms: 0, moving: false });
  });

  it("zeigt ohne eigenen Weg einfach die Ausgangslage", () => {
    expect(trainerWay("inchworm", 0, 0, 10_000, null)).toMatchObject({ ex: "inchworm", ms: 0, moving: false });
  });
});
