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
    // Kniebeuge im Takt: oben – nach 1,5 s ganz unten – nach 3 s wieder oben
    expect(clipView({ id: "squat", ms: 0 })).toEqual({ kind: "squat", depth: 0 });
    const unten = clipView({ id: "squat", ms: 1500 });
    expect(unten.kind === "squat" && unten.depth).toBeCloseTo(100);
    const oben = clipView({ id: "squat", ms: 3000 });
    expect(oben.kind === "squat" && oben.depth).toBeCloseTo(0);
    const tief = clipView({ id: "half-squat", ms: 1500 });
    expect(tief.kind).toBe("squat");
    expect(tief.kind === "squat" && tief.depth).toBeCloseTo(50);
    expect(clipView({ id: "plank", ms: 10 })).toEqual({ kind: "clip", id: "plank", ms: 10 });
  });

  it("Uhr läuft im Satz gleichmäßig weiter, auch wenn Messwerte ausbleiben; springt nur bei großer Abweichung", () => {
    const c = new ClipClock();
    expect(c.value(1000, true, 0)).toBe(1000);
    expect(c.value(1000, true, 150)).toBe(1150);
    // Messwerte bleiben aus (iPhone ausgelastet): die Uhr läuft gleichmäßig weiter statt anzuhalten
    expect(c.value(1000, true, 700)).toBe(1700);
    // verspäteter Messwert (aufgenommen bei 600 ms, angekommen bei 800 ms): kein Rücksprung, kein Satz nach vorn
    expect(c.value(1600, true, 800)).toBe(1800);
    expect(c.value(1600, true, 816)).toBe(1816);
    // Pause: steht auf dem Messwert
    expect(c.value(1900, false, 900)).toBe(1900);
    expect(c.value(1900, false, 3000)).toBe(1900);
    // Weiter: läuft ab dem Messwert
    expect(c.value(1900, true, 3000)).toBe(1900);
    expect(c.value(1900, true, 3100)).toBe(2000);
    // neuer Satz (Bewegungszeit wieder bei 0): springt sofort mit
    expect(c.value(0, true, 3200)).toBe(0);
    expect(c.value(0, true, 3300)).toBe(100);
  });
});
