import { describe, expect, it } from "vitest";
import { ClipClock, clipFile, clipFolder, clipIndex, clipView } from "./trainer-clips";

describe("Trainer-Bildschleifen", () => {
  it("Pfade: Kniebeuge wie bisher, Übungen im eigenen Ordner", () => {
    expect(clipFolder("lukas", "squat")).toBe("arena/renders/lukas/");
    expect(clipFile("squat", 5)).toBe("squat_005.webp");
    expect(clipFolder("lukas", "march")).toBe("arena/renders/lukas/march/");
    expect(clipFile("march", 7)).toBe("f_07.webp");
  });

  it("Schleife läuft im Takt reihum", () => {
    const meta = { frames: [0, 1, 2, 3], mode: "loop" as const, cycle: 2 };
    expect([0, 500, 1000, 1500, 1999, 2000].map((ms) => clipIndex(meta, ms))).toEqual([0, 1, 2, 3, 3, 0]);
  });

  it("Hin und zurück endet wieder am Anfang", () => {
    const meta = { frames: [0, 1, 2, 3, 4], mode: "pingpong" as const, cycle: 2 };
    expect([0, 500, 1000, 1500, 2000].map((ms) => clipIndex(meta, ms))).toEqual([0, 2, 4, 2, 0]);
  });

  it("Halten zeigt immer dasselbe Bild", () => {
    expect(clipIndex({ frames: [0], mode: "hold", cycle: 1 }, 12345)).toBe(0);
  });

  it("Halbe Kniebeuge nutzt die Kniebeuge-Bilder bis 50 %", () => {
    expect(clipView({ id: "half-squat", ms: 0 })).toEqual({ kind: "squat", depth: 0 });
    const tief = clipView({ id: "half-squat", ms: 1500 });
    expect(tief.kind).toBe("squat");
    expect(tief.kind === "squat" && tief.depth).toBeCloseTo(50);
    expect(clipView({ id: "plank", ms: 10 })).toEqual({ kind: "clip", id: "plank", ms: 10 });
  });

  it("Uhr zählt zwischen den Messwerten weiter – aber nur im laufenden Satz und höchstens 400 ms", () => {
    const c = new ClipClock();
    expect(c.value(1000, true, 0)).toBe(1000);
    expect(c.value(1000, true, 150)).toBe(1150);
    expect(c.value(1000, true, 5000)).toBe(1400);
    expect(c.value(1200, true, 5100)).toBe(1200);
    expect(c.value(1200, false, 5300)).toBe(1200);
  });
});
