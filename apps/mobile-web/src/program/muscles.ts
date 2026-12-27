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
  "sumo-squat": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  lunge: { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "reverse-lunge": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "lateral-lunge": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "jump-squat": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "jump-lunge": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "calf-raise": { main: ["wade"] },
  "side-leg-raise": { main: ["gesaess"], assist: ["oberschenkel"] },
  "glute-bridge": { main: ["gesaess"], assist: ["oberschenkel"] },
  "single-leg-bridge": { main: ["gesaess"], assist: ["oberschenkel"] },
  "table-bridge": { main: ["gesaess"], assist: ["oberschenkel"] },
  "donkey-kick": { main: ["gesaess"], assist: ["oberschenkel"] },
  "fire-hydrant": { main: ["gesaess"] },
  "standing-scale": { main: ["gesaess", "oberschenkel"] },
  plank: { main: ["rumpf"], assist: ["schulter"] },
  "shoulder-tap": { main: ["rumpf", "schulter"], assist: ["arm"] },
  "dead-bug": { main: ["rumpf"] },
  "side-plank": { main: ["rumpf"], assist: ["schulter"] },
  "side-plank-arm": { main: ["rumpf"], assist: ["schulter"] },
  "bird-dog": { main: ["rumpf"], assist: ["gesaess"] },
  superman: { main: ["rumpf"], assist: ["gesaess", "schulter"] },
  "sit-up": { main: ["rumpf"] },
  crunch: { main: ["rumpf"] },
  "heel-touch": { main: ["rumpf"] },
  "standing-crunch": { main: ["rumpf"], assist: ["oberschenkel"] },
  "bicycle-crunch": { main: ["rumpf"], assist: ["oberschenkel"] },
  "air-bike": { main: ["rumpf"], assist: ["oberschenkel"] },
  "reverse-crunch": { main: ["rumpf"], assist: ["oberschenkel"] },
  "flutter-kicks": { main: ["rumpf"], assist: ["oberschenkel"] },
  "scissor-legs": { main: ["rumpf"], assist: ["oberschenkel"] },
  "v-up": { main: ["rumpf"], assist: ["oberschenkel"] },
  "russian-twist": { main: ["rumpf"] },
  "leg-raise": { main: ["rumpf"], assist: ["oberschenkel"] },
  "hollow-hold": { main: ["rumpf"], assist: ["oberschenkel"] },
  "knee-pushup": { main: ["rumpf", "schulter"], assist: ["arm"] },
  pushup: { main: ["rumpf", "schulter"], assist: ["arm"] },
  "close-pushup": { main: ["arm", "schulter"], assist: ["rumpf"] },
  "wide-pushup": { main: ["rumpf", "schulter"], assist: ["arm"] },
  "pike-pushup": { main: ["schulter", "arm"], assist: ["rumpf"] },
  inchworm: { main: ["rumpf", "schulter"], assist: ["oberschenkel"] },
  "jumping-jack": { main: ["oberschenkel", "wade"], assist: ["schulter"] },
  "step-jack": { main: ["oberschenkel"], assist: ["schulter"] },
  "high-knees": { main: ["oberschenkel"], assist: ["wade"] },
  "butt-kicks": { main: ["oberschenkel", "wade"] },
  "burpee-light": { main: ["oberschenkel", "rumpf", "schulter"], assist: ["gesaess", "arm"] },
  burpee: { main: ["oberschenkel", "rumpf", "schulter"], assist: ["gesaess", "wade", "arm"] },
  "mountain-climber": { main: ["rumpf"], assist: ["schulter", "oberschenkel"] },
  "plank-jack": { main: ["rumpf"], assist: ["schulter", "oberschenkel"] },
  "skater-step": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "shadow-boxing": { main: ["schulter", "arm"], assist: ["rumpf"] },
  "cat-cow": { main: ["rumpf"] },
  "down-dog": { main: ["schulter", "rumpf"], assist: ["wade"] },
  cobra: { main: ["rumpf"], assist: ["schulter"] },
  "child-pose": { main: ["rumpf"], assist: ["gesaess", "schulter"] },
  "hip-flexor": { main: ["oberschenkel"], assist: ["gesaess"] },
  "greatest-stretch": { main: ["oberschenkel", "rumpf"], assist: ["schulter", "gesaess"] },
  "forward-fold": { main: ["oberschenkel"], assist: ["rumpf", "wade"] },
  "warrior-one": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "warrior-two": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "goddess": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "chair-pose": { main: ["oberschenkel", "gesaess"], assist: ["wade"] },
  "tree-pose": { main: ["wade", "oberschenkel"], assist: ["gesaess"] },
  "boat-pose": { main: ["rumpf"], assist: ["oberschenkel"] },
  "mountain-pose": { main: ["rumpf"], assist: ["schulter"] },
  "triangle-pose": { main: ["oberschenkel", "rumpf"], assist: ["schulter"] },
  "side-angle": { main: ["oberschenkel", "rumpf"], assist: ["gesaess", "schulter"] },
  "dancer-pose": { main: ["oberschenkel"], assist: ["rumpf", "gesaess", "schulter"] },
  "camel-pose": { main: ["rumpf"], assist: ["oberschenkel", "schulter"] },
  "pigeon-pose": { main: ["gesaess"], assist: ["oberschenkel"] },
  "seated-twist": { main: ["rumpf"], assist: ["gesaess"] },
  "seated-fold": { main: ["oberschenkel"], assist: ["rumpf", "wade"] },
  "garland-pose": { main: ["oberschenkel"], assist: ["gesaess", "rumpf"] },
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
