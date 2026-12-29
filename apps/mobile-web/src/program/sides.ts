import { PACE_SECONDS, type Step } from "./planner";

/**
 * Einseitige Übungen (z. B. Beinpendeln, Seitstütz): Nach der Hälfte jedes Satzes wird die Seite gewechselt – der
 * Trainer erscheint dann gespiegelt und ein Doppelton zeigt den Wechsel an. Gewechselt wird auf einer vollen Sekunde
 * (Zeitübungen) bzw. nach einer vollen Wiederholung des Trainers (`repMs`: Dauer einer Wiederholung, wie sein Clip).
 * Zum Umstellen gibt es eine kurze Pause (`sides` Sekunden, Exercise.sides) – Zeit bzw. Wiederholungen stehen so lange.
 *
 * Zeit im Satz (ms), nach der die erste Seite fertig ist; null = Übung ist nicht einseitig.
 */
export function sideSwitchMs(step: Pick<Step, "seconds" | "reps">, sides: number | undefined, repMs = PACE_SECONDS * 1000): number | null {
  if (!sides) return null;
  if (step.seconds) return Math.round(step.seconds / 2) * 1000;
  if (step.reps) return Math.ceil(step.reps / 2) * repMs;
  return null;
}

/** Seitenwechsel des Satzes: erste Seite bis `at` ms, dann `gap` ms zum Umstellen, dann die zweite Seite. */
export interface SideSwitch {
  at: number;
  gap?: number;
  /** Dauer einer Wiederholung des Trainers (ms) und Übungszeit beider Seiten ohne Umstellen (ms) – damit jede Seite in
   *  der Ausgangslage endet */
  cycle?: number;
  total?: number;
}

/** So lange (ms) blendet der Trainer vor und nach dem Umdrehen aus und ein – sonst spränge er in die andere Richtung. */
const FADE_MS = 220;
/** Beim Umstellen steht er erst kurz in der Ausgangslage und zeigt dann früh die neue Seite – zum Nachmachen. */
const TURN_MS = 1200;
/** So lange (ms) bremst er vor dem Umdrehen in die Ausgangslage ab und läuft auf der anderen Seite wieder an. */
const SETTLE_MS = 800;

/** Weg nach `x` ms, wenn aus dem Stand sanft angelaufen wird; ab `w` wieder genau im normalen Takt. */
const settle = (x: number, w: number) => (x >= w ? x : w * (2 * (x / w) ** 2 - (x / w) ** 3));

/**
 * Bewegungszeit im Clip für die Zeit `t` auf einer Seite (bzw. in einem Zeitsatz), die `length` ms dauert: ganze Wiederholungen (dafür läuft der
 * Clip etwas ruhiger oder schneller), am Anfang und Ende sanft – so steht der Trainer beim Umdrehen in der Ausgangslage.
 */
export function sideMotion(t: number, length: number, cycle: number): number {
  const reps = Math.max(1, Math.floor(length / cycle + 0.35)); // im Zweifel lieber ruhiger als schneller
  const w = Math.min(SETTLE_MS, length / reps / 2);
  const x = Math.min(length, Math.max(0, t));
  const eased = x < length / 2 ? settle(x, w) : length - settle(length - x, w);
  return (eased * reps * cycle) / length;
}

/** Geleistete Übungszeit (ms) nach `ms` im Satz: beim Umstellen bleibt sie stehen. */
export function workedMs(ms: number, side: SideSwitch | undefined): number {
  if (!side || ms <= side.at) return ms;
  return Math.max(side.at, ms - (side.gap ?? 0));
}

/** Restzeit zum Umstellen (ms), 0 = gerade kein Seitenwechsel. */
export function changeLeftMs(ms: number, side: SideSwitch | undefined): number {
  return side && ms >= side.at ? Math.max(0, side.at + (side.gap ?? 0) - ms) : 0;
}

/**
 * Welche Seite der Trainer zur Zeit `ms` im Satz zeigt und wie sichtbar er ist (1 = ganz, 0 = im Moment des Umdrehens).
 * `ms` im Ergebnis: Bewegungszeit im Clip – jede Seite beginnt und endet in der Ausgangslage, beim Umstellen steht er.
 */
export function sideAt(ms: number, side: SideSwitch | undefined): { ms: number; mirror: boolean; fade: number } {
  if (!side || side.at <= 0) return { ms, mirror: false, fade: 1 };
  const { at, gap = 0, cycle, total = 2 * at } = side;
  const turn = at + Math.min(TURN_MS, gap / 2);
  const second = ms >= at;
  const local = second ? Math.max(0, ms - at - gap) : ms;
  const length = second && total > at ? total - at : at;
  return {
    ms: cycle ? sideMotion(local, length, cycle) : local,
    mirror: ms >= turn,
    fade: Math.min(1, Math.abs(ms - turn) / FADE_MS),
  };
}
