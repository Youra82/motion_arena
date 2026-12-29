import { describe, expect, it } from "vitest";
import { EXERCISES, exerciseById } from "./catalog";
import {
  allowed,
  createPlan,
  explain,
  COOLDOWN,
  cooldownSteps,
  isAnswers,
  isMain,
  phaseOf,
  phaseRanges,
  positionOf,
  restAfter,
  sessionAt,
  stepSeconds,
  totalSessions,
  WARMUP,
  warmupSteps,
  type Answers,
  type Pain,
} from "./planner";

const base: Answers = { goal: "kraft", level: "neu", days: 3, minutes: 20, focus: ["beine"], pain: "keine" };

describe("Programm-Planer", () => {
  it("legt Wochentage mit Ruhetagen und Dauer nach Fitness fest", () => {
    const p = createPlan(base);
    expect(p.weekdays).toEqual(["Mo", "Mi", "Fr"]);
    expect(p.weeks).toBe(6);
    expect(createPlan({ ...base, level: "regel" }).weeks).toBe(8);
    expect(createPlan({ ...base, days: 5 }).weekdays).toHaveLength(5);
    expect(totalSessions(p)).toBe(18);
  });

  it("ist deterministisch (gleiche Antworten → gleiches Programm)", () => {
    expect(createPlan(base)).toEqual(createPlan({ ...base }));
    expect(sessionAt(createPlan(base), 4)).toEqual(sessionAt(createPlan(base), 4));
  });

  it("verteilt mehrere Schwerpunkte und Ziel-Extras auf die Woche", () => {
    const p = createPlan({ ...base, goal: "ausdauer", focus: ["beine", "rumpf"], days: 4 });
    expect(p.slots).toEqual(["beine", "rumpf", "ausdauer", "beine"]);
    expect(createPlan({ ...base, focus: [] }).slots.every((s) => s === "ganzkoerper")).toBe(true);
  });

  it("hält die gewünschte Zeit ungefähr ein und nimmt mindestens zwei Übungen", () => {
    for (const minutes of [10, 20, 30, 45] as const) {
      const p = createPlan({ ...base, minutes, focus: ["ganzkoerper"] });
      for (let i = 0; i < totalSessions(p); i++) {
        const s = sessionAt(p, i);
        const main = s.steps.filter(isMain);
        expect(main.length).toBeGreaterThanOrEqual(2);
        expect(s.minutes).toBeLessThanOrEqual(minutes + 1);
      }
    }
    const short = sessionAt(createPlan({ ...base, minutes: 10 }), 0).steps.length;
    const long = sessionAt(createPlan({ ...base, minutes: 45 }), 0).steps.length;
    expect(long).toBeGreaterThan(short);
  });

  it("ersetzt bei Beschwerden alle belastenden Übungen – in jeder Einheit", () => {
    for (const pain of ["knie", "ruecken", "schultern"] as Pain[]) {
      for (const goal of ["alltag", "kraft", "ausdauer", "beweglich"] as const) {
        const p = createPlan({ ...base, goal, pain, days: 5, minutes: 45, focus: ["beine", "rumpf", "oberkoerper", "ganzkoerper"] });
        for (let i = 0; i < totalSessions(p); i++) {
          for (const st of sessionAt(p, i).steps) {
            const e = exerciseById(st.exerciseId)!;
            expect(allowed(e, pain), `${e.name} bei ${pain}`).toBe(true);
          }
        }
      }
    }
    // Knie: keine Kniebeugen, keine Sprünge – dafür halbe Kniebeuge
    const knee = sessionAt(createPlan({ ...base, pain: "knie" }), 0).steps.map((s) => s.exerciseId);
    expect(knee).not.toContain("squat");
    expect(knee).toContain("half-squat");
  });

  it("steigert die Belastung über die Phasen und reagiert auf die Stufe", () => {
    const p = createPlan(base);
    expect(phaseRanges(p).map((r) => r.name)).toEqual(["Grundlage", "Aufbau", "Steigerung"]);
    expect([1, 3, 6].map((w) => phaseOf(p, w))).toEqual([0, 1, 2]);
    const squatOf = (i: number, level = 5) => sessionAt(p, i, level).steps.find((s) => s.exerciseId === "squat")!;
    const w1 = squatOf(0);
    const w5 = squatOf(12); // Woche 5 = Phase „Steigerung“
    expect(w5.sets * (w5.reps ?? 0)).toBeGreaterThan(w1.sets * (w1.reps ?? 0));
    expect(squatOf(0, 3).reps!).toBeLessThan(w1.reps!);
    expect(squatOf(0, 7).reps!).toBeGreaterThan(w1.reps!);
  });

  it("rechnet Woche und Wochentag einer Einheit aus", () => {
    const p = createPlan(base);
    expect(positionOf(p, 0)).toEqual({ week: 1, slot: 0, weekday: "Mo" });
    expect(positionOf(p, 4)).toEqual({ week: 2, slot: 1, weekday: "Mi" });
  });

  it("erklärt den Plan mit den Antworten und dem geführten Ablauf", () => {
    const why = explain(createPlan({ ...base, pain: "knie" }));
    expect(why.join(" ")).toMatch(/Knie/);
    expect(why.join(" ")).toMatch(/Trainer macht jede Übung vor/);
    expect(why.join(" ")).not.toMatch(/Kamera/);
    expect(why.length).toBeGreaterThanOrEqual(3);
  });

  it("keine Übung wird mit der Kamera gezählt – auch die Kniebeuge läuft geführt", () => {
    expect(EXERCISES.filter((e) => e.tracked).map((e) => e.id)).toEqual([]);
  });

  it("fordernde Übungen kommen nur bei „Regelmäßig aktiv“ in den Plan und fallen bei Beschwerden weg", () => {
    const hard = ["pushup", "burpee", "jump-squat", "jump-lunge", "calf-raise", "sit-up", "bicycle-crunch", "russian-twist", "leg-raise", "prisoner-squat", "table-bridge", "side-plank-arm",
      "sumo-squat", "lateral-lunge", "single-leg-bridge", "standing-scale", "crunch", "hollow-hold", "air-bike", "reverse-crunch", "flutter-kicks", "scissor-legs", "v-up",
      "shoulder-tap", "wide-pushup", "close-pushup", "pike-pushup", "inchworm", "plank-jack"];
    const idsOf = (a: Answers) => {
      const p = createPlan(a);
      return new Set(Array.from({ length: totalSessions(p) }, (_, i) => sessionAt(p, i).steps.map((s) => s.exerciseId)).flat());
    };
    const a: Answers = { ...base, days: 5, minutes: 45, focus: ["beine", "rumpf", "oberkoerper", "ganzkoerper"], pain: "keine" };
    for (const level of ["neu", "manchmal"] as const) expect(hard.filter((id) => idsOf({ ...a, level }).has(id))).toEqual([]);
    const all = new Set([...idsOf({ ...a, level: "regel" }), ...idsOf({ ...a, level: "regel", goal: "ausdauer", focus: [] })]);
    expect(hard.filter((id) => !all.has(id))).toEqual([]);
    const knee = idsOf({ ...a, level: "regel", pain: "knie" });
    for (const id of ["burpee", "jump-squat", "jump-lunge", "sumo-squat", "lateral-lunge", "plank-jack"]) expect(knee.has(id), id).toBe(false);
  });

  it("prüft gespeicherte Antworten streng", () => {
    expect(isAnswers(base)).toBe(true);
    expect(isAnswers({ ...base, days: 7 })).toBe(false);
    expect(isAnswers({ ...base, focus: ["arme"] })).toBe(false);
    expect(isAnswers(null)).toBe(false);
  });
});

