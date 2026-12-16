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
  /** andere Seite zeigen (einseitige Übung, zweite Satzhälfte) – gespiegelt um die Fußmitte */
  mirror?: boolean;
}

export const SQUAT_CLIP = "squat";

/** Kniebeuge im Takt: eine Wiederholung je 3 s (wie der Countdown, PACE_SECONDS); halbe Kniebeuge nur bis 50 % Tiefe. */
const SQUAT_MS = 3000;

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

const cycles = new Map<string, Promise<number | null>>();
/**
 * Dauer einer Wiederholung des Trainers in ms: eine Schleife seines Clips (meta.cycle; hin und zurück bei pingpong),
 * Kniebeuge und halbe Kniebeuge im festen Takt. null = kein Clip (dann zählt die App im Standardtakt).
 */
export function repCycleMs(trainer: string, clip: string): Promise<number | null> {
  if (clip === SQUAT_CLIP || clip === "half-squat") return Promise.resolve(SQUAT_MS);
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
 * Übung → Darstellung: die Kniebeuge-Bilder (nach Tiefe) oder eine eigene Bildschleife. Kniebeuge und halbe Kniebeuge
 * gehen im Takt hinunter und wieder hoch (die halbe bis 50 % Tiefe – dafür gibt es keine eigenen Bilder).
 */
export function clipView(clip: TrainerClip): { kind: "squat"; depth: number } | { kind: "clip"; id: string; ms: number } {
  if (clip.id === SQUAT_CLIP || clip.id === "half-squat") {
    const p = (((clip.ms % SQUAT_MS) + SQUAT_MS) % SQUAT_MS) / SQUAT_MS;
    const full = clip.id === SQUAT_CLIP ? 100 : 50;
    return { kind: "squat", depth: (full / 2) * (1 - Math.cos(2 * Math.PI * p)) };
  }
  return { kind: "clip", id: clip.id, ms: clip.ms };
}

/**
 * Bewegungszeit des Trainers als eigene, gleichmäßig laufende Uhr. Die Messwerte (Handy-Anzeige ~5×/s, der Fernseher
 * über die Verbindung) kommen unregelmäßig – am iPhone mit Kamera und Erkennung oft erst nach einer halben Sekunde.
 * Würde die Uhr auf jeden Messwert springen bzw. bis zum nächsten anhalten, stünde der Trainer kurz still und spränge
 * dann mehrere Bilder weiter (wirkt wie Teleportieren). Deshalb läuft sie frei weiter und übernimmt einen Messwert nur,
 * wenn er deutlich abweicht (neuer Satz, Pause/Weiter, andere Übung).
 */
export class ClipClock {
  private base = 0;
  private at = 0;
  private running = false;

  /** Abweichung, ab der die Uhr auf den Messwert springt (ms). */
  static readonly RESYNC_MS = 1000;

  value(ms: number, moving: boolean, now: number): number {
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
