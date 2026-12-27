import { PACE_SECONDS, type Step } from "./planner";

/**
 * Einseitige Übungen (z. B. Beinpendeln, Seitstütz): Nach der Hälfte jedes Satzes wird die Seite gewechselt – der
 * Trainer erscheint dann gespiegelt und ein Doppelton zeigt den Wechsel an. Gewechselt wird auf einer vollen Sekunde
 * (Zeitübungen) bzw. nach einer vollen Wiederholung des Trainers (`repMs`: Dauer einer Wiederholung, wie sein Clip).
 * "each": Seitenwechsel nach jeder Wiederholung (weltbeste Dehnung).
 *
 * Bewegungszeit im Satz (ms), ab der die zweite Seite dran ist; null = Übung ist nicht einseitig.
 */
export function sideSwitchMs(step: Pick<Step, "seconds" | "reps">, sides: boolean | "each" | undefined, repMs = PACE_SECONDS * 1000): number | null {
  if (!sides) return null;
  if (sides === "each" && step.reps) return repMs;
  if (step.seconds) return Math.round(step.seconds / 2) * 1000;
  if (step.reps) return Math.ceil(step.reps / 2) * repMs;
  return null;
}

/** Seitenwechsel des Satzes: erster Wechsel bei `at` ms; `each` = danach alle `at` ms wieder. */
export interface SideSwitch {
  at: number;
  each?: boolean;
}

/** So lange (ms) blendet der Trainer vor und nach dem Umdrehen aus und ein – sonst spränge er in die andere Richtung. */
const FADE_MS = 220;

/**
 * Welche Seite der Trainer zur Bewegungszeit `ms` zeigt und wie sichtbar er ist (1 = ganz, 0 = im Moment des Wechsels).
 * `ms` im Ergebnis: Zeit seit dem Wechsel – die zweite Seite beginnt wieder in der Ausgangshaltung.
 */
export function sideAt(ms: number, side: SideSwitch | undefined): { ms: number; mirror: boolean; fade: number } {
  if (!side || side.at <= 0) return { ms, mirror: false, fade: 1 };
  const turn = side.each ? Math.max(1, Math.round(ms / side.at)) * side.at : side.at;
  return {
    ms: ms < side.at ? ms : side.each ? ms % side.at : ms - side.at,
    mirror: ms >= side.at && (!side.each || Math.floor(ms / side.at) % 2 === 1),
    fade: Math.min(1, Math.abs(ms - turn) / FADE_MS),
  };
}
