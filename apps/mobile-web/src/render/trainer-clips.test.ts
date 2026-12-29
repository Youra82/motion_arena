import { describe, expect, it } from "vitest";
import { ClipClock, clipFile, clipFolder, clipIndex, clipView, ClipFade, wayClip } from "./trainer-clips";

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

  it("Haltung: hinein, in der Endstellung bleiben (nur sachtes Atmen) und wieder heraus", () => {
    const meta = { frames: Array.from({ length: 101 }, (_, i) => i), mode: "pingpong" as const, cycle: 15, hold: 7 };
    const at = Array.from({ length: 1500 }, (_, i) => clipIndex(meta, i * 10));
    expect(at[0]).toBe(0);
    expect(Math.min(...at.slice(400, 1100))).toBeGreaterThanOrEqual(95);
    expect(at[400]).toBe(100);
    expect(at[1499]).toBeLessThanOrEqual(1);
    expect(Math.max(...at.slice(1).map((v, i) => Math.abs(v - at[i]!)))).toBeLessThanOrEqual(1); // kein Sprung
  });

  it("Halten zeigt immer dasselbe Bild", () => {
    expect(clipIndex({ frames: [0], mode: "hold", cycle: 1 }, 12345)).toBe(0);
  });

  it("Kniebeuge und halbe Kniebeuge laufen als Video-Schleife (keine Einzelbilder je Tiefe mehr)", () => {
    expect(clipView({ id: "squat", ms: 1500 })).toEqual({ kind: "clip", id: "squat-video", ms: 1500, back: false });
    expect(clipView({ id: "half-squat", ms: 0 })).toEqual({ kind: "clip", id: "half-squat", ms: 0, back: false });
    expect(clipView({ id: "plank", ms: 10 })).toEqual({ kind: "clip", id: "plank", ms: 10, back: false });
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

describe("Weg Stand → Ausgangslage", () => {
  const meta = { frames: Array.from({ length: 11 }, (_, i) => i), mode: "once" as const, cycle: 2 };

  it("läuft einmal durch und bleibt am Ende stehen, rückwärts = aufstehen", () => {
    expect([0, 1000, 2000, 9000].map((ms) => clipIndex(meta, ms))).toEqual([0, 5, 10, 10]);
    expect([0, 1000, 2000, 9000].map((ms) => clipIndex(meta, ms, true))).toEqual([10, 5, 0, 0]);
  });

  it("liegt je Übung in einem eigenen Ordner; der Raupengang beginnt schon in der Standhaltung", () => {
    expect(wayClip("crunch")).toBe("auf/crunch");
    expect(wayClip("squat")).toBe("auf/squat-video");
    expect(wayClip("inchworm")).toBe("inchworm");
  });

  it("blendet beim Wechsel an eine andere Stelle um, statt zu springen", () => {
    const f = new ClipFade();
    const a = { id: "crunch", ms: 0 }, b = { id: "pushup", ms: 0 };
    expect(f.apply("crunch|", a, 0).fade).toBeUndefined();
    expect(f.apply("pushup|", b, 1000)).toMatchObject({ id: "crunch", fade: 1 });
    expect(f.apply("pushup|", b, 1100).fade).toBeCloseTo(0.5);
    expect(f.apply("pushup|", b, 1200)).toMatchObject({ id: "pushup", fade: 0 });
    expect(f.apply("pushup|", b, 1300).fade).toBeCloseTo(0.5);
    expect(f.apply("pushup|", b, 1500).fade).toBeUndefined();
    // Seitenwechsel im Satz blendet selbst – nicht doppelt
    expect(f.apply("pushup|m", b, 2000, f.on("pushup")).fade).toBeUndefined();
  });
});
