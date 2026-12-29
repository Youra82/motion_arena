import { beforeEach, describe, expect, it } from "vitest";
import { actions, useApp } from "../store";
import { exerciseById } from "./catalog";
import { isMain, type Answers } from "./planner";

const answers: Answers = { goal: "kraft", level: "neu", days: 3, minutes: 10, focus: ["beine"], pain: "keine" };

/** Alle Sätze aller Schritte abhaken (ohne Kamera). */
function finishAllByHand() {
  for (let guard = 0; guard < 100; guard++) {
    const w = useApp.getState().workout!;
    if (w.index >= w.steps.length) return;
    actions.workoutSetDone();
  }
}

describe("Programm-Training", () => {
  beforeEach(() => {
    actions.removeProgram();
    useApp.setState({ workout: null, history: [], screen: "home" });
  });

  it("legt ein Programm an und startet die erste Einheit", () => {
    actions.createProgram(answers);
    expect(useApp.getState().program?.done).toBe(0);
    expect(useApp.getState().settings.weeklyGoal).toBe(3);
    actions.startProgramSession();
    const w = useApp.getState().workout!;
    expect(useApp.getState().screen).toBe("workout");
    expect(w.origin).toBe("program");
    expect(w.steps.length).toBeGreaterThanOrEqual(2);
  });

  it("zählt die Einheit genau einmal, wenn alles erledigt ist", () => {
    actions.createProgram(answers);
    actions.startProgramSession();
    finishAllByHand();
    expect(useApp.getState().program?.done).toBe(1);
    actions.workoutSetDone(); // nichts mehr offen → kein zweites Zählen
    expect(useApp.getState().program?.done).toBe(1);
    actions.endWorkout();
    actions.startProgramSession();
    expect(useApp.getState().workout?.programIndex).toBe(1);
  });

  it("beginnt mit Aufwärmen: kurze Pausen dazwischen, im Tagebuch nur als Zeit", () => {
    actions.updateSettings({ autoFlow: true, restSeconds: 30 });
    actions.createProgram(answers);
    actions.startProgramSession();
    const w = useApp.getState().workout!;
    expect(w.steps[0]).toMatchObject({ exerciseId: "march", warmup: true, sets: 1 });
    actions.workoutSetDone();
    expect(useApp.getState().restUntil! - Date.now()).toBeLessThanOrEqual(10_000);
    finishAllByHand();
    const entry = useApp.getState().diary.at(-1)!;
    expect(entry.sets).toBe(w.steps.filter(isMain).reduce((t, s) => t + s.sets, 0));
  });

  it("eine noch nicht begonnene Einheit aus einer älteren Version bekommt das Aufwärmen beim Fortsetzen", () => {
    actions.createProgram(answers);
    actions.startProgramSession();
    const full = useApp.getState().workout!;
    const old = { ...full, steps: full.steps.filter(isMain) };
    useApp.setState({ workout: old });
    actions.openWorkout();
    expect(useApp.getState().workout!.steps).toEqual(full.steps);
    // schon begonnen: bleibt, wie es ist – erst „Neu starten“ holt das Aufwärmen dazu
    useApp.setState({ workout: { ...old, steps: old.steps.map((s, i) => (i ? s : { ...s, setsDone: 1 })) } });
    actions.openWorkout();
    expect(useApp.getState().workout!.steps[0]!.exerciseId).toBe("squat");
    actions.restartWorkout();
    expect(useApp.getState().workout!.steps[0]!.exerciseId).toBe("march");
  });

  it("alles übersprungen zählt nicht als Einheit", () => {
    actions.createProgram(answers);
    actions.startProgramSession();
    for (let i = 0; i < 20 && useApp.getState().workout!.index < useApp.getState().workout!.steps.length; i++) actions.workoutSkip();
    expect(useApp.getState().program?.done).toBe(0);
  });

  it("Kniebeugen laufen wie alle Übungen geführt mit dem Trainer – ohne Kamera-Zählung", () => {
    actions.createProgram(answers);
    actions.startProgramSession();
    const w = useApp.getState().workout!;
    expect(w.steps.filter(isMain)[0]!.exerciseId).toBe("squat");
    expect(exerciseById("squat")?.tracked).toBe(false);
    actions.workoutLive("camera");
    expect(useApp.getState().screen).toBe("live");
    expect(useApp.getState().liveMode).toBe("guided");
  });

  it("jede einzelne Übung lässt sich direkt starten und dem eigenen Training hinzufügen", () => {
    actions.startSingle("glute-bridge");
    const w = useApp.getState().workout!;
    expect(useApp.getState().screen).toBe("workout");
    expect(w.origin).toBe("single");
    expect(w.steps).toEqual([expect.objectContaining({ exerciseId: "glute-bridge", sets: 3, reps: 10 })]);
    actions.startSingle("plank");
    expect(useApp.getState().workout!.steps[0]).toEqual(expect.objectContaining({ sets: 2, seconds: 30 }));
    useApp.setState({ custom: null });
    actions.addToCustom("dead-bug");
    actions.addToCustom("dead-bug");
    expect(useApp.getState().custom!.steps.map((s) => s.exerciseId)).toEqual(["dead-bug"]);
    expect(useApp.getState().screen).toBe("builder");
  });

  it("verlassen behält das Training (Fortsetzen); Neu starten beginnt von vorn", () => {
    actions.startCustom({ name: "Test", steps: [{ exerciseId: "glute-bridge", sets: 2, reps: 10 }, { exerciseId: "dead-bug", sets: 1, reps: 8 }] });
    actions.workoutSetDone();
    actions.endWorkout();
    expect(useApp.getState().screen).toBe("home");
    expect(useApp.getState().workout!.steps[0]!.setsDone).toBe(1);
    actions.openWorkout();
    expect(useApp.getState().screen).toBe("workout");
    actions.restartWorkout();
    const w = useApp.getState().workout!;
    expect(w.index).toBe(0);
    expect(w.steps.every((st) => st.setsDone === 0 && !st.skipped)).toBe(true);
  });

  it("eigenes Training startet und wird gespeichert", () => {
    actions.startCustom({ name: "Test", steps: [{ exerciseId: "glute-bridge", sets: 1, reps: 10 }] });
    expect(useApp.getState().custom?.name).toBe("Test");
    finishAllByHand();
    expect(useApp.getState().workout!.index).toBe(1);
    expect(useApp.getState().program).toBeNull();
  });
});

