/** Bewegung des Kartenstapels: reine Rechnung, damit jede Zwischenstellung weich ist und sich testen lässt. */

/** So weit ragt jede hintere Karte hervor (px). */
export const STEP = 50;
/** Fingerweg für eine ganze Karte (px). */
export const DRAG_PER_CARD = 110;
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
  return {
    y: back * (n - 1) * STEP - arc * (LIFT + ((n - 1) * STEP) / 2),
    scale: 1 - 0.045 * (n - 1) * back,
    tilt: 50 * arc,
    z: p < 0.5 ? 30 : 1,
    front: 1 - smooth(p),
  };
}

/** Karte, auf der der Stapel nach dem Loslassen einrastet. `speed` in Karten je Sekunde. */
export function snapTo(start: number, pos: number, speed: number): number {
  const d = pos - start;
  const aim = Math.round(d + speed * 0.12);
  // ein kurzer, klarer Wisch reicht für eine Karte – außer der Finger geht schon wieder zurück
  if (aim === 0 && Math.abs(d) > 0.25 && speed * d >= 0) return start + Math.sign(d);
  return start + Math.max(-1, Math.min(1, aim));
}

/** Eine Feder ohne sichtbares Nachschwingen; `dt` in Sekunden. */
export function spring(pos: number, speed: number, target: number, dt: number): [number, number] {
  for (let left = Math.min(dt, 0.05); left > 1e-6; left -= 0.004) {
    const h = Math.min(left, 0.004);
    speed += ((target - pos) * 230 - speed * 27) * h;
    pos += speed * h;
  }
  return [pos, speed];
}
