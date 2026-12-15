import { PACE_SECONDS, type Step } from "./planner";

/**
 * Einseitige Übungen (z. B. Beinpendeln, Seitstütz): Nach der Hälfte jedes Satzes wird die Seite gewechselt – der
 * Trainer erscheint dann gespiegelt und die Stimme sagt „Seite wechseln“. Gewechselt wird auf einer vollen Sekunde
 * (Zeitübungen) bzw. nach einer vollen Wiederholung im Takt, damit Ansage und Bild zusammenpassen.
 *
 * Bewegungszeit im Satz (ms), ab der die zweite Seite dran ist; null = Übung ist nicht einseitig.
 */
export function sideSwitchMs(step: Pick<Step, "seconds" | "reps">, sides: boolean | undefined): number | null {
  if (!sides) return null;
  if (step.seconds) return Math.round(step.seconds / 2) * 1000;
  if (step.reps) return Math.ceil(step.reps / 2) * PACE_SECONDS * 1000;
  return null;
}
