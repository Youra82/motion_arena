/**
 * Vorgerenderte Übungen des Foto-Trainers (tools/figuren/render_uebung.py → pack_uebung.py): je Trainer und Übung
 * eine Bildschleife unter `arena/renders/<trainer>/<übung>/` (clip.bin + meta.json, siehe clip-store.ts; beim Bauen neuer
 * Clips auch Einzelbilder f_NN.webp). Die Kniebeuge liegt wie bisher
 * direkt in `arena/renders/<trainer>/` (squat_NNN.webp, Bild je Tiefe). Gleiche Begleitdaten wie bei der Kniebeuge
 * (Fußlinie, Fußmitte, Standhöhe) – Arena und Kamera-Ansichten stellen jede Übung damit gleich auf den Boden.
 */

import type { ClipVideo } from "./clip-store";

export interface ClipMeta {
  /** Kniebeuge: Tiefen in %, Übungen: Bildnummern */
  frames: number[];
  size: [number, number];
  feetY: number;
  standPx: number;
  anchorX: number;
  /** loop = Schleife, pingpong = hin und zurück, hold = Standbild, once = einmal durch (Weg Stand → Ausgangslage) */
  mode?: "loop" | "pingpong" | "hold" | "once";
  /** Dauer einer Schleife in Sekunden (Wiederholungsübungen: eine Wiederholung im Takt) */
  cycle?: number;
  /** Haltung (nur pingpong): so viele Sekunden von `cycle` bleibt der Trainer in der Endstellung (Yoga). */
  hold?: number;
  /** Radius des Leuchtrings unter dem Trainer in Bildpixeln (wie weit die Füße sich von der Fußmitte entfernen) */
  ringPx?: number;
  /** Aufstellung von Übung und Weg Stand → Ausgangslage (Hülle von beiden): so springt er beim Übergang nicht zur Seite */
  place?: Pick<ClipMeta, "size" | "feetY" | "standPx" | "anchorX" | "ringPx">;
  /** Weg: wo er im Stand steht (Körperhöhen neben der Fußmitte der Übung) */
  standX?: number;
  /** Bilder stecken in clip.bin (sonst einzelne webp-Dateien) */
  video?: ClipVideo;
}

/** Was der Trainer gerade zeigt: Übung und Bewegungszeit im aktuellen Satz (ms). */
export interface TrainerClip {
  id: string;
  ms: number;
  /** andere Seite zeigen (einseitige Übung, zweite Satzhälfte) – gespiegelt um die Fußmitte */
  mirror?: boolean;
  /** Sichtbarkeit beim Seitenwechsel (1 = ganz, 0 = im Moment des Umdrehens) */
  fade?: number;
  /** Weg rückwärts zeigen (aufstehen) */
  back?: boolean;
  /** gleich danach gebraucht: schon laden */
  next?: string[];
}

export const SQUAT_CLIP = "squat";

/**
 * Der Trainer ist in jeder Übung gleich groß (Körpergröße), egal ob er steht oder liegt. Damit auch die breiteste Übung
 * samt Leuchtring hineinpasst (liegend mit gestreckten Armen), richtet sich seine Größe nach dieser festen Breite in
 * Körperhöhen – nicht nach der einzelnen Übung. Am Hochformat-Handy belegt sie höchstens `WIDEST_SHARE` der Bildbreite.
 */
export const WIDEST_CLIP = 1.35;
export const WIDEST_SHARE = 0.8;

/**
 * Übung → Ordner ihrer Bildschleife, wo er anders heißt: die Kniebeuge im Training läuft als Video-Schleife
 * („squat-video“); die Einzelbilder nach Tiefe im Trainer-Ordner bleiben für die Kamera-Kniebeuge (folgt deiner Tiefe).
 */
const CLIP_FOLDER: Record<string, string> = { squat: "squat-video" };
export const clipIdOf = (exerciseId: string) => CLIP_FOLDER[exerciseId] ?? exerciseId;

/**
 * Leuchtring und Schatten auf dem Weg Stand → Ausgangslage: im Stand klein unter seinen Füßen, unten so groß und an der
 * Stelle wie bei der Übung. `x` = Versatz zur Fußmitte der Übung (Körperhöhen), `p` = 0 (Stand) … 1 (Ausgangslage).
 */
