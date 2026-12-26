import {
  evaluateCheck,
  type CheckArea,
  type CheckData,
  type CheckEvaluation,
  type CheckPain,
  type CheckView,
} from "@motion-arena/motion-scoring";
import type { CheckEntry } from "../persist";
import type { GuidedView } from "../store";
import { exerciseById } from "./catalog";
import { resolveExercise, type Step } from "./planner";

/** Was der Körper-Check für die App bedeutet: Anzeige im Raum, Texte zum Ergebnis, Empfehlung, passende Übungen. */

const DAY = 86_400_000;
/** So lange gilt eine Empfehlung für neue Programme und den Regler; danach lohnt ein neuer Check. */
const VALID_DAYS = 90;
/** Ab dann schlägt die Startseite einen neuen Check vor. */
const REPEAT_DAYS = 28;

export const evaluate = (e: CheckEntry): CheckEvaluation => evaluateCheck(e.data, e.age, e.pain);

const ageDays = (e: CheckEntry, now: number) => (now - Date.parse(e.date)) / DAY;

/** Empfohlene Stufe aus dem letzten Check, null ohne (aktuellen, aussagekräftigen) Check. */
export function recommendedLevel(checks: CheckEntry[], now = Date.now()): number | null {
  const last = checks.at(-1);
  return last && ageDays(last, now) <= VALID_DAYS ? evaluate(last).level : null;
}

export const checkDue = (checks: CheckEntry[], now = Date.now()) => !checks.length || ageDays(checks.at(-1)!, now) >= REPEAT_DAYS;

/** Haltung, die der Trainer je Test zeigt: Standbild aus einer vorhandenen Bildschleife (ms), Kniebeugen in Bewegung. */
const SHOW: Record<CheckView["test"], { ex: string; ms: number; mirror?: boolean }> = {
  front: { ex: "shoulder-circles", ms: 0 },
  side: { ex: "calf-raise", ms: 0 },
  arms: { ex: "step-jack", ms: 328 },
  legs: { ex: "squat", ms: 0 },
  balance1: { ex: "march", ms: 570 },
  balance2: { ex: "march", ms: 570, mirror: true },
};

/** Anzeige des Checks im Raum – dieselbe Form wie geführte Übungen, damit Trainer und Fernseher ohne Sonderweg mitlaufen. */
export function checkGuidedView(v: CheckView): GuidedView {
  const show = SHOW[v.test];
  return {
    name: v.title,
    set: `Test ${v.index + 1} von 6`,
    phase: v.phase === "position" ? "manual" : v.phase === "ready" ? "ready" : v.phase === "measure" ? "work" : "rest",
    big: v.big,
    unit: v.unit,
    caption: v.caption,
    cues: [],
    ex: show.ex,
    moveMs: show.ms,
    moving: v.test === "legs" && v.phase === "measure",
    ...(show.mirror && { mirror: true }),
  };
}

export const AREA_LABEL: Record<CheckArea, string> = { haltung: "Haltung", schultern: "Schultern", beine: "Beinkraft", gleichgewicht: "Gleichgewicht" };

export function rating(score: number | null): { text: string; tone: "good" | "mid" | "low" | "none" } {
  if (score === null) return { text: "nicht gemessen", tone: "none" };
  return score >= 75 ? { text: "stark", tone: "good" } : score >= 45 ? { text: "solide", tone: "mid" } : { text: "ausbaufähig", tone: "low" };
}

const r = Math.round;

