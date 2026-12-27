import { afterEach, expect, it, vi } from "vitest";
import { loadCustom, loadWorkout } from "./persist";

afterEach(() => vi.unstubAllGlobals());

const stub = (key: string, value: unknown) =>
  vi.stubGlobal("localStorage", { getItem: (k: string) => (k === key ? JSON.stringify(value) : null) });

it("eigenes Training: entfernte Übungen (Vorlage mit Gerät) fallen still weg", () => {
  stub("motion-arena.custom.v1", { name: "Oben", steps: [{ exerciseId: "wall-pushup", sets: 3, reps: 10 },
    { exerciseId: "chest-press", sets: 3, reps: 10 }, { exerciseId: "squat", sets: 2, reps: 8 }, { exerciseId: "scap-squeeze", sets: 2, seconds: 30 }, { exerciseId: "bear-crawl", sets: 2, seconds: 30 }] });
  expect(loadCustom()?.steps.map((s) => s.exerciseId)).toEqual(["squat"]);
});

it("laufendes Training lädt ohne entfernte Übungen weiter und bleibt bei der aktuellen Übung", () => {
  stub("motion-arena.workout.v1", { origin: "custom", title: "Oben", index: 2, counted: false,
    steps: [{ exerciseId: "lateral-raise", sets: 3, reps: 10, setsDone: 3, skipped: false },
      { exerciseId: "squat", sets: 2, reps: 8, setsDone: 2, skipped: false },
      { exerciseId: "glute-bridge", sets: 2, reps: 10, setsDone: 1, skipped: false },
      { exerciseId: "scap-squeeze", sets: 2, reps: 10, setsDone: 0, skipped: false }] });
  const w = loadWorkout();
  expect(w?.steps.map((s) => s.exerciseId)).toEqual(["squat", "glute-bridge"]);
  expect(w?.index).toBe(1);
  expect(w?.steps[1]).toMatchObject({ setsDone: 1 });
});

it("die entfernten Übungen sind nicht mehr im Katalog", async () => {
  const { EXERCISES, REMOVED_IDS } = await import("./program/catalog");
  expect(EXERCISES.filter((e) => REMOVED_IDS.has(e.id))).toEqual([]);
});

it("eigenes Training: alle Übungen wählbar (keine 12er-Grenze mehr)", async () => {
  const { EXERCISES, CUSTOM_MAX_STEPS } = await import("./program/catalog");
  expect(CUSTOM_MAX_STEPS).toBe(EXERCISES.length);
  const steps = EXERCISES.map((e) => (e.measure === "reps" ? { exerciseId: e.id, sets: 2, reps: 10 } : { exerciseId: e.id, sets: 1, seconds: 30 }));
  stub("motion-arena.custom.v1", { name: "Alles", steps });
  expect(loadCustom()?.steps).toHaveLength(EXERCISES.length);
});
