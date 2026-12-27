import { LM, type Landmark } from "@motion-arena/shared";
import { describe, expect, it } from "vitest";
import { PersonSpot, besideHeight, measurePerson, noteTrainerLeft, splitLower, trainerBackPx } from "./beside-layout";

const body = (at: Partial<Record<keyof typeof LM, [number, number]>>): Landmark[] => {
  const lms: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }));
  for (const [k, p] of Object.entries(at)) lms[LM[k as keyof typeof LM]] = { x: p[0], y: p[1], z: 0, visibility: 1 };
  return lms;
};
const px = (p: Landmark) => [p.x, p.y] as const;
// gleiche Person, einmal stehend, einmal im Stütz (Körperhöhe ~100)
const standing = body({ NOSE: [50, 8], LEFT_SHOULDER: [58, 20], RIGHT_SHOULDER: [42, 20], LEFT_HIP: [54, 50], RIGHT_HIP: [46, 50], LEFT_KNEE: [54, 73], RIGHT_KNEE: [46, 73], LEFT_ANKLE: [54, 96], RIGHT_ANKLE: [46, 96] });
const plank = body({ NOSE: [2, 52], LEFT_SHOULDER: [14, 55], RIGHT_SHOULDER: [14, 55], LEFT_HIP: [44, 62], RIGHT_HIP: [44, 62], LEFT_KNEE: [67, 70], RIGHT_KNEE: [67, 70], LEFT_ANKLE: [89, 78], RIGHT_ANKLE: [89, 78], LEFT_WRIST: [14, 80], RIGHT_WRIST: [14, 80] });

describe("Aufstellung neben dem Trainer", () => {
  it("Körpergröße: im Liegen gleich groß wie im Stehen", () => {
    const a = measurePerson(standing, px)!;
    const b = measurePerson(plank, px)!;
    expect(b.stand / a.stand).toBeGreaterThan(0.88);
    expect(b.stand / a.stand).toBeLessThan(1.12);
    expect(b.bottom).toBe(80); // Hände tragen
  });

  it("am Handy passen du und der liegende Trainer nebeneinander, ohne sich zu überdecken", () => {
    const cw = 390, ch = 844, h = besideHeight(cw, ch);
    noteTrainerLeft(1 - (1.25 * h) / cw - 0.02);
    const m = measurePerson(standing, px)!;
    const s = new PersonSpot().update(m, cw, ch, h, 0);
    const k = h / s.stand;
    expect(s.x - m.left * k).toBeGreaterThanOrEqual(0);
    expect(s.x + m.right * k).toBeLessThan(cw - 1.25 * h + 0.06 * h);
    expect(s.lower).toBe(0);
  });

  it("liegen beide, bleibst du ganz im Bild und liegst weiter vorn; quer passt es nebeneinander", () => {
    const m = measurePerson(plank, px)!;
    const h = besideHeight(390, 844);
    noteTrainerLeft(0.25);
    const s = new PersonSpot().update(m, 390, 844, h, 0);
    const k = h / s.stand;
    expect(s.x - m.left * k).toBeGreaterThanOrEqual(0);
    expect(s.x + m.right * k).toBeLessThanOrEqual(390);
    expect(s.lower).toBeGreaterThan(h * 0.2);
    noteTrainerLeft(0.55);
    expect(new PersonSpot().update(m, 1280, 720, besideHeight(1280, 720), 0).lower).toBe(0);
  });

  it("fehlt über den Knöpfen der Platz, rückt der Trainer nach hinten", () => {
    expect(splitLower(60, 25)).toBe(25);
    expect(trainerBackPx()).toBe(35);
    expect(splitLower(60, 100)).toBe(60);
    expect(trainerBackPx()).toBe(0);
  });
});
