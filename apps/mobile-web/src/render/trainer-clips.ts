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
  /** Haltung (nur pingpong): so viele Sekunden von `cycle` bleibt der Trainer in der Endstellung (Yoga). */
  hold?: number;
  /** Radius des Leuchtrings unter dem Trainer in Bildpixeln (wie weit die Füße sich von der Fußmitte entfernen) */
  ringPx?: number;
}

/** Was der Trainer gerade zeigt: Übung und Bewegungszeit im aktuellen Satz (ms). */
export interface TrainerClip {
  id: string;
  ms: number;
  /** andere Seite zeigen (einseitige Übung, zweite Satzhälfte) – gespiegelt um die Fußmitte */
  mirror?: boolean;
  /** Sichtbarkeit beim Seitenwechsel (1 = ganz, 0 = im Moment des Umdrehens) */
  fade?: number;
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
export function clipIndex(meta: Pick<ClipMeta, "frames" | "mode" | "cycle" | "hold">, ms: number): number {
  const n = meta.frames.length;
  if (n <= 1 || meta.mode === "hold") return 0;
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

const cycles = new Map<string, Promise<number | null>>();
/**
 * Dauer einer Wiederholung des Trainers in ms: eine Schleife seines Clips (meta.cycle; hin und zurück bei pingpong).
 * null = kein Clip (dann zählt die App im Standardtakt).
 */
export function repCycleMs(trainer: string, exerciseId: string): Promise<number | null> {
  const clip = clipIdOf(exerciseId);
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
export function clipView(clip: TrainerClip): { kind: "clip"; id: string; ms: number } {
  return { kind: "clip", id: clipIdOf(clip.id), ms: clip.ms };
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
