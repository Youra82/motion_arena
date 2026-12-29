/**
 * Weg des Trainers zwischen Stand und Übung: Er beginnt jede Übung im Stehen, geht kurz vor dem Satz in die Ausgangslage
 * und steht danach wieder auf. Beides kostet keine Trainingszeit – es läuft im Countdown bzw. am Anfang der Pause.
 */
export interface TrainerWay {
  /** Übung, zu deren Ausgangslage der Weg gehört */
  ex: string;
  /** Zeit seit Beginn dieses Wegstücks (ms) */
  ms: number;
  moving: boolean;
  /** hin = aus dem Stand in die Ausgangslage, auf = zurück in den Stand, da = er ist schon in der Ausgangslage */
  part: "hin" | "auf" | "da";
  /** zweite Seite einer einseitigen Übung: gespiegelt aufstehen */
  mirror?: boolean;
  /** Satz vorzeitig beendet (mitten in der Bewegung): weich überblenden statt springen */
  cut?: boolean;
}

/** Zuletzt beendeter Satz: Übung, Seite am Ende und Dauer des Aufstehens (ms). */
export interface LastSet {
  ex: string;
  mirror: boolean;
  cut: boolean;
  up: number;
}

/** So lange (ms) bleibt er zwischen Aufstehen und Hingehen mindestens stehen, sonst wirkt es gehetzt. */
export const STAND_MS = 600;
/** So früh (ms) vor dem Satz ist er in der Ausgangslage. */
export const SETTLED_MS = 250;

/**
 * Was der Trainer vor bzw. nach einem Satz zeigt. `since` = Zeit seit dem letzten Satz bzw. seit Beginn des Countdowns,
 * `left` = Zeit bis zum nächsten Satz (null = wartet auf „Satz starten“), `down` = Dauer des Hingehens (0 = kein Weg
 * vorhanden, z. B. weil die Übung ohnehin im Stand beginnt).
 */
export function trainerWay(next: string, down: number, since: number, left: number | null, last: LastSet | null): TrainerWay {
  const up = last?.up ?? 0;
  const room = left === null ? Infinity : since + left;
  const fits = room >= up + STAND_MS + down + SETTLED_MS;
  // zu kurze Pause: vor dem nächsten Satz derselben Übung bleibt er gleich unten, sonst steht er sofort da
  if (last && !fits && last.ex === next && !last.mirror) return { ex: next, ms: 0, moving: false, part: "da", ...(last.cut && { cut: true }) };
  if (last && fits && since < up) return { ex: last.ex, ms: since, moving: true, part: "auf", ...(last.mirror && { mirror: true }), ...(last.cut && { cut: true }) };
  if (left === null || left > down + SETTLED_MS) return { ex: next, ms: 0, moving: false, part: "hin" };
  return { ex: next, ms: down + SETTLED_MS - left, moving: true, part: "hin" };
}
