import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../persist";
import { isTvState } from "./protocol";
import { tvStateFrom } from "./phone-link";
import { useApp, type GuidedView } from "../store";

const guided: GuidedView = {
  name: "Knieheben im Stand",
  set: "Satz 1 von 2",
  phase: "work",
  big: "27",
  unit: "s",
  caption: "Durchhalten – sauber bleiben",
  cues: ["Aufrecht stehen", "Knie abwechselnd bis Hüfthöhe", "Arme schwingen mit"],
  ex: "high-knees",
  moveMs: 3200,
  moving: true,
};

function liveGuided(view: GuidedView | null) {
  useApp.setState({
    settings: { ...DEFAULT_SETTINGS },
    screen: "live",
    liveMode: "guided",
    stage: "guided",
    viewMode: "arena",
    guidedView: view,
  });
  return JSON.parse(JSON.stringify(tvStateFrom(useApp.getState())));
}

describe("Geführte Übung im Raum – Fernseher", () => {
  it("sendet die Anzeige (Name, Satz, Zahl, Hinweise) und der Fernseher akzeptiert sie", () => {
    const st = liveGuided(guided);
    expect(st.hud).toMatchObject({ stage: "guided", guided });
    expect(st.hud.arena).toBeUndefined(); // keine Kniebeugen-Wertung im geführten Modus
    expect(isTvState(st)).toBe(true);
  });

  it("verwirft kaputte oder überlange Anzeigen", () => {
    const st = liveGuided(guided);
    expect(isTvState({ ...st, hud: { ...st.hud, guided: { ...guided, phase: "tanzen" } } })).toBe(false);
    expect(isTvState({ ...st, hud: { ...st.hud, guided: { ...guided, cues: Array(7).fill("x") } } })).toBe(false);
    expect(isTvState({ ...st, hud: { ...st.hud, guided: { ...guided, caption: "x".repeat(500) } } })).toBe(false);
    expect(isTvState({ ...st, hud: { ...st.hud, stage: "unbekannt" } })).toBe(false);
    expect(isTvState({ ...st, hud: { ...st.hud, guided: { ...guided, moveMs: -5 } } })).toBe(false);
    expect(isTvState({ ...st, hud: { ...st.hud, guided: { ...guided, ex: "x".repeat(80) } } })).toBe(false);
    expect(isTvState({ ...st, hud: { ...st.hud, guided: { ...guided, mirror: "ja" } } })).toBe(false);
  });

  it("überträgt den Seitenwechsel einseitiger Übungen (Trainer gespiegelt)", () => {
    const st = liveGuided({ ...guided, mirror: true });
    expect(isTvState(st)).toBe(true);
    expect(st.hud.guided.mirror).toBe(true);
  });
});
