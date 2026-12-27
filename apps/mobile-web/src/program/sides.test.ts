import { expect, it } from "vitest";
import { sideAt, sideSwitchMs } from "./sides";
import { EXERCISES } from "./catalog";

it("einseitige Übungen wechseln nach der Hälfte des Satzes die Seite", () => {
  expect(sideSwitchMs({ seconds: 45 }, true)).toBe(23_000);
  expect(sideSwitchMs({ seconds: 30 }, true)).toBe(15_000);
  expect(sideSwitchMs({ reps: 10 }, true)).toBe(15_000); // nach 5 Wiederholungen im 3-s-Takt
  expect(sideSwitchMs({ reps: 11 }, true)).toBe(18_000);
  expect(sideSwitchMs({ reps: 20 }, true, 3625)).toBe(36_250); // Takt des Trainers: 10 Ausfallschritte à 3,625 s
  expect(sideSwitchMs({ seconds: 30 }, false)).toBeNull();
  expect(sideSwitchMs({ reps: 6 }, "each", 5000)).toBe(5000); // nach jeder Wiederholung
  expect(EXERCISES.filter((e) => e.sides).map((e) => e.id).sort()).toEqual(
    ["bird-dog", "dancer-pose", "donkey-kick", "fire-hydrant", "greatest-stretch", "hip-flexor", "lateral-lunge", "leg-swings", "lunge", "pigeon-pose", "seated-twist", "side-angle", "side-leg-raise", "side-plank", "side-plank-arm", "single-leg-bridge", "standing-crunch", "standing-scale", "tree-pose", "triangle-pose", "warrior-one", "warrior-two"],
  );
});

it("Trainer zeigt die andere Seite: ab der Satzhälfte bzw. im Wechsel, beim Umdrehen kurz ausgeblendet", () => {
  const half = { at: 15_000 };
  expect([0, 14_000, 15_100, 29_000].map((ms) => sideAt(ms, half).mirror)).toEqual([false, false, true, true]);
  const each = { at: 5000, each: true };
  expect([0, 4000, 6000, 9000, 11_000, 16_000].map((ms) => sideAt(ms, each).mirror)).toEqual([false, false, true, true, false, true]);
  expect(sideAt(0, each).fade).toBe(1); // Satzbeginn: kein Ausblenden
  expect(sideAt(5000, each).fade).toBe(0);
  expect(sideAt(10_000, half).fade).toBe(1);
  expect(sideAt(1234, undefined)).toEqual({ ms: 1234, mirror: false, fade: 1 });
  // zweite Seite beginnt in der Ausgangshaltung
  expect([14_000, 15_000, 17_000].map((ms) => sideAt(ms, half).ms)).toEqual([14_000, 0, 2000]);
  expect([4000, 5500, 11_000].map((ms) => sideAt(ms, each).ms)).toEqual([4000, 500, 1000]);
});