export function groundAt(meta: Pick<ClipMeta, "standX" | "mode" | "frames">, index: number): { x: number; p: number } {
  if (meta.mode !== "once" || meta.standX === undefined) return { x: 0, p: 1 };
  const p = ease(index / Math.max(1, meta.frames.length - 1));
  return { x: meta.standX * (1 - p), p };
}

/** Übungen, deren Bildschleife schon in genau dieser Standhaltung beginnt (kein eigener Weg nötig). */
const NO_WAY = new Set(["inchworm"]);
/** Bildfolge Stand → Ausgangslage der Übung („auf/<übung>“, rückwärts = aufstehen). */
export const wayClip = (exerciseId: string) => (NO_WAY.has(exerciseId) ? clipIdOf(exerciseId) : `auf/${clipIdOf(exerciseId)}`);

export function clipFolder(trainer: string, clip: string): string {
  return clip === SQUAT_CLIP ? `arena/renders/${trainer}/` : `arena/renders/${trainer}/${clip}/`;
}

export function clipFile(clip: string, frame: number): string {
  return clip === SQUAT_CLIP ? `squat_${String(frame).padStart(3, "0")}.webp` : `f_${String(frame).padStart(2, "0")}.webp`;
}

/** Beim Halten einer Haltung (Yoga): ruhiger Atemzug (s) und wie viele Bilder der Trainer dabei sacht zurückgeht.
 *  Eine kurze Pause am Umkehrpunkt bleibt ganz ruhig – ein Atemzug in einer halben Sekunde sähe wie Zucken aus. */
const BREATH_S = 4.5;
const BREATH_FRAMES = 5;

/** Weich anfahren und abbremsen (0…1): an den Umkehrpunkten ruckartig umzudrehen sieht mechanisch aus. */
const ease = (x: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, x)))) / 2;

/** Bild der Schleife zur Bewegungszeit `ms` (Index in meta.frames). */
export function clipIndex(meta: Pick<ClipMeta, "frames" | "mode" | "cycle" | "hold">, ms: number, back = false): number {
  const n = meta.frames.length;
  if (n <= 1 || meta.mode === "hold") return 0;
  if (meta.mode === "once") {
    const p = Math.min(1, Math.max(0, ms / (Math.max(0.1, meta.cycle ?? 1) * 1000)));
    return Math.round((back ? 1 - p : p) * (n - 1));
  }
  const cycle = Math.max(0.1, meta.cycle ?? 1) * 1000;
  const p = (((ms % cycle) + cycle) % cycle) / cycle;
  if (meta.mode === "pingpong" && meta.hold) {
    const t = (p * cycle) / 1000;
    const move = Math.max(0.1, (cycle / 1000 - meta.hold) / 2);
    if (t < move) return Math.round(ease(t / move) * (n - 1));
    if (t < move + meta.hold) {
      const breaths = Math.round(meta.hold / BREATH_S);
      const dip = (1 - Math.cos(((t - move) / meta.hold) * breaths * 2 * Math.PI)) / 2;
      return Math.max(0, n - 1 - Math.round(dip * BREATH_FRAMES));
    }
    return Math.round(ease(1 - (t - move - meta.hold) / move) * (n - 1));
  }
  if (meta.mode === "pingpong") {
    const q = p < 0.5 ? p * 2 : 2 - p * 2;
    return Math.round(ease(q) * (n - 1));
  }
  return Math.min(n - 1, Math.floor(p * n));
}

/** Dauer des Wegs Stand → Ausgangslage in ms; 0 = keiner (Übung beginnt im Stand). */
export async function wayMs(trainer: string, exerciseId: string): Promise<number> {
  return NO_WAY.has(exerciseId) ? 0 : ((await clipMs(trainer, wayClip(exerciseId))) ?? 0);
}

const cycles = new Map<string, Promise<number | null>>();
/**
 * Dauer einer Wiederholung des Trainers in ms: eine Schleife seines Clips (meta.cycle; hin und zurück bei pingpong).
 * null = kein Clip (dann zählt die App im Standardtakt).
 */
export function repCycleMs(trainer: string, exerciseId: string): Promise<number | null> {
  return clipMs(trainer, clipIdOf(exerciseId));
}

