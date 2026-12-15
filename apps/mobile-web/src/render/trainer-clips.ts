/**
 * Vorgerenderte Übungen des Foto-Trainers (tools/figuren/render_uebung.py → pack_uebung.py): je Trainer und Übung
 * eine Bildschleife unter `arena/renders/<trainer>/<übung>/` (f_NN.webp + meta.json). Die Kniebeuge liegt wie bisher
 * direkt in `arena/renders/<trainer>/` (squat_NNN.webp, Bild je Tiefe). Gleiche Begleitdaten wie bei der Kniebeuge
 * (Fußlinie, Fußmitte, Standhöhe) – Arena und Kamera-Ansichten stellen jede Übung damit gleich auf den Boden.
 */

export interface ClipMeta {
  /** Kniebeuge: Tiefen in %, Übungen: Bildnummern */
  frames: number[];
  size: [number, number];
  feetY: number;
  standPx: number;
  anchorX: number;
  /** loop = Schleife, pingpong = hin und zurück, hold = Standbild */
  mode?: "loop" | "pingpong" | "hold";
  /** Dauer einer Schleife in Sekunden (Wiederholungsübungen: eine Wiederholung im Takt) */
  cycle?: number;
  /** Radius des Leuchtrings unter dem Trainer in Bildpixeln (wie weit die Füße sich von der Fußmitte entfernen) */
  ringPx?: number;
}

/** Was der Trainer gerade zeigt: Übung und Bewegungszeit im aktuellen Satz (ms). */
export interface TrainerClip {
  id: string;
  ms: number;
}

export const SQUAT_CLIP = "squat";

/** Halbe Kniebeuge: dieselben Bilder wie die Kniebeuge, bis 50 % Tiefe, eine Wiederholung je 3 s. */
const HALF_SQUAT_MS = 3000;

export function clipFolder(trainer: string, clip: string): string {
  return clip === SQUAT_CLIP ? `arena/renders/${trainer}/` : `arena/renders/${trainer}/${clip}/`;
}

export function clipFile(clip: string, frame: number): string {
  return clip === SQUAT_CLIP ? `squat_${String(frame).padStart(3, "0")}.webp` : `f_${String(frame).padStart(2, "0")}.webp`;
}

/** Bild der Schleife zur Bewegungszeit `ms` (Index in meta.frames). */
export function clipIndex(meta: Pick<ClipMeta, "frames" | "mode" | "cycle">, ms: number): number {
  const n = meta.frames.length;
  if (n <= 1 || meta.mode === "hold") return 0;
  const cycle = Math.max(0.1, meta.cycle ?? 1) * 1000;
  const p = (((ms % cycle) + cycle) % cycle) / cycle;
  if (meta.mode === "pingpong") {
    const q = p < 0.5 ? p * 2 : 2 - p * 2;
    return Math.min(n - 1, Math.round(q * (n - 1)));
  }
  return Math.min(n - 1, Math.floor(p * n));
}

/**
 * Übung → Darstellung: die Kniebeuge-Bilder (nach Tiefe) oder eine eigene Bildschleife. Halbe Kniebeuge nutzt die
 * Kniebeuge bis 50 % Tiefe – dafür gibt es keine eigenen Bilder.
 */
export function clipView(clip: TrainerClip): { kind: "squat"; depth: number } | { kind: "clip"; id: string; ms: number } {
  if (clip.id === SQUAT_CLIP) return { kind: "squat", depth: 0 };
  if (clip.id === "half-squat") {
    const p = (((clip.ms % HALF_SQUAT_MS) + HALF_SQUAT_MS) % HALF_SQUAT_MS) / HALF_SQUAT_MS;
    return { kind: "squat", depth: 25 * (1 - Math.cos(2 * Math.PI * p)) };
  }
  return { kind: "clip", id: clip.id, ms: clip.ms };
}

/**
 * Bewegungszeit zwischen zwei Messwerten weiterlaufen lassen (Handy-Anzeige kommt ~5×/s, der Fernseher bekommt sie
 * über die Verbindung): so läuft die Schleife flüssig statt in Sprüngen.
 */
export class ClipClock {
  private base = 0;
  private at = 0;
  private last = Number.NaN;

  value(ms: number, moving: boolean, now: number): number {
    if (ms !== this.last) {
      this.last = ms;
      this.base = ms;
      this.at = now;
    }
    return moving ? this.base + Math.min(400, Math.max(0, now - this.at)) : this.base;
  }
}
