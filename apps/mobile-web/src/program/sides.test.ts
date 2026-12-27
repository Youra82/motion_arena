import { expect, it } from "vitest";
import { sideSwitchMs } from "./sides";
import { EXERCISES } from "./catalog";

it("einseitige Übungen wechseln nach der Hälfte des Satzes die Seite", () => {
  expect(sideSwitchMs({ seconds: 45 }, true)).toBe(23_000);
  expect(sideSwitchMs({ seconds: 30 }, true)).toBe(15_000);
  expect(sideSwitchMs({ reps: 10 }, true)).toBe(15_000); // nach 5 Wiederholungen im 3-s-Takt
  expect(sideSwitchMs({ reps: 11 }, true)).toBe(18_000);
  expect(sideSwitchMs({ reps: 20 }, true, 3625)).toBe(36_250); // Takt des Trainers: 10 Ausfallschritte à 3,625 s
  expect(sideSwitchMs({ seconds: 30 }, false)).toBeNull();
  expect(EXERCISES.filter((e) => e.sides).map((e) => e.id).sort()).toEqual(
    ["bird-dog", "donkey-kick", "fire-hydrant", "gate-pose", "greatest-stretch", "hip-flexor", "lateral-lunge", "leg-swings", "lunge", "pigeon-pose", "seated-twist", "side-angle", "side-leg-raise", "side-plank", "side-plank-arm", "single-leg-bridge", "standing-crunch", "standing-scale", "tree-pose", "triangle-pose", "warrior-one", "warrior-two"],
  );
});
