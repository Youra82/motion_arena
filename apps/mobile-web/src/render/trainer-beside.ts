import type { Fit, Viewport } from "./draw";
import { besideHeight, noteTrainerLeft, trainerBackPx } from "./beside-layout";
import { SQUAT_CLIP, WIDEST_CLIP, clipFile, clipFolder, clipIndex, clipView, groundAt, type ClipMeta, type TrainerClip } from "./trainer-clips";
import { drawRing, ringRadius } from "./trainer-ring";

/**
 * Kamera-Ansichten (Echtbild, Hybrid, Silhouette): Der Foto-Trainer steht an festem Platz rechts im Bild (er richtet
 * sich nicht nach dir – du stellst dich neben ihn) und macht die Übung vor (Kniebeuge nach Tiefe, andere Übungen als
 * Bildschleife). Dieselben Bilder wie in der Arena.
 */

interface FrameSet {
  meta: ClipMeta | null;
  images: HTMLImageElement[];
}

const sets = new Map<string, FrameSet>();

function frameSet(trainer: string, clip: string = SQUAT_CLIP): FrameSet {
  const key = `${trainer}/${clip}`;
  let set = sets.get(key);
  if (set) return set;
  const s: FrameSet = { meta: null, images: [] };
  sets.set(key, s);
  const base = `${import.meta.env.BASE_URL}${clipFolder(trainer, clip)}`;
  void fetch(`${base}meta.json`)
    .then((r) => (r.ok ? (r.json() as Promise<ClipMeta>) : null))
    .then((meta) => {
      if (!meta) return;
      s.images = meta.frames.map((f) => {
        const img = new Image();
        img.decoding = "async";
        img.src = `${base}${clipFile(clip, f)}`;
        return img;
      });
      s.meta = meta;
    })
    .catch(() => {});
  return s;
}

const loaded = (img: HTMLImageElement | undefined): img is HTMLImageElement => !!img && img.complete && img.naturalWidth > 0;

/** Bild für den Trainer: Übungsschleife, sobald geladen – sonst die Kniebeuge (Tiefe `flex`, 0 = Stand). */
function trainerFrame(trainer: string, flex: number, clip: TrainerClip | null | undefined): { meta: ClipMeta; img: HTMLImageElement; index: number } | null {
  const view = clip ? clipView(clip) : null;
  for (const id of clip?.next ?? []) frameSet(trainer, id);
  if (view?.kind === "clip") {
    const c = frameSet(trainer, view.id);
    // alle Bilder der Schleife geladen, sonst ruckelt sie beim ersten Durchlauf
    if (c.meta && c.images.length && c.images.every(loaded)) {
      const index = clipIndex(c.meta, view.ms, view.back);
      return { meta: c.meta, img: c.images[index]!, index };
    }
  }
  const set = frameSet(trainer);
  const meta = set.meta;
  if (!meta || !set.images.length) return null;
  const depth = view ? 0 : flex; // Übung lädt noch: Trainer steht ruhig
  let best = 0;
  for (let i = 1; i < meta.frames.length; i++) if (Math.abs(meta.frames[i]! - depth) < Math.abs(meta.frames[best]! - depth)) best = i;
  const img = set.images[best];
  return loaded(img) ? { meta, img, index: best } : null;
}

/**
 * Fester Platz des Trainers im Kamerabild: rechts, die Bildmitte gehört dir. Er richtet sich nicht nach der Person (kein
 * Mitwandern, keine Größenänderung) und ist in jeder Übung gleich groß. Die Hülle aller Bilder der Übung (meta.size) und
 * der Leuchtring bleiben ganz im Bild: Breite Übungen (liegend) rücken dafür so weit wie nötig nach links.
 * `bottom` = Oberkante der Knopfleiste: Füße und Ring stehen darüber.
 */
