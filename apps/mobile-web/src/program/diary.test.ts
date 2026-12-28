import { describe, expect, it } from "vitest";
import type { TrainingEntry } from "@motion-arena/motion-scoring";
import type { StoredWorkout } from "../persist";
import { allTrainings, diaryEntry, type DiaryEntry } from "./diary";

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const squat = (id: string, date: string): TrainingEntry => ({ id, date, exerciseId: "squat", reps: 10, targetReps: 10, points: 500, bestCombo: 2, activeSeconds: 70, averageScore: 80, components: {} });
const run = (steps: StoredWorkout["steps"]): StoredWorkout => ({ origin: "custom", title: "Mein Training", steps, index: steps.length, counted: false, startedAt: at(28, 9) });

describe("Trainingstagebuch", () => {
  it("geführtes Training zählt mit Sätzen, Wiederholungen und Minuten der gemachten Sätze", () => {
    const e = diaryEntry(run([
      { exerciseId: "lunge", sets: 3, reps: 10, setsDone: 2, skipped: true },
      { exerciseId: "squat", sets: 2, reps: 10, setsDone: 2, skipped: false },
      { exerciseId: "plank", sets: 2, seconds: 30, setsDone: 0, skipped: true },
    ]), new Date(at(28, 10)), 30)!;
    expect(e).toMatchObject({ title: "Mein Training", sets: 4, reps: 40, startedAt: at(28, 9), date: at(28, 10) });
    expect(e.minutes).toBeGreaterThanOrEqual(4);
  });

  it("alles übersprungen ist kein Training", () => {
    expect(diaryEntry(run([{ exerciseId: "lunge", sets: 3, reps: 10, setsDone: 0, skipped: true }]), new Date(at(28, 10)), 30)).toBeNull();
  });

  it("Kamera-Kniebeugen im Training zählen nicht doppelt, andere für sich", () => {
    const d: DiaryEntry = { id: "t1", startedAt: at(28, 9), date: at(28, 10), title: "A", minutes: 20, sets: 6, reps: 30 };
    const all = allTrainings([squat("davor", at(28, 8)), squat("drin", at(28, 9, 30)), squat("danach", at(28, 11))], [d]);
    expect(all.map((t) => [t.id, t.reps, t.points])).toEqual([["davor", 10, 500], ["t1", 40, 500], ["danach", 10, 500]]);
  });

  it("über zwei Tage verteilt: beide Trainingstage bleiben", () => {
    const d: DiaryEntry = { id: "t1", startedAt: at(26, 9), date: at(28, 10), title: "A", minutes: 20, sets: 6, reps: 30 };
    expect(allTrainings([squat("sa", at(26, 9, 30))], [d]).map((t) => t.id)).toEqual(["sa", "t1"]);
  });
});
