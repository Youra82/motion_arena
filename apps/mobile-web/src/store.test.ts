import { beforeEach, describe, expect, it } from "vitest";
import { applySquatEvents, type RepRecord } from "@motion-arena/motion-scoring";
import { actions, useApp } from "./store";

const rep = (i: number): RepRecord => ({
  index: i,
  startT: 0,
  bottomT: 1000,
  endT: 2000,
  maxDepth: 1,
  minKneeAngle: 90,
  symmetryDiffDeg: 3,
  maxTorsoLeanDeg: null,
  view: "front",
});

function trainAndFinish(source: "camera" | "demo", reps: number) {
  actions.openLive(source, 10);
  actions.startTraining(1000);
  const events = Array.from({ length: reps }, (_, i) => ({ type: "rep" as const, t: 2000 + i * 2000, rep: rep(i + 1) }));
  useApp.setState((s) => ({ session: applySquatEvents(s.session, events) }));
  actions.finish(30_000);
}

describe("Verlauf", () => {
  beforeEach(() => useApp.setState({ history: [] }));

  it("speichert ein Kamera-Training mit Wiederholungen genau einmal", () => {
    trainAndFinish("camera", 3);
    expect(useApp.getState().history).toHaveLength(1);
    expect(useApp.getState().history[0]).toMatchObject({ reps: 3, targetReps: 10 });
    actions.finish(31_000); // doppeltes Beenden speichert nicht erneut
    expect(useApp.getState().history).toHaveLength(1);
    expect(useApp.getState().screen).toBe("result");
  });

  it("speichert keine Demo und kein Training ohne Wiederholung", () => {
    trainAndFinish("demo", 4);
    trainAndFinish("camera", 0);
    expect(useApp.getState().history).toHaveLength(0);
  });
});

describe("Programm neu starten", () => {
  it("beginnt wieder bei Woche 1 und behält Name, Antworten und Stufe", () => {
    const answers = { goal: "kraft", level: "neu", days: 3 } as unknown as NonNullable<ReturnType<typeof useApp.getState>["program"]>["answers"];
    useApp.setState({ program: { answers, done: 7, level: 6, startedAt: "2026-01-01T00:00:00.000Z", name: "Kraft-Start" } });
    actions.restartProgram();
    const p = useApp.getState().program!;
    expect(p).toMatchObject({ answers, done: 0, level: 6, name: "Kraft-Start" });
    expect(p.startedAt > "2026-01-01").toBe(true);
    useApp.setState({ program: null });
    actions.restartProgram();
    expect(useApp.getState().program).toBeNull();
  });
});
