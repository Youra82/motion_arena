import { clipFile, type ClipMeta } from "./trainer-clips";

/**
 * Bilder der Trainer-Clips. Jede Übung ist eine kleine Videodatei (`clip.bin`, H.264: oben Farbe, darunter die
 * Freistellungsmaske) mit genau einer Wiederholung. Sie wird einmal in Einzelbilder entpackt – Takt, Anzahl, Halten,
 * Rückwärtslauf und Spiegeln bestimmt weiterhin die App. Entpackt bleiben nur die gerade gebrauchten Clips.
 */
export interface ClipVideo {
  codec: string;
  /** Decoder-Beschreibung (avcC, Base64) */
  desc: string;
  /** Bildgröße im Video; die Maske beginnt in Zeile `mask` */
  size: [number, number];
  mask: number;
  /** Bytes je Bild, hintereinander in clip.bin (erstes Bild = Schlüsselbild) */
  bytes: number[];
  /** Welches Bild der Folge das jeweils ist (vorausschauend komprimiert: Reihenfolge in der Datei ≠ Anzeige) */
  order: number[];
}

export type ClipImage = HTMLImageElement | ImageBitmap;

export interface ClipSet {
  meta: ClipMeta | null;
  images: ClipImage[];
  failed: boolean;
  /** Bildzeile, auf der die Figur aufliegt (einmal gemessen, siehe trainer-photo) */
  contactY?: number;
}

interface Entry extends ClipSet {
  used: number;
}

export type ReadyClip = ClipSet & { meta: ClipMeta };

/** Woraus der zuletzt geladene Clip kam (Anzeige im Profil, zum Prüfen auf dem Handy). */
let source: "Video" | "Bilder" | null = null;
export const clipSource = () => source;

const KEEP = 5;
const IDLE_MS = 10_000;
const entries = new Map<string, Entry>();

/** Welche Clips dürfen aus dem Speicher? Die am längsten ungenutzten, sobald mehr als `keep` entpackt sind. */
export function toEvict(list: { key: string; used: number }[], now: number, keep = KEEP, idle = IDLE_MS): string[] {
  const old = [...list].sort((a, b) => b.used - a.used).slice(keep);
  return old.filter((e) => now - e.used > idle).map((e) => e.key);
}

const loaded = (img: ClipImage): boolean => !("complete" in img) || (img.complete && img.naturalWidth > 0);

export function clipReady(set: ClipSet | undefined | null): set is ReadyClip {
  return !!set?.meta && set.images.length > 0 && set.images.every(loaded);
}

/** Clip holen (lädt beim ersten Mal). Jeder Aufruf hält ihn im Speicher – das Ergebnis nicht länger aufheben. */
export function clipSet(folder: string, clip: string): ClipSet {
  const now = performance.now();
  let entry = entries.get(folder);
  // fehlgeschlagen (z. B. kurz offline): nach einer Weile neu versuchen
  if (entry?.failed && now - entry.used > IDLE_MS) entry = undefined;
  if (entry) {
    if (!entry.failed) entry.used = now;
    return entry;
  }
  const fresh: Entry = { meta: null, images: [], failed: false, used: now };
  entries.set(folder, fresh);
  for (const key of toEvict([...entries].map(([key, e]) => ({ key, used: e.used })), now)) {
    for (const img of entries.get(key)!.images) if (!("complete" in img)) img.close();
    entries.delete(key);
  }
  load(folder, clip, fresh).catch((error: unknown) => {
    fresh.failed = true;
    fresh.used = performance.now();
    console.warn(`Trainer-Clip nicht ladbar (${folder})`, error);
  });
  return fresh;
}

async function load(folder: string, clip: string, entry: Entry): Promise<void> {
  const answer = await fetch(`${folder}meta.json`);
  if (!answer.ok) throw new Error(`meta.json: ${answer.status}`);
  const meta = (await answer.json()) as ClipMeta;
  try {
    if (!meta.video) throw null;
    const file = await fetch(`${folder}clip.bin`);
    if (!file.ok) throw new Error(`clip.bin: ${file.status}`);
    const data = await file.arrayBuffer();
    const images = await inTurn(() => unpack(data, meta.video!, meta.size));
    if (images.length !== meta.frames.length) throw new Error(`${images.length} von ${meta.frames.length} Bildern`);
    entry.images = images;
    source = "Video";
  } catch (error) {
    // Clip ohne Video oder Gerät kann es nicht abspielen: Einzelbilder nehmen, sofern sie mitgeliefert sind
    if (error) console.warn(`Trainer-Clip als Video nicht abspielbar (${folder})`, error);
    entry.images = meta.frames.map((f) => {
      const img = new Image();
      img.decoding = "async";
      img.onerror = () => {
        entry.failed = true;
      };
      img.src = `${folder}${clipFile(clip, f)}`;
      return img;
    });
    source = "Bilder";
  }
  entry.meta = meta;
}

/** Immer nur ein Clip auf einmal: Handys haben wenige Video-Decoder, und die laufende Übung soll nicht ruckeln. */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

/** Maske (Helligkeit im unteren Bildteil) als Deckkraft in das Farbbild übernehmen. */
export function applyMask(color: Uint8ClampedArray, mask: Uint8ClampedArray): void {
  for (let i = 0; i < color.length; i += 4) {
    const a = mask[i]!;
    color[i + 3] = a < 6 ? 0 : a > 249 ? 255 : a;
  }
}

async function unpack(data: ArrayBuffer, video: ClipVideo, [w, h]: [number, number]): Promise<ImageBitmap[]> {
  if (typeof VideoDecoder === "undefined") throw new Error("Browser ohne VideoDecoder");
  const canvas = document.createElement("canvas");
  canvas.width = video.size[0];
  canvas.height = video.size[1];
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("keine Zeichenfläche");
  const jobs: Promise<ImageBitmap>[] = [];
  let broken: unknown = null;
  const decoder = new VideoDecoder({
    output(frame) {
      try {
        ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
        const picture = ctx.getImageData(0, 0, w, h);
        applyMask(picture.data, ctx.getImageData(0, video.mask, w, h).data);
        jobs[Math.round(frame.timestamp / 1000)] = createImageBitmap(picture);
      } catch (error) {
        broken ??= error;
      } finally {
        frame.close();
      }
    },
    error(error) {
      broken ??= error;
    },
  });
  try {
    decoder.configure({
      codec: video.codec,
      codedWidth: video.size[0],
      codedHeight: video.size[1],
      description: Uint8Array.from(atob(video.desc), (c) => c.charCodeAt(0)),
    });
    let at = 0;
    video.bytes.forEach((size, i) => {
      decoder.decode(new EncodedVideoChunk({ type: i ? "delta" : "key", timestamp: video.order[i]! * 1000, data: new Uint8Array(data, at, size) }));
      at += size;
    });
    await decoder.flush();
  } finally {
    if (decoder.state !== "closed") decoder.close();
  }
  if (broken) throw broken;
  return Promise.all(jobs);
}
