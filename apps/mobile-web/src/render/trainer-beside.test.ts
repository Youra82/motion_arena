import { describe, expect, it } from "vitest";
import { besideFit, coverFit } from "./draw";
import { trainerSpot } from "./trainer-beside";
import { ringRadius } from "./trainer-ring";

const shadowBoxing = { size: [364, 763] as [number, number], standPx: 670, anchorX: 267.2, ringPx: 240.6 };
// breiteste Übung: liegend, Arme über den Kopf gestreckt (Schiffchen, Superman)
const wide = { size: [630, 280] as [number, number], standPx: 505, anchorX: 315, ringPx: 303 };

describe("Trainer im Kamerabild", () => {
  it("steht fest an seinem Platz: gleiche Ansicht → immer dieselbe Stelle", () => {
    const v = { cw: 828, ch: 1792 };
    const f = { ox: 0, oy: 430, dw: 828, dh: 466 };
    const a = trainerSpot(v, f, shadowBoxing);
    expect(trainerSpot(v, f, shadowBoxing)).toEqual(a);
    expect(a.x).toBeGreaterThan(v.cw / 2); // rechts im Bild
  });

  it("Handy hochkant: rechts neben der Bildmitte, Füße und Ring über den Knöpfen", () => {
    const v = { cw: 828, ch: 1792 };
    const f = { ox: 0, oy: 160, dw: 828, dh: 1472 };
    const bar = 1323; // Oberkante der Knöpfe (iPhone)
    const armCircles = { size: [720, 780] as [number, number], standPx: 660, anchorX: 360, ringPx: 80 };
    for (const meta of [shadowBoxing, armCircles, wide]) {
      const p = trainerSpot(v, f, meta, bar);
      const ring = ringRadius(meta) * p.height;
      expect(p.x).toBeGreaterThan(v.cw * (meta === wide ? 0.5 : 0.64)); // liegend so weit nach links wie nötig
      expect(p.feetY + ring * 0.2).toBeLessThan(bar);
      expect(p.feetY - p.height * 1.2).toBeGreaterThan(0);
    }
  });

  it("Kamerabild hochkant rückt nach links und füllt den Schirm; Querbild bleibt ganz sichtbar", () => {
    const v = { cw: 828, ch: 1792, sw: 720, sh: 1280, mirror: true, fit: "contain" as const };
    const f = besideFit(v);
    expect(f.ox + f.dw / 2).toBeLessThan(v.cw * 0.45);
    expect(f.ox).toBeLessThanOrEqual(0);
    expect(f.ox + f.dw).toBeCloseTo(v.cw);
    expect(f.dh).toBeGreaterThanOrEqual(v.ch - 1);
    const landscape = { ...v, sw: 1280, sh: 720 };
    expect(besideFit(landscape)).toEqual(coverFit(landscape));
  });

  it("in jeder Übung gleich groß und auf derselben Bodenlinie, auch gespiegelt", () => {
    for (const [v, f] of [
      [{ cw: 828, ch: 1792 }, { ox: 0, oy: 160, dw: 828, dh: 1472 }],
      [{ cw: 1600, ch: 900 }, { ox: 0, oy: 0, dw: 1600, dh: 900 }],
    ] as const) {
      const a = trainerSpot(v, f, shadowBoxing);
      for (const p of [trainerSpot(v, f, wide), trainerSpot(v, f, wide, v.ch, true), trainerSpot(v, f, shadowBoxing, v.ch, true)]) {
        expect(p.height).toBeCloseTo(a.height);
        expect(p.feetY).toBeCloseTo(a.feetY);
      }
    }
  });

  it("Figur und Leuchtring bleiben ganz im Bild, auch bei breiten Übungen", () => {
    for (const v of [{ cw: 828, ch: 1792 }, { cw: 1600, ch: 900 }]) {
      const f = v.cw > v.ch ? { ox: 0, oy: 0, dw: 1600, dh: 900 } : { ox: 0, oy: 430, dw: 828, dh: 466 };
      for (const meta of [shadowBoxing, wide]) {
        const p = trainerSpot(v, f, meta);
        const s = p.height / meta.standPx;
        const ring = ringRadius(meta) * p.height;
        expect(p.x - Math.max(meta.anchorX * s, ring)).toBeGreaterThanOrEqual(0);
        expect(p.x + Math.max((meta.size[0] - meta.anchorX) * s, ring)).toBeLessThanOrEqual(v.cw);
      }
    }
  });
});