export function trainerSpot(v: Pick<Viewport, "cw" | "ch">, f: Pick<Fit, "ox" | "oy" | "dw" | "dh"> & { camera?: boolean }, meta: Pick<ClipMeta, "size" | "standPx" | "anchorX" | "ringPx">, bottom = v.ch, flip = false): { x: number; feetY: number; height: number } {
  // Ausdehnung links/rechts der Fußmitte je Standhöhe (Bilder sind nicht mittig zugeschnitten; Ring samt Schein)
  const ring = ringRadius(meta) * 1.08;
  const before = meta.anchorX / meta.standPx;
  const after = (meta.size[0] - meta.anchorX) / meta.standPx;
  const left = Math.max(flip ? after : before, ring);
  const right = Math.max(flip ? before : after, ring);
  const MARGIN = 0.03;
  const x0 = Math.max(0, f.ox);
  const x1 = Math.min(v.cw, f.ox + f.dw);
  // (über den Kopf gehobene Arme brauchen bis zum 1,2-Fachen der Standhöhe – auch über einer hohen Knopfleiste)
  const height = Math.min((bottom * 0.94) / 1.3, f.dh * 0.62, besideHeight(x1 - x0, v.ch));
  // Fußhöhe: über der Knopfleiste, der flache Ring ragt noch etwas unter die Füße
  // (für alle Übungen gleich: Platz für den größten Ring)
  const feetY = Math.min(v.ch * 0.86, f.oy + f.dh * 0.92, bottom - height * ((WIDEST_CLIP / 2) * 0.2 + 0.05));
  const margin = height * MARGIN;
  const lo = x0 + margin + left * height;
  const hi = x1 - margin - right * height;
  const want = x0 + (x1 - x0) * 0.78;
  const x = hi >= lo ? Math.min(hi, Math.max(lo, want)) : (lo + hi) / 2;
  return { x, feetY, height };
}

/**
 * `real` = Hintergrund ist dein echtes Kamerabild: dann Licht und Farbe des Trainers an das Bild anpassen, damit er
 * wirkt, als stünde er wirklich mit dir im Raum.
 */
export function drawTrainerBeside(ctx: CanvasRenderingContext2D, v: Viewport, f: Fit & { camera?: boolean }, trainerId: string, flex: number, now: number, real = false, clip: TrainerClip | null = null, bottom = v.ch): void {
  const frame = trainerFrame(trainerId, flex, clip);
  if (!frame) return;
  const { meta, img } = frame;
  const spot = trainerSpot(v, f, meta.place ?? meta, bottom, clip?.mirror);
  if (f.camera === false) spot.feetY -= trainerBackPx();
  noteTrainerLeft((spot.x - (clip?.mirror ? meta.size[0] - meta.anchorX : meta.anchorX) * (spot.height / meta.standPx)) / v.cw);
  if (!(spot.height > 1) || !Number.isFinite(spot.x) || !Number.isFinite(spot.feetY)) return;

  const scale = spot.height / meta.standPx;
  const ground = groundAt(meta, frame.index);
  const groundX = spot.x + ground.x * spot.height * (clip?.mirror ? -1 : 1);
  const dw = meta.size[0] * scale;
  const dh = meta.size[1] * scale;

  // Bodenschatten: weicher Kontaktschatten unter den Füßen – der Trainer steht auf dem Boden, nicht davor
  ctx.save();
  ctx.translate(groundX, spot.feetY);
  ctx.scale(1, 0.16);
  const r = spot.height * 0.3;
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  shade.addColorStop(0, "rgba(0,0,0,0.5)");
  shade.addColorStop(0.55, "rgba(0,0,0,0.22)");
  shade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Leuchtring unter den Füßen (wie in der Arena; Größe je Übung, Füße bleiben darin)
  drawRing(ctx, groundX, spot.feetY, ringRadius(meta.place ?? meta, ground.p) * spot.height);

  // Licht an das Bild anpassen: Helligkeit und Farbstich der Umgebung (alle ~0,5 s gemessen)
  const look = real ? lightOf(ctx, spot, now) : null;
  const person = prepared(img, dw, dh, look);
  // nie nach der Person gespiegelt – nur bei einseitigen Übungen in der zweiten Satzhälfte (andere Seite), um die Fußmitte
  ctx.save();
  ctx.globalAlpha *= clip?.fade ?? 1;
  if (clip?.mirror) {
    ctx.translate(spot.x, 0);
    ctx.scale(-1, 1);
    ctx.translate(-spot.x, 0);
  }
  if (look && "filter" in ctx) ctx.filter = `brightness(${look.brightness.toFixed(2)}) saturate(${look.saturate.toFixed(2)}) blur(${(spot.height / 900).toFixed(2)}px)`;
  ctx.drawImage(person, spot.x - meta.anchorX * scale, spot.feetY - meta.feetY * scale, dw, dh);
  ctx.restore();
}