describe("Aufwärmen", () => {
  const goals = ["alltag", "kraft", "ausdauer", "beweglich"] as const;
  const pains = ["keine", "knie", "ruecken", "schultern"] as const;
  const foci = ["beine", "rumpf", "oberkoerper", "ganzkoerper"] as const;

  it("jede Einheit jedes Programms beginnt mit ausreichend Aufwärmen und endet mit Dehnen – schonend, in der Zeit", () => {
    const least = { 10: 2.5, 20: 4.5, 30: 6, 45: 6.5 };
    for (const goal of goals) for (const level of ["neu", "manchmal", "regel"] as const) for (const pain of pains) for (const minutes of [10, 20, 30, 45] as const) {
      const p = createPlan({ goal, level, pain, minutes, days: 5, focus: [...foci] });
      for (let i = 0; i < totalSessions(p); i++) {
        const s = sessionAt(p, i);
        const name = `${goal}/${level}/${pain}/${minutes}/${i}`;
        const warm = s.steps.filter((x) => x.warmup);
        expect(s.steps.slice(0, warm.length).every((x) => x.warmup), name).toBe(true);
        expect(s.steps[0]!.exerciseId, name).toBe("march");
        expect(s.minutes, name).toBeLessThanOrEqual(minutes + 1);
        const secs = warm.reduce((t, x) => t + stepSeconds(x), 0);
        expect(secs / 60, name).toBeGreaterThanOrEqual(least[minutes]);
        expect(secs, name).toBeLessThanOrEqual(WARMUP[minutes].seconds + 30);
        expect(warm.length, name).toBeGreaterThanOrEqual(4);
        for (const x of warm) {
          const e = exerciseById(x.exerciseId)!;
          expect(allowed(e, pain) && e.quiet && x.sets === 1, name).toBe(true);
        }
        const cool = s.steps.filter((x) => x.cooldown);
        expect(s.steps.slice(-cool.length).every((x) => x.cooldown), name).toBe(true);
        const down = cool.reduce((t, x) => t + stepSeconds(x), 0);
        expect(down, name).toBeGreaterThanOrEqual(COOLDOWN[minutes].seconds * 0.75);
        expect(down, name).toBeLessThanOrEqual(COOLDOWN[minutes].seconds + 30);
        expect(cool.filter((x) => x.exerciseId !== "march").length, name).toBeGreaterThanOrEqual(2);
        for (const x of cool) expect(allowed(exerciseById(x.exerciseId)!, pain) && x.sets === 1, name).toBe(true);
        // nur das Marschieren kommt zweimal: zum Aufwärmen und zum Auslaufen
        const rest = s.steps.filter((x) => !(x.cooldown && x.exerciseId === "march"));
        expect(new Set(rest.map((x) => x.exerciseId)).size, name).toBe(rest.length);
      }
    }
  });

  it("richtet sich nach dem Tag, bleibt auf jeder Stufe gleich und schont die Schultern", () => {
    const ids = (kind: "beine" | "oberkoerper", pain: Pain) => warmupSteps(kind, { minutes: 10, pain }, new Set()).map((s) => s.exerciseId);
    expect(ids("beine", "keine")).toEqual(["march", "hip-circles", "leg-swings", "step-jack"]);
    expect(ids("oberkoerper", "keine")).toEqual(["march", "shoulder-circles", "arm-circles", "step-jack"]);
    expect(ids("oberkoerper", "schultern")).not.toContain("arm-circles");
    const warm = (level: number) => sessionAt(createPlan(base), 0, level).steps.filter((s) => s.warmup);
    expect(warm(1)).toEqual(warm(10));
  });

  it("dehnt, was der Tag beansprucht hat, und meidet bei Beschwerden belastende Haltungen", () => {
    const ids = (kind: "beine" | "rumpf", pain: Pain) => cooldownSteps(kind, { minutes: 30, pain }, new Set()).map((s) => s.exerciseId);
    expect(ids("beine", "keine")).toEqual(["march", "hip-flexor", "pigeon-pose", "seated-fold"]);
    expect(ids("rumpf", "keine")).toEqual(["march", "cobra", "seated-twist", "child-pose"]);
    expect(ids("beine", "knie")).toEqual(["march", "triangle-pose", "seated-twist", "seated-fold"]);
  });

  it("dazwischen nur kurz umstellen, danach normale Pausen", () => {
    expect(restAfter({ exerciseId: "march", sets: 1, seconds: 40, warmup: true }, 30)).toBe(10);
    expect(restAfter({ exerciseId: "march", sets: 1, seconds: 40, warmup: true }, 5)).toBe(5);
    expect(restAfter({ exerciseId: "squat", sets: 3, reps: 10 }, 30)).toBe(30);
  });
});

describe("Stufe 1–10", () => {
  it("ändert nur Sätze/Wiederholungen – dieselben Übungen, je höher die Stufe, desto länger", () => {
    for (const goal of ["kraft", "ausdauer", "beweglich"] as const)
      for (const level of ["neu", "regel"] as const) {
        const plan = createPlan({ ...base, goal, level, days: 4, pain: "ruecken" });
        for (const i of [0, 1, 5, 20]) {
          const all = Array.from({ length: 10 }, (_, k) => sessionAt(plan, i, k + 1));
          const ids = all.map((s) => s.steps.map((x) => x.exerciseId).join(","));
          expect(new Set(ids).size).toBe(1);
          for (let k = 1; k < 10; k++) expect(all[k]!.minutes).toBeGreaterThanOrEqual(all[k - 1]!.minutes);
          expect(all[9]!.minutes).toBeGreaterThan(all[0]!.minutes);
          expect(Math.min(...all[0]!.steps.filter(isMain).map((s) => s.sets))).toBeGreaterThanOrEqual(2);
        }
      }
  });
  it("Stufe 5 ist der Plan selbst", () => {
    const plan = createPlan(base);
    expect(sessionAt(plan, 3, 5)).toEqual(sessionAt(plan, 3));
  });
});