function clipMs(trainer: string, clip: string): Promise<number | null> {
  const key = `${trainer}/${clip}`;
  let p = cycles.get(key);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}${clipFolder(trainer, clip)}meta.json`)
      .then((r) => (r.ok ? (r.json() as Promise<ClipMeta>) : null))
      .then((m) => (m?.cycle && m.mode !== "hold" && m.frames.length > 1 ? Math.round(m.cycle * 1000) : null))
      .catch(() => {
        cycles.delete(key); // später nochmal versuchen
        return null;
      });
    cycles.set(key, p);
  }
  return p;
}

/**
 * Übung → Darstellung: ihre Bildschleife (aus einem durchgehenden Video – Kniebeuge und halbe Kniebeuge auch; die
 * früheren Einzelbilder je Tiefe waren einzeln erzeugt und wirkten aneinandergereiht wie Zittern).
 */
export function clipView(clip: TrainerClip): { kind: "clip"; id: string; ms: number; back: boolean } {
  return { kind: "clip", id: clipIdOf(clip.id), ms: clip.ms, back: !!clip.back };
}

/**
 * Bewegungszeit des Trainers als eigene, gleichmäßig laufende Uhr. Die Messwerte (Handy-Anzeige ~5×/s) kommen
 * unregelmäßig – am iPhone mit Kamera und Erkennung oft erst nach einer halben Sekunde.
 * Würde die Uhr auf jeden Messwert springen bzw. bis zum nächsten anhalten, stünde der Trainer kurz still und spränge
 * dann mehrere Bilder weiter (wirkt wie Teleportieren). Deshalb läuft sie frei weiter und übernimmt einen Messwert nur,
 * wenn er deutlich abweicht (neuer Satz, Pause/Weiter, andere Übung).
 */
export class ClipClock {
  private base = 0;
  private at = 0;
  private running = false;
  private key = "";

  /** Abweichung, ab der die Uhr auf den Messwert springt (ms). */
  static readonly RESYNC_MS = 1000;

  /** `key` = was gerade läuft (Übung, Hingehen, Aufstehen): beim Wechsel beginnt die Uhr sofort neu. */
  value(ms: number, moving: boolean, now: number, key = ""): number {
    if (key !== this.key) {
      this.key = key;
      this.running = false;
    }
    if (!moving) {
      this.running = false;
      this.base = ms;
      this.at = now;
      return ms;
    }
    const predicted = this.base + (now - this.at);
    if (!this.running || Math.abs(ms - predicted) > ClipClock.RESYNC_MS) {
      this.running = true;
      this.base = ms;
      this.at = now;
      return ms;
    }
    return predicted;
  }
}

/**
 * Weiches Umblenden, wenn der Trainer nicht von selbst an die nächste Stelle kommt (andere Übung, andere Seite, Satz
 * mitten in der Bewegung beendet): kurz ausblenden, dann am neuen Platz einblenden – statt zu springen.
 */
export class ClipFade {
  static readonly MS = 200;
  private shown: { key: string; clip: TrainerClip } | null = null;
  private since = -Infinity;
  private leaving = false;

  /** `follow`: er kommt von selbst dorthin (z. B. Seitenwechsel im Satz, der selbst überblendet) – nur mitführen. */
  apply(key: string, clip: TrainerClip, now: number, follow = false): TrainerClip {
    if (follow && this.shown && !this.leaving) this.shown.key = key;
    if (!this.shown) this.shown = { key, clip };
    if (this.shown.key !== key && !this.leaving) {
      this.leaving = true;
      this.since = now;
    }
    const p = Math.min(1, (now - this.since) / ClipFade.MS);
    if (this.leaving && p < 1) return { ...this.shown.clip, next: clip.next, fade: (this.shown.clip.fade ?? 1) * (1 - p) };
    if (this.leaving) {
      this.leaving = false;
      this.since = now;
      this.shown = { key, clip };
      return { ...clip, fade: 0 };
    }
    this.shown = { key, clip };
    return p < 1 ? { ...clip, fade: (clip.fade ?? 1) * p } : clip;
  }

  /** Zeigt er gerade diese Übung (gleich welche Seite)? */
  on(exerciseId: string): boolean {
    return !!this.shown?.key.startsWith(`${exerciseId}|`);
  }

  reset(): void {
    this.shown = null;
    this.leaving = false;
    this.since = -Infinity;
  }
}
