import { expect, it } from "vitest";
import { changeLeftMs, sideAt, sideSwitchMs, workedMs } from "./sides";
import { EXERCISES } from "./catalog";

it("einseitige Übungen wechseln nach der Hälfte des Satzes die Seite", () => {
  expect(sideSwitchMs({ seconds: 45 }, 5)).toBe(23_000);
  expect(sideSwitchMs({ seconds: 30 }, 5)).toBe(15_000);
  expect(sideSwitchMs({ reps: 10 }, 5)).toBe(15_000); // nach 5 Wiederholungen im 3-s-Takt
  expect(sideSwitchMs({ reps: 11 }, 5)).toBe(18_000);
  expect(sideSwitchMs({ reps: 20 }, 5, 3625)).toBe(36_250); // Takt des Trainers: 10 Ausfallschritte à 3,625 s
  expect(sideSwitchMs({ seconds: 30 }, undefined)).toBeNull();
  expect(sideSwitchMs({ reps: 10 }, 8, 5000)).toBe(25_000); // weltbeste Dehnung: erst 5 links, dann 5 rechts
  expect(EXERCISES.filter((e) => e.sides && (e.sides < 5 || e.sides > 8))).toEqual([]); // genug Zeit zum Umstellen
  expect(EXERCISES.filter((e) => e.sides).map((e) => e.id).sort()).toEqual(
    ["bird-dog", "dancer-pose", "donkey-kick", "fire-hydrant", "greatest-stretch", "hip-flexor", "lateral-lunge", "leg-swings", "lunge", "pigeon-pose", "seated-twist", "side-angle", "side-leg-raise", "side-plank", "side-plank-arm", "single-leg-bridge", "standing-crunch", "standing-scale", "tree-pose", "triangle-pose", "warrior-one", "warrior-two"],
  );
});

it("Trainer zeigt ab der Satzhälfte die andere Seite, beim Umdrehen kurz ausgeblendet", () => {
  const half = { at: 15_000 };
  expect([0, 14_000, 15_100, 29_000].map((ms) => sideAt(ms, half).mirror)).toEqual([false, false, true, true]);
  expect(sideAt(0, half).fade).toBe(1); // Satzbeginn: kein Ausblenden
  expect(sideAt(15_000, half).fade).toBe(0);
  expect(sideAt(10_000, half).fade).toBe(1);
  expect(sideAt(1234, undefined)).toEqual({ ms: 1234, mirror: false, fade: 1 });
  // zweite Seite beginnt in der Ausgangshaltung
  expect([14_000, 15_000, 17_000].map((ms) => sideAt(ms, half).ms)).toEqual([14_000, 0, 2000]);
});

it("Zeit zum Umstellen: Übungszeit steht, Trainer dreht sich früh um und wartet in der Ausgangslage", () => {
  const side = { at: 15_000, gap: 5000, cycle: 3000, total: 30_000 };
  expect([0, 15_000, 17_000, 20_000, 21_000, 35_000].map((ms) => workedMs(ms, side))).toEqual([0, 15_000, 15_000, 15_000, 16_000, 30_000]);
  expect([14_999, 15_000, 18_000, 20_000, 30_000].map((ms) => changeLeftMs(ms, side))).toEqual([0, 5000, 2000, 0, 0]);
  expect([15_500, 16_200, 17_000].map((ms) => sideAt(ms, side).mirror)).toEqual([false, true, true]);
  expect([15_000, 16_200, 18_000, 20_000].map((ms) => sideAt(ms, side).fade)).toEqual([1, 0, 1, 1]);
  for (let ms = 15_000; ms <= 20_000; ms += 250) expect(sideAt(ms, side).ms).toBe(0);
  expect(sideAt(23_000, side).ms).toBeCloseTo(3000, 0);
  expect(sideAt(34_999.9, side).ms / 3000).toBeCloseTo(5, 3);
  expect(workedMs(1234, undefined)).toBe(1234);
  expect(changeLeftMs(1234, undefined)).toBe(0);
});

it("jede Seite endet in der Ausgangslage: ganze Wiederholungen, vor und nach dem Umdrehen sanft", () => {
  // 45 s mit 4,5-s-Clip: Wechsel bei 23 s, zweite Seite 22 s – beide enden auf einer vollen Wiederholung
  const side = { at: 23_000, cycle: 4500, total: 45_000 };
  expect(sideAt(22_999.9, side).ms / 4500).toBeCloseTo(5, 3);
  expect(sideAt(23_000, side).ms).toBe(0);
  expect(sideAt(45_000, side).ms / 4500).toBeCloseTo(5, 3);
  // Haltung mit langem Clip: einmal hinein, halten, heraus – auch wenn die Seite kürzer oder länger dauert als der Clip
  for (const at of [10_000, 15_000, 23_000]) expect(sideAt(at - 0.1, { at, cycle: 15_000, total: 2 * at }).ms / 15_000).toBeCloseTo(1, 3);
  // Wiederholungen: Zählung bleibt im Takt
  const reps = { at: 15_000, cycle: 3000, total: 30_000 };
  expect([3000, 6000, 18_000].map((ms) => Math.round(sideAt(ms, reps).ms))).toEqual([3000, 6000, 3000]);
  // läuft immer vorwärts, am Wechsel fast im Stand
  let last = 0;
  for (let ms = 0; ms < 15_000; ms += 40) {
    const v = sideAt(ms, reps).ms;
    expect(v).toBeGreaterThanOrEqual(last);
    last = v;
  }
  expect(sideAt(14_999, reps).ms - sideAt(14_900, reps).ms).toBeLessThan(35);
});
