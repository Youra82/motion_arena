import { describe, expect, it } from "vitest";
import type { CheckData } from "@motion-arena/motion-scoring";
import { checkWorkout, finding, recommendedLevel, worthSeeingDoctor } from "./check";
import { exerciseById } from "./catalog";
import { allowed } from "./planner";

const data: CheckData = { shoulderTilt: -4, hipTilt: 0.4, headForward: 30, trunkLean: 3, armLeft: 168, armRight: 150, squats: 14, squatDepth: 0.9, squatDiff: 4, kneesIn: true, balanceLeft: 12, balanceRight: 28 };
const at = (days: number) => ({ date: new Date(Date.now() - days * 86_400_000).toISOString(), age: "u40" as const, pain: "keine" as const, data });

describe("Körper-Check in der App", () => {
  it("Empfehlung kommt vom letzten Check und läuft ab", () => {
    expect(recommendedLevel([])).toBeNull();
    expect(recommendedLevel([at(1)])).toBeGreaterThanOrEqual(3);
    expect(recommendedLevel([at(120)])).toBeNull();
  });
  it("nennt die richtige Seite", () => {
    expect(finding("haltung", data).note).toContain("rechte Schulter steht höher");
    expect(finding("schultern", data).note).toContain("rechte Arm");
    expect(finding("gleichgewicht", data).note).toContain("linken Bein");
    expect(finding("beine", data).note).toContain("nach innen");
    expect(worthSeeingDoctor(data)).toBe(false);
    expect(worthSeeingDoctor({ ...data, balanceLeft: 2 })).toBe(true);
  });
  it("stellt passende Übungen ohne Doppelte zusammen und beachtet Beschwerden", () => {
    for (const pain of ["keine", "knie", "ruecken", "schultern"] as const) {
      const steps = checkWorkout(["schultern", "gleichgewicht", "beine"], pain, 4);
      expect(steps.length).toBeGreaterThanOrEqual(3);
      expect(new Set(steps.map((s) => s.exerciseId)).size).toBe(steps.length);
      for (const s of steps) expect(allowed(exerciseById(s.exerciseId)!, pain)).toBe(true);
    }
    expect(checkWorkout([], "keine", 5)).toEqual([]);
  });
});