describe("Automatischer Ablauf", () => {
  beforeEach(() => {
    actions.removeProgram();
    useApp.setState({ workout: null, history: [], screen: "home", restUntil: null });
  });

  it("nach einem Satz beginnt eine Pause, nach dem letzten Satz und beim Überspringen nicht", () => {
    actions.updateSettings({ autoFlow: true });
    actions.startSingle("glute-bridge");
    const t0 = Date.now();
    actions.workoutSetDone();
    const rest = useApp.getState().restUntil!;
    expect(rest).toBeGreaterThanOrEqual(t0 + 29_000);
    expect(rest).toBeLessThanOrEqual(Date.now() + 30_000);
    actions.workoutSetDone();
    actions.workoutSetDone(); // letzter Satz → Training fertig, keine Pause mehr
    expect(useApp.getState().workout!.index).toBe(1);
    expect(useApp.getState().restUntil).toBeNull();

    actions.startSingle("glute-bridge");
    actions.workoutSkip();
    expect(useApp.getState().restUntil).toBeNull();
  });

  it("ohne automatischen Ablauf keine Pause", () => {
    actions.updateSettings({ autoFlow: false });
    actions.startSingle("glute-bridge");
    actions.workoutSetDone();
    expect(useApp.getState().restUntil).toBeNull();
    actions.updateSettings({ autoFlow: true });
  });
});

describe("Pausenlänge", () => {
  it("nimmt die eingestellte Pause", () => {
    actions.updateSettings({ autoFlow: true, restSeconds: 60 });
    actions.startSingle("glute-bridge");
    const t0 = Date.now();
    actions.workoutSetDone();
    const rest = useApp.getState().restUntil!;
    expect(rest).toBeGreaterThanOrEqual(t0 + 59_000);
    expect(rest).toBeLessThanOrEqual(Date.now() + 60_000);
    actions.updateSettings({ restSeconds: 30 });
  });
});
