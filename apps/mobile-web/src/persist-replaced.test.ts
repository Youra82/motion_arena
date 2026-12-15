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