/** Gemessenes in Worten: `value` = Messwerte, `note` = was daran auffällt (oder leer). */
export function finding(area: CheckArea, d: CheckData): { value: string; note: string } {
  if (area === "beine") {
    if (d.squats === null) return { value: "", note: "" };
    const notes: string[] = [];
    if (d.kneesIn) notes.push("Die Knie knicken nach innen – beim Hochkommen bewusst nach außen drücken.");
    if (d.squatDepth !== null && d.squatDepth < 0.75) notes.push("Eher flach – mit der Zeit etwas tiefer gehen.");
    if (d.squatDiff !== null && d.squatDiff > 15) notes.push("Du belastest beide Beine unterschiedlich.");
    return { value: `${d.squats} Kniebeugen in 30 s`, note: notes.join(" ") };
  }
  if (area === "gleichgewicht") {
    const [l, rr] = [d.balanceLeft, d.balanceRight];
    if (l === null && rr === null) return { value: "", note: "" };
    const s = (v: number | null) => (v === null ? "–" : `${Math.floor(v)} s`);
    const diff = l !== null && rr !== null && Math.abs(l - rr) >= 8 ? `Auf dem ${l < rr ? "linken" : "rechten"} Bein deutlich wackliger.` : "";
    return { value: `links ${s(l)} · rechts ${s(rr)} (höchstens 30 s)`, note: diff };
  }
  if (area === "schultern") {
    const [l, rr] = [d.armLeft, d.armRight];
    if (l === null && rr === null) return { value: "", note: "" };
    const s = (v: number | null) => (v === null ? "–" : `${r(v)}°`);
    const diff = l !== null && rr !== null && Math.abs(l - rr) >= 12 ? `Der ${l < rr ? "linke" : "rechte"} Arm kommt weniger weit hoch.` : "";
    return { value: `Arme heben: links ${s(l)} · rechts ${s(rr)} (180° = senkrecht)`, note: diff };
  }
  const parts: string[] = [];
  const notes: string[] = [];
  if (d.shoulderTilt !== null) {
    const t = Math.abs(d.shoulderTilt);
    parts.push(t < 2 ? "Schultern gerade" : `Schultern ${r(t)}° schief`);
    if (t >= 3) notes.push(`Die ${d.shoulderTilt > 0 ? "linke" : "rechte"} Schulter steht höher.`);
  }
  if (d.hipTilt !== null) {
    const t = Math.abs(d.hipTilt);
    parts.push(t < 2 ? "Becken gerade" : `Becken ${r(t)}° schief`);
  }
  if (d.headForward !== null) {
    parts.push(d.headForward <= 20 ? "Kopf über den Schultern" : `Kopf ${r(d.headForward)}° vorn`);
    if (d.headForward > 25) notes.push("Der Kopf steht vor den Schultern – typisch bei viel Sitzen.");
  }
  return { value: parts.join(" · "), note: notes.join(" ") };
}

/** Auffällig genug, um es untersuchen zu lassen (deutlicher Seitenunterschied, kaum Halt auf einem Bein)? */
export function worthSeeingDoctor(d: CheckData): boolean {
  const gap = (a: number | null, b: number | null, by: number) => a !== null && b !== null && Math.abs(a - b) >= by;
  const holds = [d.balanceLeft, d.balanceRight].filter((v): v is number => v !== null);
  return gap(d.armLeft, d.armRight, 25) || (holds.length > 0 && Math.min(...holds) < 5) || Math.abs(d.shoulderTilt ?? 0) >= 7;
}

/** Übungen je Bereich, wichtigste zuerst. */
const HELP: Record<CheckArea, string[]> = {
  haltung: ["bird-dog", "shoulder-circles", "cat-cow", "dead-bug"],
  schultern: ["shoulder-circles", "arm-circles", "cat-cow", "torso-twist"],
  beine: ["half-squat", "glute-bridge", "calf-raise", "side-leg-raise"],
  gleichgewicht: ["side-leg-raise", "march", "leg-swings", "bird-dog"],
};

/** Vier bis fünf Übungen für die schwächsten Bereiche, bei Beschwerden schonend ersetzt; Umfang nach der Empfehlung. */
export function checkWorkout(focus: CheckArea[], pain: CheckPain, level: number | null): Step[] {
  const ids: string[] = [];
  const areas = focus.slice(0, 3);
  for (let i = 0; i < 4 && ids.length < 5; i++)
    for (const a of areas) {
      const id = HELP[a][i];
      const ok = id ? resolveExercise(id, pain) : null;
      if (ok && !ids.includes(ok) && ids.length < 5) ids.push(ok);
    }
  const l = level ?? 4;
  return ids.map((exerciseId) =>
    exerciseById(exerciseId)!.measure === "reps" ? { exerciseId, sets: 2, reps: Math.max(6, Math.min(14, 5 + l)) } : { exerciseId, sets: 2, seconds: Math.max(20, Math.min(40, 15 + l * 3)) },
  );
}
