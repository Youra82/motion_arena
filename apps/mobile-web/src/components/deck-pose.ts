/** Bewegung des Kartenstapels: reine Rechnung, damit jede Zwischenstellung weich ist und sich testen lässt. */

/** So weit ragt jede hintere Karte hervor (px). */
export const STEP = 50;
/** Fingerweg für eine ganze Karte (px): so gewählt, dass die Karte anfangs genau so weit steigt wie der Finger. */
export const DRAG_PER_CARD = 150;
/** So weit hebt sich die Karte, wenn sie über die Kante nach hinten kippt (px). */
const LIFT = 50;

export interface CardPose {
  y: number;
  scale: number;
  /** Kippen nach hinten (Grad) */
  tilt: number;
  z: number;
  /** 1 = vorn (farbig, mit Untertitel), 0 = hinten (dunkel); dazwischen überblendet */
  front: number;
}

const mod = (v: number, n: number) => ((v % n) + n) % n;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Lage der Karte `i` von `n`, wenn der Stapel bei `pos` steht (0 = erste Karte vorn, 0.5 = halb zur zweiten gedreht). */
export function cardPose(i: number, n: number, pos: number): CardPose {
  const u = mod(i - pos, n);
  if (u <= n - 1) return { y: u * STEP, scale: 1 - 0.045 * u, tilt: 0, z: Math.round(20 - u * 2), front: Math.max(0, 1 - u) };
  // Zwischen vorn und ganz hinten: anheben und kippen, am höchsten Punkt hinter die anderen, dort absinken
  const p = n - u;
  const back = smooth(p);
  const arc = Math.sin(Math.PI * p);
  const y = p < 0.5 ? -LIFT * arc : -LIFT + (LIFT + (n - 1) * STEP) * smooth(2 * p - 1);
  return {
    y,
    scale: 1 - 0.045 * (n - 1) * back,
    tilt: 50 * arc,
    z: p < 0.5 ? 30 : 1,
    front: 1 - smooth(p),
  };
}

/**
 * Karte, auf der der Stapel nach dem Loslassen einrastet. `start` = Karte, auf die er vor dem Anfassen zulief, `from` =
 * Stand beim Anfassen, `speed` in Karten je Sekunde. Der Schwung trägt nur bis zur nächsten Karte, wie beim Blättern
 * auf dem iPhone; mehrere schnelle Wische hintereinander zählen jeder für sich.
 */
export function snapTo(start: number, pos: number, speed: number, from = start): number {
  const moved = pos - from;
  const dir = Math.sign(moved);
  if (Math.abs(speed) > 1.2) {
    // zurückgezogen: in diese Richtung zur nächsten Karte
    if (speed * moved <= 0) return speed > 0 ? Math.ceil(pos) : Math.floor(pos);
    return dir > 0 ? Math.max(Math.ceil(pos), start + 1) : Math.min(Math.floor(pos), start - 1);
  }
  const near = Math.round(pos);
  // ein kurzer, ruhiger Zug reicht auch – außer der Finger geht schon wieder zurück
  return near === start && Math.abs(moved) > 0.2 && speed * moved >= 0 ? start + dir : near;
}

/** Auslaufen wie auf dem iPhone (dort gemessen): Schwung mitnehmen, in gut 0,35 s ganz weich zur Ruhe, kein Nachwippen. */
export function spring(pos: number, speed: number, target: number, dt: number): [number, number] {
  for (let left = Math.min(dt, 0.05); left > 1e-6; left -= 0.004) {
    const h = Math.min(left, 0.004);
    speed += ((target - pos) * 190 - speed * 27.6) * h;
    pos += speed * h;
  }
  return [pos, speed];
}
