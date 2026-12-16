import { PACE_SECONDS, type Step } from "./planner";

/**
 * Einseitige Übungen (z. B. Beinpendeln, Seitstütz): Nach der Hälfte jedes Satzes wird die Seite gewechselt – der
 * Trainer erscheint dann gespiegelt und ein Doppelton zeigt den Wechsel an. Gewechselt wird auf einer vollen Sekunde
 * (Zeitübungen) bzw. nach einer vollen Wiederholung des Trainers (`repMs`: Dauer einer Wiederholung, wie sein Clip).
 *
 * Bewegungszeit im Satz (ms), ab der die zweite Seite dran ist; null = Übung ist nicht einseitig.
 */
export function sideSwitchMs(step: Pick<Step, "seconds" | "reps">, sides: boolean | undefined, repMs = PACE_SECONDS * 1000): number | null {
  if (!sides) return null;
  if (step.seconds) return Math.round(step.seconds / 2) * 1000;
  if (step.reps) return Math.ceil(step.reps / 2) * repMs;
  return null;
}
