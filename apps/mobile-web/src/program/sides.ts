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
  /** Dauer einer Wiederholung des Trainers (ms) und Dauer des Satzes (ms) – damit jede Seite in der Ausgangslage endet */
  cycle?: number;
  total?: number;
}

/** So lange (ms) blendet der Trainer vor und nach dem Umdrehen aus und ein – sonst spränge er in die andere Richtung. */
const FADE_MS = 220;
/** So lange (ms) bremst er vor dem Umdrehen in die Ausgangslage ab und läuft auf der anderen Seite wieder an. */
const SETTLE_MS = 800;

/** Weg nach `x` ms, wenn aus dem Stand sanft angelaufen wird; ab `w` wieder genau im normalen Takt. */
const settle = (x: number, w: number) => (x >= w ? x : w * (2 * (x / w) ** 2 - (x / w) ** 3));

/**
 * Bewegungszeit im Clip für die Zeit `t` auf einer Seite, die `length` ms dauert: ganze Wiederholungen (dafür läuft der
 * Clip etwas ruhiger oder schneller), am Anfang und Ende sanft – so steht der Trainer beim Umdrehen in der Ausgangslage.
 */
function sideMotion(t: number, length: number, cycle: number): number {
  const reps = Math.max(1, Math.floor(length / cycle + 0.35)); // im Zweifel lieber ruhiger als schneller
  const w = Math.min(SETTLE_MS, length / reps / 2);
  const x = Math.min(length, Math.max(0, t));
  const eased = x < length / 2 ? settle(x, w) : length - settle(length - x, w);
  return (eased * reps * cycle) / length;
}

/**
 * Welche Seite der Trainer zur Bewegungszeit `ms` zeigt und wie sichtbar er ist (1 = ganz, 0 = im Moment des Wechsels).
 * `ms` im Ergebnis: Bewegungszeit im Clip – jede Seite beginnt und endet in der Ausgangslage.
 */
export function sideAt(ms: number, side: SideSwitch | undefined): { ms: number; mirror: boolean; fade: number } {
  if (!side || side.at <= 0) return { ms, mirror: false, fade: 1 };
  const { at, each, cycle, total = 2 * at } = side;
  const turn = each ? Math.max(1, Math.round(ms / at)) * at : at;
  const second = ms >= at;
  const local = !second ? ms : each ? ms % at : ms - at;
  const length = second && !each && total > at ? total - at : at;
  return {
    ms: cycle ? sideMotion(local, length, cycle) : local,
    mirror: second && (!each || Math.floor(ms / at) % 2 === 1),
    fade: Math.min(1, Math.abs(ms - turn) / FADE_MS),
  };
}
