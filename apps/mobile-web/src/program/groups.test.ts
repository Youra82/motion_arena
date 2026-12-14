import { expect, it } from "vitest";
import { EXERCISES } from "./catalog";
import { EXERCISE_GROUPS, exercisesIn } from "./groups";

it("jede Übung steht in genau einer Gruppe", () => {
  for (const e of EXERCISES) {
    expect(EXERCISE_GROUPS.filter((g) => g.areas.includes(e.area)).length, e.id).toBe(1);
  }
  expect(EXERCISE_GROUPS.reduce((n, g) => n + exercisesIn(g.title).length, 0)).toBe(EXERCISES.length);
});