interface Look {
  brightness: number;
  saturate: number;
  tint: [number, number, number];
}

let lastLook: { at: number; look: Look } | null = null;

/** Mittlere Helligkeit/Farbe des Kamerabilds rund um den Standplatz des Trainers. */
function lightOf(ctx: CanvasRenderingContext2D, spot: { x: number; feetY: number; height: number }, now: number): Look | null {
  if (lastLook && now - lastLook.at < 500) return lastLook.look;
  try {
    const w = Math.max(8, Math.round(spot.height * 0.6));
    const x = Math.max(0, Math.round(spot.x - w / 2));
    const y = Math.max(0, Math.round(spot.feetY - spot.height));
    const h = Math.max(8, Math.round(spot.height));
    const data = ctx.getImageData(x, y, Math.min(w, ctx.canvas.width - x), Math.min(h, ctx.canvas.height - y)).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < data.length; i += 4 * 16) {
      r += data[i]!; g += data[i + 1]!; b += data[i + 2]!; n++;
    }
    if (!n) return null;
    r /= n; g /= n; b /= n;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    // Studio-Bilder sind auf mittlere Helligkeit (~0,45) abgestimmt; dunkle Räume dunkeln den Trainer ab
    const look: Look = {
      brightness: Math.max(0.55, Math.min(1.2, 0.55 + lum * 1.0)),
      saturate: Math.max(0.75, Math.min(1.05, 0.8 + lum * 0.4)),
      tint: [r, g, b],
    };
    lastLook = { at: now, look };
    return look;
  } catch {
    return null;
  }
}

let tintCanvas: HTMLCanvasElement | null = null;

/**
 * Trainerbild aufbereiten: Freistellungskante ~1 px nach innen ziehen (die Renderbilder haben einen dunklen Saum,
 * der vor hellem Hintergrund wie ausgeschnitten aussieht) und im Echtbild leicht in den Farbstich des Raums tönen.
 */
function prepared(img: HTMLImageElement, dw: number, dh: number, look: Look | null): CanvasImageSource {
  if (typeof document === "undefined") return img;
  const w = Math.max(1, Math.round(dw));
  const h = Math.max(1, Math.round(dh));
  tintCanvas ??= document.createElement("canvas");
  const c = tintCanvas;
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const g = c.getContext("2d");
  if (!g) return img;
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  // Kante erodieren: Alpha mit verschobenen Kopien multiplizieren (≈ Minimumfilter)
  const e = Math.max(1, Math.round(w / 260));
  g.globalCompositeOperation = "destination-in";
  for (const [x, y] of [[e, 0], [-e, 0], [0, e], [0, -e]] as const) g.drawImage(img, x, y, w, h);
  if (look) {
    g.globalCompositeOperation = "source-atop";
    g.globalAlpha = 0.14;
    g.fillStyle = `rgb(${look.tint.map((v) => Math.round(v)).join(",")})`;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }
  g.globalCompositeOperation = "source-over";
  return c;
}
