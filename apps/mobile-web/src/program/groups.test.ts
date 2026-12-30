import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { EXERCISES } from "./catalog";
import { TRAINERS } from "../render/avatars";
import { EXERCISE_GROUPS, exercisePicture, exercisesIn } from "./groups";
import { sessionMinutes } from "./planner";

it("jede Übung steht in genau einem Körperbereich", () => {
  for (const e of EXERCISES) {
    expect(EXERCISE_GROUPS.filter((g) => g.areas.includes(e.area)).length, e.id).toBe(1);
  }
  expect(EXERCISE_GROUPS.filter((g) => !g.ids).reduce((n, g) => n + exercisesIn(g.title).length, 0)).toBe(EXERCISES.length);
});

it("„Yoga“ zeigt vorhandene Haltungen zusätzlich, ohne sie aus ihrem Bereich zu nehmen", () => {
  const yoga = exercisesIn("Yoga").map((e) => e.id);
  expect(yoga).toHaveLength(20);
  expect(yoga).toEqual(expect.arrayContaining(["cat-cow", "child-pose", "cobra", "down-dog", "forward-fold", "warrior-two", "tree-pose"]));
  const bereiche = EXERCISE_GROUPS.filter((g) => !g.ids).flatMap((g) => exercisesIn(g.title).map((e) => e.id));
  expect(yoga.every((id) => bereiche.includes(id))).toBe(true);
});

it("„Aufwärmen“ steht zuerst; eigene Aufwärm-Übungen ersetzen die pauschalen 2 Minuten", () => {
  expect(EXERCISE_GROUPS[0]!.title).toBe("Aufwärmen");
  expect(exercisesIn("Kondition").length).toBeGreaterThanOrEqual(5);
  const main = [{ exerciseId: "squat", sets: 3, reps: 10 }];
  expect(sessionMinutes(main)).toBe(5); // 2 min pauschal + 3 × (30 s + 30 s Pause)
  expect(sessionMinutes([{ exerciseId: "march", sets: 1, seconds: 45 }, ...main])).toBe(4); // 75 s + 180 s
});

it("jede Übung hat ein Bild für die Auswahl (tools/figuren/uebungsbilder.py)", () => {
  for (const trainer of TRAINERS) for (const e of EXERCISES) {
    const file = exercisePicture(e.id, trainer).replace(/^.*menu\//, "/../../public/menu/");
    expect(existsSync(fileURLToPath(import.meta.url).replace(/[\\/][^\\/]*$/, "") + file), e.id).toBe(true);
  }
});
