import { ZONES, type BodyLoadResult, type LoadLevel, type ZoneId } from "@motion-arena/motion-scoring";

type Muscle = "oberschenkel" | "gesaess" | "wade" | "rumpf" | "schulter" | "arm";

/**
 * Was eine Übung trainiert: `main` = Hauptmuskeln (rot), `assist` = helfen mit (gelb). Bei Bein- und Po-Übungen nur
 * Beine und Po, bei Rumpf-Übungen vor allem der Rumpf usw. – die Markierung zeigt, worum es bei der Übung geht.
 * „rumpf“ umfasst auch Brust und Rücken, „schulter“ auch den Oberarm (so ist die Figur eingeteilt).
 */
export const EXERCISE_MUSCLES: Record<string, { main: Muscle[]; assist?: Muscle[] }> = {
  march: { main: ["oberschenkel"], assist: ["wade"] },
  "arm-circles": { main: ["schulter"] },
  "torso-twist": { main: ["rumpf"] },
  "leg-swings": { main: ["gesaess"], assist: ["oberschenkel"] },
  squat: { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "half-squat": { main: ["oberschenkel"], assist: ["gesaess"] },
  "prisoner-squat": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  lunge: { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "jump-squat": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "jump-lunge": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "calf-raise": { main: ["wade"] },
  "side-leg-raise": { main: ["gesaess"], assist: ["oberschenkel"] },
  "glute-bridge": { main: ["gesaess"], assist: ["oberschenkel"] },
  "table-bridge": { main: ["gesaess"], assist: ["oberschenkel"] },
  plank: { main: ["rumpf"], assist: ["schulter"] },
  "dead-bug": { main: ["rumpf"] },
  "side-plank": { main: ["rumpf"], assist: ["schulter"] },
  "side-plank-arm": { main: ["rumpf"], assist: ["schulter"] },
  "bird-dog": { main: ["rumpf"], assist: ["gesaess"] },
  "sit-up": { main: ["rumpf"] },
  "bicycle-crunch": { main: ["rumpf"], assist: ["oberschenkel"] },
  "russian-twist": { main: ["rumpf"] },
  "leg-raise": { main: ["rumpf"], assist: ["oberschenkel"] },
  "knee-pushup": { main: ["rumpf", "schulter"], assist: ["arm"] },
  pushup: { main: ["rumpf", "schulter"], assist: ["arm"] },
  "jumping-jack": { main: ["oberschenkel", "wade"], assist: ["schulter"] },
  "step-jack": { main: ["oberschenkel"], assist: ["schulter"] },
  "high-knees": { main: ["oberschenkel"], assist: ["wade"] },
  "burpee-light": { main: ["oberschenkel", "rumpf", "schulter"], assist: ["gesaess", "arm"] },
  burpee: { main: ["oberschenkel", "rumpf", "schulter"], assist: ["gesaess", "wade", "arm"] },
  "mountain-climber": { main: ["rumpf"], assist: ["schulter", "oberschenkel"] },
  "skater-step": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "cat-cow": { main: ["rumpf"] },
  "down-dog": { main: ["schulter", "rumpf"], assist: ["wade"] },
  "hip-circles": { main: ["gesaess"], assist: ["rumpf"] },
  "shoulder-circles": { main: ["schulter"] },
};

const muscleOf = (zone: ZoneId) => zone.replace(/[LR]$/, "") as Muscle;

/** Stufe einer Zone bei dieser Übung; ohne Übung (Pause) ist nichts markiert. */
export function trainedLevel(exerciseId: string, zone: ZoneId): LoadLevel {
  const m = EXERCISE_MUSCLES[exerciseId];
  const muscle = muscleOf(zone);
  return m?.main.includes(muscle) ? "hoch" : m?.assist?.includes(muscle) ? "mittel" : "gering";
}

const VALUE = { hoch: 1, mittel: 0.5, gering: 0, unsicher: 0 } as const;

/** Geführtes Training: Markierung nach der Übung statt nach der aus der Haltung geschätzten Beanspruchung. */
export function trainedLoad(exerciseId: string, measured: BodyLoadResult | null): BodyLoadResult | null {
  if (!measured) return null;
  const zones = { ...measured.zones };
  for (const zone of ZONES) {
    const level = trainedLevel(exerciseId, zone);
    zones[zone] = { level, value: VALUE[level] };
  }
  return { ...measured, zones };
}
