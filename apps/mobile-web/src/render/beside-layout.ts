import { LM, type Landmark } from "@motion-arena/shared";
import { WIDEST_CLIP, WIDEST_SHARE } from "./trainer-clips";

/**
 * Aufstellung im Training: du links, der Trainer rechts daneben. Beide sind gleich groß, und zwar in jeder Übung – so
 * bemessen, dass die breiteste Übung des Trainers (liegend) und du nebeneinander in das Bild passt.
 */

/** Körperhöhe (Stand) von Person und Trainer in Bildpunkten. */
export function besideHeight(cw: number, ch: number): number {
  const portrait = cw < ch;
  return Math.min(ch * (portrait ? 0.38 : 0.5), (cw * (portrait ? WIDEST_SHARE : 0.5)) / WIDEST_CLIP);
}

const VISIBLE = 0.5;
/** Rumpf + Oberschenkel + Unterschenkel als Anteil der Körperhöhe (eher groß angesetzt: im Stand zählt Knöchel–Nase) */
const SEGMENTS = 0.82;

export interface PersonMeasure {
  /** Körperhöhe im Stand, geschätzt aus dieser Haltung (gleiche Einheit wie die Punkte) */
  stand: number;
  /** tiefster Körperpunkt: Sohle, im Liegen Hände, Knie oder Hüfte */
  bottom: number;
  /** Hüftmitte und Ausdehnung nach links und rechts davon */
  hipX: number;
  left: number;
  right: number;
}

/**
 * Person vermessen. Die Größe kommt aus Knöchel–Nase (Stand) oder aus den Körperabschnitten, je nachdem was mehr ergibt:
 * Im Liegen ist Knöchel–Nase fast null, die Figur würde sonst riesig.
 */
export function measurePerson(lms: Landmark[], toPoint: (p: Landmark) => readonly [number, number]): PersonMeasure | null {
  const at = (i: number) => (lms[i] && lms[i]!.visibility >= VISIBLE ? toPoint(lms[i]!) : null);
  const pairs = [
    [LM.LEFT_SHOULDER, LM.LEFT_HIP, LM.LEFT_KNEE, LM.LEFT_ANKLE],
    [LM.RIGHT_SHOULDER, LM.RIGHT_HIP, LM.RIGHT_KNEE, LM.RIGHT_ANKLE],
  ].map((ids) => ids.map(at));
  const nose = at(LM.NOSE);
  const hips = pairs.map((p) => p[1]).filter((p) => !!p);
  const ankles = pairs.map((p) => p[3]).filter((p) => !!p);
  if (!nose || !hips.length || !ankles.length) return null;
  let stand = (Math.max(...ankles.map((p) => p[1])) - nose[1]) * 1.12;
  for (const p of pairs) {
    if (p.some((q) => !q)) continue;
    let sum = 0;
    for (let i = 1; i < p.length; i++) sum += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]);
    stand = Math.max(stand, sum / SEGMENTS);
  }
  const seen = lms.map((_, i) => at(i)).filter((p) => !!p);
  const xs = seen.map((p) => p[0]);
  const hipX = hips.reduce((s, p) => s + p[0], 0) / hips.length;
  return { stand, bottom: Math.max(...seen.map((p) => p[1])), hipX, left: hipX - Math.min(...xs), right: Math.max(...xs) - hipX };
}

/** linke Kante der aktuellen Übung des Trainers (Anteil der Bildbreite), gesetzt beim Zeichnen des Trainers */
let trainerLeft = 0.6;
export function noteTrainerLeft(share: number): void {
  if (Number.isFinite(share)) trainerLeft = Math.max(0, Math.min(1, share));
}

/** Reicht der Platz über den Knöpfen nicht, damit du weiter vorn liegst, liegt der Trainer entsprechend weiter hinten. */
let trainerBack = 0;
export const trainerBackPx = () => trainerBack;
export function splitLower(lower: number, room: number): number {
  const own = Math.max(0, Math.min(lower, room));
  trainerBack = lower - own;
  return own;
}

/** So lange zählen die letzten Haltungen: Armkreisen oder eine Kniebeuge verändern weder Größe noch Platz. */
const WINDOW_MS = 8000;
const PAD = 0.06;

/** Platz der Person neben dem Trainer: ganz im Bild und, wo es geht, ohne Überschneidung. Ändert sich nur langsam. */
export class PersonSpot {
  private samples: Array<{ at: number; stand: number; left: number; right: number }> = [];
  private x = 0;
  private lower = 0;
  private at = -Infinity;

  /**
   * `height` = Körperhöhe im Bild. Ergebnis in Bildpunkten: `stand` = Körperhöhe in der Quelle, `x` = Hüftmitte,
   * `lower` = so viel tiefer als der Trainer (nur hochkant, wenn beide liegen und nebeneinander nicht hineinpassen: du vorn,
   * er dahinter).
   */
  update(m: PersonMeasure, cw: number, ch: number, height: number, now: number): { stand: number; x: number; lower: number } {
    const fresh = now < this.at || now - this.at > 1500;
    if (fresh) this.samples = [];
    this.samples = this.samples.filter((s) => now - s.at < WINDOW_MS);
    this.samples.push({ at: now, stand: m.stand, left: m.left, right: m.right });
    const stand = Math.max(...this.samples.map((s) => s.stand));
    const recent = this.samples.filter((s) => now - s.at < WINDOW_MS / 2);
    const left = (Math.max(...recent.map((s) => s.left)) / stand + PAD) * height;
    const right = (Math.max(...recent.map((s) => s.right)) / stand + PAD) * height;
    const free = trainerLeft * cw;
    let x = Math.min(cw * (cw < ch ? 0.27 : 0.34), free - right);
    x = Math.max(x, cw * 0.015 + left);
    x = Math.min(x, Math.max(cw * 0.985 - right, cw / 2));
    const overlap = (x + right - free) / height;
    const lower = cw < ch && left + right > 0.75 * height ? Math.max(0, Math.min(1, overlap / 0.3)) * 0.28 * height : 0;
    const a = fresh ? 1 : 1 - Math.exp(-Math.max(0, now - this.at) / 350);
    this.x += (x - this.x) * a;
    this.lower += (lower - this.lower) * a;
    this.at = now;
    return { stand, x: this.x, lower: this.lower };
  }
}
