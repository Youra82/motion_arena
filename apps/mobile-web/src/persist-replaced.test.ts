import { afterEach, expect, it, vi } from "vitest";
import { loadCustom, loadWorkout } from "./persist";

afterEach(() => vi.unstubAllGlobals());

const stub = (key: string, value: unknown) =>
  vi.stubGlobal("localStorage", { getItem: (k: string) => (k === key ? JSON.stringify(value) : null) });

it("schreibt eine ersetzte Übung im eigenen Workout auf die neue ID um", () => {
  stub("motion-arena.custom.v1", { name: "Oben", steps: [{ exerciseId: "wall-pushup", sets: 3, reps: 10 }, { exerciseId: "squat", sets: 2, reps: 8 }] });
  expect(loadCustom()?.steps.map((s) => s.exerciseId)).toEqual(["chest-press", "squat"]);
});

it("lädt ein laufendes Training mit ersetzter Übung weiter", () => {
  stub("motion-arena.workout.v1", { origin: "custom", title: "Oben", index: 1, counted: false,
    steps: [{ exerciseId: "wall-pushup", sets: 3, reps: 10, setsDone: 2, skipped: false }] });
  const w = loadWorkout();
  expect(w?.steps[0]).toMatchObject({ exerciseId: "chest-press", setsDone: 2 });
});

it("eigenes Training: alle Übungen wählbar (keine 12er-Grenze mehr)", async () => {
  const { EXERCISES, CUSTOM_MAX_STEPS } = await import("./program/catalog");
  expect(CUSTOM_MAX_STEPS).toBe(EXERCISES.length);
  const steps = EXERCISES.map((e) => (e.measure === "reps" ? { exerciseId: e.id, sets: 2, reps: 10 } : { exerciseId: e.id, sets: 1, seconds: 30 }));
  stub("motion-arena.custom.v1", { name: "Alles", steps });
  expect(loadCustom()?.steps).toHaveLength(EXERCISES.length);
});
