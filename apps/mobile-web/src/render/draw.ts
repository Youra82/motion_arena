import { LM, SKELETON_EDGES, type Landmark } from "@motion-arena/shared";
import { drawRoom, withAlpha, type RoomDef } from "./rooms";
import { PORTRAIT_GROUND, ROOM_GROUND, conceptImage, portraitCrop, roomBackdrop, usesPortrait, wideFit } from "./concept-art";
import { drawAvatar, type AvatarDef } from "./avatars";
import type { ViewMode } from "../store";
import { bodyMesh, bodyShape, type Pt } from "./body-shapes";
import type { BodyLoadResult, LoadLevel, ZoneId } from "@motion-arena/motion-scoring";

export const COLORS = {
  background: "#101A1D",
  surface: "#1C2B30",
  surfaceRaised: "#26383D",
  text: "#F4F2EC",
  muted: "#A9B8BB",
  primary: "#FF704B",
  motion: "#47D4D0",
  success: "#41B883",
  warning: "#F2BC60",
};

export interface Viewport {
  cw: number;
  ch: number;
  /** Quellmaße (Video oder virtueller Demo-Rahmen). */
  sw: number;
  sh: number;
  mirror: boolean;
  /** cover = füllt den Schirm (beschneidet), contain = ganzes Quellbild sichtbar. */
  fit: "cover" | "contain";
}

export interface Fit {
  ox: number;
  oy: number;
  dw: number;
  dh: number;
}

export function coverFit(v: Viewport): Fit {
  const s = v.fit === "contain" ? Math.min(v.cw / v.sw, v.ch / v.sh) : Math.max(v.cw / v.sw, v.ch / v.sh);
  const dw = v.sw * s;
  const dh = v.sh * s;
  return { ox: (v.cw - dw) / 2, oy: (v.ch - dh) / 2, dw, dh };
}

/**
 * Kamerabild mit Trainer daneben: Passt das Bild fast in den Bildschirm (Handy hochkant), füllt es ihn ganz und rückt so
 * weit nach links, wie es ohne leeren Rand geht – du stehst links der Mitte, rechts ist Platz für den Trainer. Quer liegende
 * Bilder auf hochkanten Schirmen bleiben ganz sichtbar (sie müssten sonst zu stark beschnitten werden).
 */
export function besideFit(v: Viewport): Fit {
  const base = coverFit(v);
  const zoom = Math.max(v.cw / base.dw, v.ch / base.dh);
  if (v.cw >= v.ch || zoom > 1.35) return base;
  const k = Math.max(zoom, 1.16);
  const dw = base.dw * k;
  const dh = base.dh * k;
  return { ox: v.cw - dw, oy: (v.ch - dh) / 2, dw, dh };
}

export function toPx(p: Landmark, v: Viewport, f: Fit): [number, number] {
  const x = v.mirror ? 1 - p.x : p.x;
  return [f.ox + x * f.dw, f.oy + p.y * f.dh];
}

export interface RingState {
  depth: number | null;
  goodDepth: number;
  /** Zeitpunkt (ms) der letzten gezählten Wiederholung, für kurzes Aufleuchten. */
  repFlashAt: number;
  now: number;
}

export interface DrawInput {
  /** Trainingsraum als Hintergrund (Ansichten ohne Kamerabild); null = schlichter Verlauf. */
  room?: RoomDef | null;
  /** Avatar für die Ansicht „Avatar“. */
  avatar?: AvatarDef | null;
  ctx: CanvasRenderingContext2D;
  v: Viewport;
  mode: ViewMode;
  video: HTMLVideoElement | null;
  landmarks: Landmark[] | null;
  /** Eingefärbte Personenmaske (Türkis, transparent außerhalb der Person) oder null. */
  mask: HTMLCanvasElement | null;
  trail: Landmark[][];
  /** Beanspruchung (Muskelansicht) und Gelenkgeschwindigkeiten in m/s (Bewegungszonen). */
  bodyLoad?: BodyLoadResult | null;
  jointSpeeds?: ReadonlyMap<number, number> | null;
  ring: RingState;
  /** Training: rechts neben dir steht der Trainer – du stehst dann links der Mitte. */
  besideTrainer?: boolean;
  /** Zeitpunkt der Maske: Ausschnitt und Kamerabild stammen dann aus demselben Moment (kein nachlaufender Rand). */
  maskAt?: number;
}

const VIS = 0.5;

/**
 * Dynamische Raumbeleuchtung (Designsignatur): ruhige Grundstimmung, das Licht hebt sich etwas mit der
 * Beugetiefe und leuchtet nach einer gezählten Wiederholung kurz auf.
 */
function roomLight(ring: RingState): number {
  const flash = Math.exp(-Math.max(0, ring.now - ring.repFlashAt) / 600);
  const depth = ring.depth === null ? 0 : Math.max(0, Math.min(1, ring.depth / Math.max(0.01, ring.goodDepth)));
  return Math.min(1, 0.15 + depth * 0.25 + flash * 0.6);
}

function drawBackdrop(ctx: CanvasRenderingContext2D, v: Viewport): void {
  const g = ctx.createRadialGradient(v.cw / 2, v.ch * 0.45, 0, v.cw / 2, v.ch * 0.45, Math.max(v.cw, v.ch) * 0.75);
  g.addColorStop(0, "#1F3A40");
  g.addColorStop(1, COLORS.background);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, v.cw, v.ch);
}

function drawVideo(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, v: Viewport, f: Fit, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (v.mirror) ctx.setTransform(-1, 0, 0, 1, 2 * f.ox + f.dw, 0);
  ctx.drawImage(video, f.ox, f.oy, f.dw, f.dh);
  ctx.restore();
}

let cameraMatte: HTMLCanvasElement | undefined;
let videoStill: HTMLCanvasElement | undefined;

/**
 * Kamerabild als Zeichenfläche. Safari (iPhone) beachtet beim direkten Zeichnen eines Videos die Mischregel nicht
 * (`source-in` …) – statt der ausgeschnittenen Person erschiene das ganze Kamerabild. Mit einer Kopie klappt es überall.
 */
function still(video: HTMLVideoElement, w: number, h: number): HTMLCanvasElement {
  const c = (videoStill ??= document.createElement("canvas"));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  c.getContext("2d")?.drawImage(video, 0, 0, w, h);
  return c;
}

/** Reuse a small compositing canvas for the cut-out live image and the colored mask. */
function matte(mask: HTMLCanvasElement, video?: HTMLVideoElement): HTMLCanvasElement | null {
  if (!mask.width || !mask.height) return null;
  cameraMatte ??= document.createElement("canvas");
  const c = cameraMatte;
  if (c.width !== mask.width || c.height !== mask.height) {
    c.width = mask.width;
    c.height = mask.height;
  }
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  if (video) ctx.drawImage(still(video, c.width, c.height), 0, 0);
  else {
    const green = ctx.createLinearGradient(0, 0, c.width, c.height);
    green.addColorStop(0, "#83c32b");
    green.addColorStop(0.48, "#b3f548");
    green.addColorStop(1, "#466e10");
    ctx.fillStyle = green;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.globalCompositeOperation = "source-over";
  return c;
}

const CUT_MAX = 960;
const cut = { canvas: null as HTMLCanvasElement | null, at: Number.NaN, missingSince: null as number | null };

/** Echtbild in der Arena: Person deckend und mit sauberem Rand aus dem Kamerabild geschnitten, leicht im Licht des Raums. */
function personCutout(mask: HTMLCanvasElement, video: HTMLVideoElement, at: number, light: string): HTMLCanvasElement | null {
  if (!mask.width || !mask.height || typeof document === "undefined") return null;
  const c = (cut.canvas ??= document.createElement("canvas"));
  const s = Math.min(1, CUT_MAX / Math.max(mask.width, mask.height));
  const w = Math.max(1, Math.round(mask.width * s));
  const h = Math.max(1, Math.round(mask.height * s));
  if (c.width === w && c.height === h && cut.at === at) return c;
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const g = c.getContext("2d");
  if (!g) return null;
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  g.drawImage(mask, 0, 0, w, h);
  // Rand schärfen: Deckkraft quadrieren (Saum weg), dann mehrfach übereinander (Körper ganz deckend – die Maske selbst
  // erreicht nur ~90 %)
  g.globalCompositeOperation = "destination-in";
  g.drawImage(mask, 0, 0, w, h);
  g.globalCompositeOperation = "source-over";
  g.drawImage(c, 0, 0);
  g.drawImage(c, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.drawImage(still(video, w, h), 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = withAlpha(light, 0.06);
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "source-over";
  cut.at = at;
  return c;
}

const smooth = { fit: null as Fit | null, at: 0, fullAt: -1e9 };

/**
 * Wohin mit der ausgeschnittenen Person? Ganz im Bild: auf den Raumboden neben den Trainer. Nur teilweise zu sehen (nah
 * am Handy): groß im Vordergrund, unten am Bildrand – so schwebt kein abgeschnittener Oberkörper im Raum.
 */
function cutoutFit(v: Viewport, base: Fit, lms: Landmark[], room: RoomDef, now: number): Fit & { standing: boolean } {
  let target = roomFit(v, base, lms, room, now, true);
  let standing = target !== base;
  const fresh = !smooth.fit || now - smooth.at > 600 || now < smooth.at;
  if (standing) smooth.fullAt = now;
  else if (!fresh && now - smooth.fullAt < 700) {
    // Füße kurz nicht erkannt: Größe halten statt hin- und herspringen
    smooth.at = now;
    return { ...smooth.fit!, standing: true };
  } else {
    const near = besideFit(v);
    const k = Math.max(1, (v.ch * 0.8) / near.dh);
    const dw = near.dw * k;
    const dh = near.dh * k;
    const px = (toPx(lms[LM.LEFT_SHOULDER]!, v, near)[0] + toPx(lms[LM.RIGHT_SHOULDER]!, v, near)[0]) / 2;
    const ox = k > 1 ? v.cw * 0.36 - ((px - near.ox) / near.dw) * dw : near.ox;
    target = { ox, oy: v.ch - dh, dw, dh };
    standing = false;
  }
  const a = fresh ? 1 : 1 - Math.exp(-Math.max(0, now - smooth.at) / 90);
  const p = smooth.fit ?? target;
  smooth.fit = { ox: p.ox + (target.ox - p.ox) * a, oy: p.oy + (target.oy - p.oy) * a, dw: p.dw + (target.dw - p.dw) * a, dh: p.dh + (target.dh - p.dh) * a };
  smooth.at = now;
  return { ...smooth.fit, standing };
}

/** Zeichnet die leuchtend grüne Personenmaske des Detektors passend zum Kamerabild. */
/**
 * Silhouette weich nachführen: die Maske kommt nur im Erkennungstakt (15–30/s), gezeichnet wird im Bildschirmtakt.
 * Neue Masken werden über ~35 ms eingeblendet, die alte blendet gleichzeitig aus – keine Sprünge im Umriss.
 */
const fade = { canvas: null as HTMLCanvasElement | null, at: 0 };
function blendedMask(cutout: CanvasImageSource & { width: number; height: number }, now: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const acc = (fade.canvas ??= document.createElement("canvas"));
  const first = acc.width !== cutout.width || acc.height !== cutout.height || now - fade.at > 250;
  if (first) {
    acc.width = cutout.width;
    acc.height = cutout.height;
  }
  const g = acc.getContext("2d");
  if (!g) return null;
  const a = first ? 1 : 1 - Math.exp(-Math.max(0, now - fade.at) / 35);
  fade.at = now;
  g.save();
  g.globalCompositeOperation = "destination-out";
  g.globalAlpha = a;
  g.fillRect(0, 0, acc.width, acc.height);
  g.globalCompositeOperation = "source-over";
  g.drawImage(cutout, 0, 0); // mit gleicher Deckkraft a: Ergebnis ≈ a·neu + (1−a)·alt
  g.restore();
  return acc;
}

function drawMask(ctx: CanvasRenderingContext2D, mask: HTMLCanvasElement, v: Viewport, f: Fit): void {
  const matted = matte(mask);
  if (!matted) return;
  const cutout = blendedMask(matted, performance.now()) ?? matted;
  ctx.save();
  if (v.mirror) ctx.setTransform(-1, 0, 0, 1, 2 * f.ox + f.dw, 0);
  ctx.shadowColor = "#a5ff3b";
  ctx.shadowBlur = 18;
  ctx.drawImage(cutout, f.ox, f.oy, f.dw, f.dh);
  ctx.restore();
}

/** Bildmaßstab der Person: Oberschenkel + Schienbein der sichtbaren Beine (ändert sich beim Beugen kaum). */
function bodyScale(lms: Landmark[], v: Viewport, f: Fit): number {
  const legs = [
    [LM.LEFT_HIP, LM.LEFT_KNEE, LM.LEFT_ANKLE],
    [LM.RIGHT_HIP, LM.RIGHT_KNEE, LM.RIGHT_ANKLE],
  ].filter((ids) => ids.every((i) => lms[i]!.visibility >= VIS));
  if (!legs.length) {
    // Keine Beine erkannt: Maßstab aus dem Rumpf (Schulter- bis Hüftmitte ≈ 0,6 Beinlängen)
    const [s1, s2, h1, h2] = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP].map((i) => toPx(lms[i]!, v, f));
    const torso = Math.hypot((s1![0] + s2![0] - h1![0] - h2![0]) / 2, (s1![1] + s2![1] - h1![1] - h2![1]) / 2);
    return Math.max(20, Number.isFinite(torso) ? torso / 0.6 : 20);
  }
  const used = legs;
  const lens = used.map(([h, k, a]) => {
    const [hx, hy] = toPx(lms[h!]!, v, f);
    const [kx, ky] = toPx(lms[k!]!, v, f);
    const [ax, ay] = toPx(lms[a!]!, v, f);
    return Math.hypot(kx - hx, ky - hy) + Math.hypot(ax - kx, ay - ky);
  });
  return Math.max(20, lens.reduce((x, y) => x + y, 0) / lens.length);
}

export function drawSkeleton(ctx: CanvasRenderingContext2D, lms: Landmark[], v: Viewport, f: Fit, alpha = 1, width = 4): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  for (const [a, b] of SKELETON_EDGES) {
    const pa = lms[a]!;
    const pb = lms[b]!;
    const ok = pa.visibility >= VIS && pb.visibility >= VIS;
    const [x1, y1] = toPx(pa, v, f);
    const [x2, y2] = toPx(pb, v, f);
    ctx.strokeStyle = ok ? COLORS.motion : "rgba(169,184,187,0.45)";
    ctx.setLineDash(ok ? [] : [6, 6]);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const nose = lms[LM.NOSE]!;
  if (nose.visibility >= VIS) {
    const [hx, hy] = toPx(nose, v, f);
    ctx.strokeStyle = COLORS.motion;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(hx, hy, bodyScale(lms, v, f) * 0.11, 0, Math.PI * 2);
    ctx.stroke();
  }
  const joints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  for (const i of joints) {
    const p = lms[i]!;
    if (p.visibility < VIS) continue;
    const [x, y] = toPx(p, v, f);
    ctx.fillStyle = COLORS.text;
    ctx.beginPath();
    ctx.arc(x, y, width * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Einfacher Platzhalter-Avatar aus Kapseln (kein riggbares 3D-Modell). */
function drawAvatarPlaceholder(ctx: CanvasRenderingContext2D, lms: Landmark[], v: Viewport, f: Fit): void {
  const s = bodyScale(lms, v, f);
  const P = (i: number) => toPx(lms[i]!, v, f);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Rumpf
  const torso = [P(LM.LEFT_SHOULDER), P(LM.RIGHT_SHOULDER), P(LM.RIGHT_HIP), P(LM.LEFT_HIP)];
  ctx.fillStyle = COLORS.surfaceRaised;
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 2;
  ctx.beginPath();
  torso.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const limbs: Array<[number, number, number]> = [
    [LM.LEFT_HIP, LM.LEFT_KNEE, 0.12],
    [LM.LEFT_KNEE, LM.LEFT_ANKLE, 0.09],
    [LM.RIGHT_HIP, LM.RIGHT_KNEE, 0.12],
    [LM.RIGHT_KNEE, LM.RIGHT_ANKLE, 0.09],
    [LM.LEFT_SHOULDER, LM.LEFT_ELBOW, 0.075],
    [LM.LEFT_ELBOW, LM.LEFT_WRIST, 0.06],
    [LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW, 0.075],
    [LM.RIGHT_ELBOW, LM.RIGHT_WRIST, 0.06],
  ];
  for (const [a, b, w] of limbs) {
    const [x1, y1] = P(a);
    const [x2, y2] = P(b);
    ctx.strokeStyle = COLORS.primary;
    ctx.lineWidth = s * w + 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = COLORS.surfaceRaised;
    ctx.lineWidth = s * w;
    ctx.stroke();
  }
  const [nx, ny] = P(LM.NOSE);
  ctx.fillStyle = COLORS.surfaceRaised;
  ctx.strokeStyle = COLORS.primary;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(nx, ny, s * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Präzisionsring am Boden: Fortschritt der Beugetiefe, leuchtet bei gezählter Wiederholung. */
function drawPrecisionRing(ctx: CanvasRenderingContext2D, lms: Landmark[], v: Viewport, f: Fit, ring: RingState): void {
  // Nur zuverlässige Knöchel verwenden.
  const ankles = [lms[LM.LEFT_ANKLE]!, lms[LM.RIGHT_ANKLE]!].filter((p) => p.visibility >= VIS);
  if (!ankles.length) return;
  const pts = ankles.map((p) => toPx(p, v, f));
  const s = bodyScale(lms, v, f);
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = Math.max(...pts.map((p) => p[1])) + s * 0.08;
  const rx = s * 0.42;
  const ry = s * 0.085;
  const flash = Math.max(0, 1 - (ring.now - ring.repFlashAt) / 700);
  ctx.save();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(244,242,236,0.18)";
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  const prog = ring.depth === null ? 0 : Math.min(1, Math.max(0, ring.depth / ring.goodDepth));
  if (prog > 0) {
    ctx.strokeStyle = COLORS.primary;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, Math.PI / 2, Math.PI / 2 + prog * Math.PI * 2);
    ctx.stroke();
  }
  if (flash > 0) {
    ctx.strokeStyle = `rgba(71,212,208,${flash})`;
    ctx.shadowColor = COLORS.motion;
    ctx.shadowBlur = 24 * flash;
    ctx.lineWidth = 6 + 6 * flash;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * (1 + 0.15 * (1 - flash)), ry * (1 + 0.15 * (1 - flash)), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Farben der Beanspruchungsstufen (Muskelansicht, Körperschema). */
export const LEVEL_COLORS: Record<LoadLevel, string> = {
  gering: "#2E7F80",
  mittel: "#F2BC60",
  hoch: "#FF704B",
  unsicher: "#5D6B6E",
};

/** Zuordnung Körperteil → Zone (anatomische Seiten). */
const LIMB_ZONES: Array<[number, number, ZoneId, number]> = [
  [LM.LEFT_HIP, LM.LEFT_KNEE, "oberschenkelL", 0.13],
  [LM.LEFT_KNEE, LM.LEFT_ANKLE, "wadeL", 0.1],
  [LM.RIGHT_HIP, LM.RIGHT_KNEE, "oberschenkelR", 0.13],
  [LM.RIGHT_KNEE, LM.RIGHT_ANKLE, "wadeR", 0.1],
  [LM.LEFT_SHOULDER, LM.LEFT_ELBOW, "schulterL", 0.085],
  [LM.LEFT_ELBOW, LM.LEFT_WRIST, "armL", 0.07],
  [LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW, "schulterR", 0.085],
  [LM.RIGHT_ELBOW, LM.RIGHT_WRIST, "armR", 0.07],
];

/** Muskelansicht: stilisierter Körper, Zonen nach geschätzter Beanspruchung eingefärbt. */
function drawMuscleView(ctx: CanvasRenderingContext2D, lms: Landmark[], load: BodyLoadResult | null, v: Viewport, f: Fit): void {
  const s = bodyScale(lms, v, f);
  const P = (i: number) => toPx(lms[i]!, v, f);
  const level = (z: ZoneId): LoadLevel => load?.zones[z]?.level ?? "unsicher";
  const paint = (z: ZoneId) => {
    const l = level(z);
    ctx.fillStyle = LEVEL_COLORS[l];
    ctx.strokeStyle = LEVEL_COLORS[l];
    ctx.shadowColor = LEVEL_COLORS[l];
    ctx.shadowBlur = l === "hoch" ? 22 : l === "mittel" ? 10 : 0;
    ctx.setLineDash(l === "unsicher" ? [6, 6] : []);
    ctx.globalAlpha = l === "unsicher" ? 0.55 : 0.92;
  };
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Rumpf
  paint("rumpf");
  ctx.beginPath();
  [P(LM.LEFT_SHOULDER), P(LM.RIGHT_SHOULDER), P(LM.RIGHT_HIP), P(LM.LEFT_HIP)].forEach(([x, y], k) =>
    k ? ctx.lineTo(x, y) : ctx.moveTo(x, y),
  );
  ctx.closePath();
  if (level("rumpf") === "unsicher") ctx.stroke();
  else ctx.fill();
  // Rumpf zusätzlich als Kapsel Schulter- zu Hüftmitte: bleibt auch in Seitenansicht sichtbar.
  {
    const [lsx, lsy] = P(LM.LEFT_SHOULDER);
    const [rsx, rsy] = P(LM.RIGHT_SHOULDER);
    const [lhx, lhy] = P(LM.LEFT_HIP);
    const [rhx, rhy] = P(LM.RIGHT_HIP);
    ctx.lineWidth = s * 0.22;
    ctx.beginPath();
    ctx.moveTo((lsx + rsx) / 2, (lsy + rsy) / 2);
    ctx.lineTo((lhx + rhx) / 2, (lhy + rhy) / 2);
    ctx.stroke();
  }
  // Gliedmaßen
  for (const [a, b, z, w] of LIMB_ZONES) {
    paint(z);
    const [x1, y1] = P(a);
    const [x2, y2] = P(b);
    ctx.lineWidth = s * w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  // Gesäß/Hüfte als Kreise an den Hüftgelenken
  for (const [hip, z] of [[LM.LEFT_HIP, "gesaessL"], [LM.RIGHT_HIP, "gesaessR"]] as Array<[number, ZoneId]>) {
    paint(z);
    const [x, y] = P(hip);
    ctx.beginPath();
    ctx.arc(x, y, s * 0.11, 0, Math.PI * 2);
    if (level(z) === "unsicher") ctx.stroke();
    else ctx.fill();
  }
  // Kopf neutral
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = COLORS.surfaceRaised;
  ctx.strokeStyle = COLORS.muted;
  ctx.lineWidth = 2;
  const [nx, ny] = P(LM.NOSE);
  ctx.beginPath();
  ctx.arc(nx, ny, s * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Farbe für Geschwindigkeit (m/s): Türkis (ruhig) → Gelb → Koralle (lebhaft). */
const NEUTRAL = "#5D6B6E";
let rmQuery: MediaQueryList | null | undefined;
export function reducedMotion(): boolean {
  if (rmQuery === undefined) rmQuery = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
  return !!rmQuery?.matches;
}

function speedColor(v: number): string {
  const t = Math.max(0, Math.min(1, v / 2));
  const lerp = (a: number, b: number, k: number) => Math.round(a + (b - a) * k);
  const [r, g, b] =
    t < 0.5
      ? [lerp(0x47, 0xf2, t * 2), lerp(0xd4, 0xbc, t * 2), lerp(0xd0, 0x60, t * 2)]
      : [lerp(0xf2, 0xff, (t - 0.5) * 2), lerp(0xbc, 0x70, (t - 0.5) * 2), lerp(0x60, 0x4b, (t - 0.5) * 2)];
  return `rgb(${r},${g},${b})`;
}

/** Bewegungszonen: Gliedmaßen nach Bewegungsgeschwindigkeit eingefärbt (Intensität, nicht Beanspruchung). */
function drawMotionZones(ctx: CanvasRenderingContext2D, lms: Landmark[], speeds: ReadonlyMap<number, number> | null, v: Viewport, f: Fit): void {
  const s = bodyScale(lms, v, f);
  // Noch keine gültige Geschwindigkeit (Start, Bildlücke): neutral grau statt "ruhig" (türkis).
  const unknown = !speeds || speeds.size === 0;
  const sp = (i: number) => speeds?.get(i) ?? 0;
  const color = (i: number) => (unknown ? NEUTRAL : speedColor(sp(i)));
  ctx.save();
  ctx.lineCap = "round";
  for (const [a, b] of SKELETON_EDGES) {
    const pa = lms[a]!;
    const pb = lms[b]!;
    if (pa.visibility < VIS || pb.visibility < VIS) continue;
    const [x1, y1] = toPx(pa, v, f);
    const [x2, y2] = toPx(pb, v, f);
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, color(a));
    g.addColorStop(1, color(b));
    ctx.strokeStyle = g;
    ctx.lineWidth = s * 0.06;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  for (const i of [13, 14, 15, 16, 25, 26, 27, 28]) {
    const p = lms[i]!;
    if (p.visibility < VIS) continue;
    const v2 = sp(i);
    if (v2 < 0.15) continue;
    const [x, y] = toPx(p, v, f);
    const r = s * (0.06 + Math.min(0.2, v2 * 0.08));
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, speedColor(v2));
    rg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rg;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Gittermodell: triangulierte Körperhülle aus den Gelenkpunkten. */
function drawWireframe(ctx: CanvasRenderingContext2D, lms: Landmark[], v: Viewport, f: Fit): void {
  const P = (i: number): Pt => toPx(lms[i]!, v, f);
  const shape = bodyShape(P, bodyScale(lms, v, f));
  const { points, triangles } = bodyMesh(shape);
  ctx.save();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(71,212,208,0.75)";
  ctx.fillStyle = "rgba(71,212,208,0.06)";
  ctx.shadowColor = COLORS.motion;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  for (const [a, b, c] of triangles) {
    const pa = points[a]!, pb = points[b]!, pc = points[c]!;
    ctx.moveTo(pa[0], pa[1]);
    ctx.lineTo(pb[0], pb[1]);
    ctx.lineTo(pc[0], pc[1]);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = COLORS.text;
  for (const [x, y] of points) ctx.fillRect(x - 1, y - 1, 2, 2);
  ctx.restore();
}

let holoCanvas: HTMLCanvasElement | null = null;
let holoWork: HTMLCanvasElement | null = null;
/** Hologramm-Puffer in halber Auflösung (weich gezeichnet ohnehin) – viertelt die Pixelarbeit je Frame. */
const HOLO_SCALE = 0.5;
let scanPattern: CanvasPattern | null = null;

/** Füllt die stilisierte Körperform (für Hologramm ohne Kameramaske, z. B. Demo). */
export function fillBodyShape(ctx: CanvasRenderingContext2D, lms: Landmark[], v: Viewport, f: Fit): void {
  const P = (i: number): Pt => toPx(lms[i]!, v, f);
  const s = bodyShape(P, bodyScale(lms, v, f));
  ctx.beginPath();
  s.torso.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.lineCap = "round";
  for (const c of s.capsules) {
    ctx.lineWidth = c.r * 2;
    ctx.beginPath();
    ctx.moveTo(c.a[0], c.a[1]);
    ctx.lineTo(c.b[0], c.b[1]);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(s.head.c[0], s.head.c[1], s.head.r, 0, Math.PI * 2);
  ctx.fill();
}

/** Hologramm: Körperform (Kameramaske oder stilisiert) mit Verlauf, Scanlines, Leuchten und Flimmern. */
export function drawHologram(
  ctx: CanvasRenderingContext2D,
  lms: Landmark[] | null,
  mask: HTMLCanvasElement | null,
  v: Viewport,
  f: Fit,
  now: number,
  steady = false,
  reflect = 0,
): void {
  if (!lms && !mask) return;
  if (!holoCanvas) holoCanvas = document.createElement("canvas");
  const hw = Math.max(1, Math.round(v.cw * HOLO_SCALE));
  const hh = Math.max(1, Math.round(v.ch * HOLO_SCALE));
  if (holoCanvas.width !== hw || holoCanvas.height !== hh) {
    holoCanvas.width = hw;
    holoCanvas.height = hh;
  }
  if (!holoWork) holoWork = document.createElement("canvas");
  if (holoWork.width !== hw || holoWork.height !== hh) {
    holoWork.width = hw;
    holoWork.height = hh;
  }
  const h = holoCanvas.getContext("2d")!;
  h.setTransform(1, 0, 0, 1, 0, 0);
  h.clearRect(0, 0, hw, hh);
  // 1. Form (in Vollbild-Koordinaten gezeichnet, Puffer verkleinert)
  h.save();
  h.scale(HOLO_SCALE, HOLO_SCALE);
  h.fillStyle = "#fff";
  h.strokeStyle = "#fff";
  if (mask) {
    if (v.mirror) {
      h.translate(2 * f.ox + f.dw, 0);
      h.scale(-1, 1);
    }
    h.drawImage(mask, f.ox, f.oy, f.dw, f.dh);
  } else if (lms) {
    fillBodyShape(h, lms, v, f);
  }
  h.restore();
  if (mask && lms) {
    h.save();
    h.scale(HOLO_SCALE, HOLO_SCALE);
    fillFeet(h, lms, v, f);
    h.restore();
  }
  // Kern (nach innen gerückte Form) für den hellen Rand merken
  const edge = Math.max(1.5, v.ch * 0.0042 * HOLO_SCALE);
  const k = holoWork.getContext("2d")!;
  k.setTransform(1, 0, 0, 1, 0, 0);
  k.globalAlpha = 1;
  k.globalCompositeOperation = "copy";
  k.drawImage(holoCanvas, 0, 0);
  k.globalCompositeOperation = "destination-in";
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) k.drawImage(holoCanvas, dx * edge, dy * edge);
  // 2. Farbverlauf + Scanlines nur innerhalb der Form
  h.save();
  h.globalCompositeOperation = "source-in";
  const g = h.createLinearGradient(0, 0, 0, hh);
  g.addColorStop(0, "rgba(140,245,240,0.95)");
  g.addColorStop(1, "rgba(30,150,170,0.55)");
  h.fillStyle = g;
  h.fillRect(0, 0, hw, hh);
  h.globalCompositeOperation = "destination-out";
  // Scanlines als einmal erzeugtes Muster statt hunderter Einzelrechtecke je Frame.
  if (!scanPattern) {
    const tile = document.createElement("canvas");
    tile.width = 1;
    tile.height = 3;
    const tc = tile.getContext("2d")!;
    tc.fillStyle = "rgba(0,0,0,0.55)";
    tc.fillRect(0, 0, 1, 1);
    scanPattern = h.createPattern(tile, "repeat");
  }
  const calm = reducedMotion();
  const offset = calm ? 0 : Math.floor(now / 40) % 3;
  if (scanPattern) {
    h.translate(0, offset);
    h.fillStyle = scanPattern;
    h.fillRect(0, -offset, hw, hh + 3);
  }
  h.restore();
  // Körper durchscheinend, Rand hell – wirkt räumlich statt wie eine ausgefüllte Fläche
  h.save();
  h.globalCompositeOperation = "destination-out";
  h.globalAlpha = 0.5;
  h.drawImage(holoWork, 0, 0);
  h.restore();
  // 3. Auf die Szene: leuchtend, leicht flimmernd, gelegentlich ein verschobener Streifen
  // Bei "Bewegung reduzieren" (Systemeinstellung) ruhiges Hologramm ohne Flackern und Bildsprünge.
  const flicker = calm || steady ? 0.9 : 0.82 + 0.12 * Math.sin(now / 90) + (Math.random() < 0.03 ? -0.25 : 0);
  ctx.save();
  ctx.globalAlpha = Math.max(0.4, Math.min(1, flicker));
  ctx.globalCompositeOperation = "lighter";
  ctx.shadowColor = COLORS.motion;
  ctx.shadowBlur = 22;
  ctx.drawImage(holoCanvas, 0, 0, v.cw, v.ch);
  if (!calm && !steady && Math.random() < 0.06) {
    const y = Math.random() * v.ch;
    const sh = 6 + Math.random() * 18;
    ctx.drawImage(holoCanvas, 0, y * HOLO_SCALE, hw, sh * HOLO_SCALE, (Math.random() - 0.5) * 14, y, v.cw, sh);
  }
  ctx.restore();
  if (!lms) return;
  const s = bodyScale(lms, v, f);
  const feet = [LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX, LM.LEFT_HEEL, LM.RIGHT_HEEL].map((i) => toPx(lms[i]!, v, f));
  const floorY = Math.max(...feet.map((p) => p[1]));
  const cx = feet.reduce((sum, p) => sum + p[0], 0) / feet.length;
  // Spiegelbild im glänzenden Boden, nach unten auslaufend
  if (reflect > 0) {
    const y = floorY * HOLO_SCALE;
    k.setTransform(1, 0, 0, -1, 0, 2 * y);
    k.globalCompositeOperation = "copy";
    k.drawImage(holoCanvas, 0, 0);
    k.setTransform(1, 0, 0, 1, 0, 0);
    k.globalCompositeOperation = "destination-in";
    const fade = k.createLinearGradient(0, y, 0, y + s * 1.5 * HOLO_SCALE);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    k.fillStyle = fade;
    k.fillRect(0, 0, hw, hh);
    ctx.save();
    ctx.globalAlpha = reflect * 0.7;
    ctx.beginPath();
    ctx.rect(0, floorY, v.cw, v.ch - floorY);
    ctx.clip();
    ctx.drawImage(holoWork, 0, 0, v.cw, v.ch);
    ctx.restore();
  }
  // Lichtschein auf dem Boden: flache Ellipse, läuft rundum weich aus
  ctx.save();
  ctx.translate(cx, floorY);
  ctx.scale(1, 0.24);
  const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.95);
  rg.addColorStop(0, "rgba(71,212,208,0.34)");
  rg.addColorStop(1, "rgba(71,212,208,0)");
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Füße ergänzen: Die Kameramaske lässt dunkle Schuhe auf dunklem Boden oft weg. Nur sicher erkannte Punkte. */
function fillFeet(ctx: CanvasRenderingContext2D, lms: Landmark[], v: Viewport, f: Fit): void {
  const s = bodyScale(lms, v, f);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [ankle, heel, toe] of [[LM.LEFT_ANKLE, LM.LEFT_HEEL, LM.LEFT_FOOT_INDEX], [LM.RIGHT_ANKLE, LM.RIGHT_HEEL, LM.RIGHT_FOOT_INDEX]] as const) {
    const pts = [lms[ankle]!, lms[heel]!, lms[toe]!];
    if (pts.some((p) => p.visibility < 0.5)) continue;
    const [a, b, c] = pts.map((p) => toPx(p, v, f)) as [Pt, Pt, Pt];
    ctx.lineWidth = s * 0.13;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Szene für die Startseite: stilisierte Figur in der Kniebeuge mit Bewegungsspur und Präzisionsring.
 * poses: von alt (blass) nach aktuell; letzte Pose wird voll gezeichnet.
 */
export function drawHeroScene(ctx: CanvasRenderingContext2D, w: number, h: number, poses: Landmark[][]): void {
  const v: Viewport = { cw: w, ch: h, sw: w, sh: h, mirror: false, fit: "contain" };
  const f: Fit = { ox: 0, oy: 0, dw: w, dh: h };
  ctx.clearRect(0, 0, w, h);
  // Bewegungsspur: feine Umrisse früherer Posen (Motion-Spur)
  poses.slice(0, -1).forEach((p, k) => {
    ctx.save();
    ctx.globalAlpha = 0.12 + ((k + 1) / poses.length) * 0.3;
    ctx.strokeStyle = COLORS.primary;
    ctx.lineWidth = 1.5;
    const P = (i: number): Pt => toPx(p[i]!, v, f);
    const s = bodyShape(P, bodyScale(p, v, f));
    ctx.beginPath();
    s.torso.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    for (const c of s.capsules) {
      ctx.moveTo(c.a[0], c.a[1]);
      ctx.lineTo(c.b[0], c.b[1]);
    }
    ctx.moveTo(s.head.c[0] + s.head.r, s.head.c[1]);
    ctx.arc(s.head.c[0], s.head.c[1], s.head.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });
  const last = poses[poses.length - 1];
  if (!last) return;
  drawAvatarPlaceholder(ctx, last, v, f);
  drawPrecisionRing(ctx, last, v, f, { depth: 0.8, goodDepth: 0.85, repFlashAt: -1e9, now: 0 });
}

/**
 * Pose für die Darstellung absichern: fehlende/ungültige Punkte werden unsichtbar (werden dann ausgelassen).
 * Ohne brauchbaren Rumpf (Schultern + Hüften, nicht zusammengefallen) wird keine Figur gezeichnet.
 */
export function usablePose(raw: Landmark[] | null, v: Viewport, f: Fit): Landmark[] | null {
  if (!raw) return null;
  const lms: Landmark[] = Array.from({ length: 33 }, (_, i) => {
    const p = raw[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return { x: 0, y: 0, z: 0, visibility: 0 };
    return { x: p.x, y: p.y, z: Number.isFinite(p.z) ? p.z : 0, visibility: Number.isFinite(p.visibility) ? p.visibility : 0 };
  });
  const core = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP];
  if (core.some((i) => raw[i] === undefined || !Number.isFinite(raw[i]!.x) || !Number.isFinite(raw[i]!.y))) return null;
  const [s1, s2, h1, h2] = core.map((i) => toPx(lms[i]!, v, f));
  const torso = Math.hypot((s1![0] + s2![0] - h1![0] - h2![0]) / 2, (s1![1] + s2![1] - h1![1] - h2![1]) / 2);
  return torso >= 4 ? lms : null;
}

/** Bodenlinie (Canvas-y) im Raumbild – mit demselben Zuschnitt wie drawRoom. */
export function roomFloorY(room: RoomDef, w: number, h: number): number {
  if (usesPortrait(room.nr, w / h)) {
    const c = portraitCrop(room.nr, w / h);
    return ((PORTRAIT_GROUND[room.nr]!.player - c.y) / c.h) * h;
  }
  const ground = ROOM_GROUND[room.nr]?.player ?? 0.85;
  const img = typeof Image === "function" ? conceptImage(roomBackdrop(room.nr)) : null;
  if (!img?.naturalWidth) return h * ground;
  return wideFit(room.nr, img.naturalWidth, img.naturalHeight, w, h).floor;
}

/** Standhöhe der Person (Pixel bei Grund-Zuschnitt): Höchstwert der letzten 3 s – Kniebeugen und Abstand ändern die Größe nicht. */
let standSamples: Array<{ at: number; px: number }> = [];

/**
 * Raum-Ansichten (z. B. Silhouette vor dem Raumbild): Die Person wird auf den Boden des Raumbilds gestellt, in fester
 * Größe – statt dort, wo sie zufällig im Kamerabild steht (sonst schwebt sie im Raum).
 */
export function roomFit(v: Viewport, base: Fit, lms: Landmark[], room: RoomDef, now: number, beside: boolean): Fit {
  const seen = (i: number) => (lms[i] && lms[i]!.visibility >= VIS ? toPx(lms[i]!, v, base) : null);
  const feet = [seen(LM.LEFT_ANKLE), seen(LM.RIGHT_ANKLE)].filter((p): p is [number, number] => !!p);
  const hips = [seen(LM.LEFT_HIP), seen(LM.RIGHT_HIP)].filter((p): p is [number, number] => !!p);
  const nose = seen(LM.NOSE);
  if (!feet.length || !hips.length || !nose) return base;
  const ankleY = Math.max(...feet.map((p) => p[1]));
  const soles = [seen(LM.LEFT_HEEL), seen(LM.RIGHT_HEEL), seen(LM.LEFT_FOOT_INDEX), seen(LM.RIGHT_FOOT_INDEX)].filter((p): p is [number, number] => !!p);
  standSamples = [...standSamples.filter((s) => now - s.at < 3000), { at: now, px: (ankleY - nose[1]) * 1.12 }];
  // Sohle auf den Raumboden (nicht den Knöchel)
  const feetY = soles.length ? Math.max(ankleY, ...soles.map((p) => p[1])) : ankleY + (ankleY - nose[1]) * 0.045;
  const stand = Math.max(...standSamples.map((s) => s.px));
  if (stand < 8) return base;
  const portrait = v.cw < v.ch;
  const k = (v.ch * (portrait ? 0.36 : 0.5)) / stand;
  const personX = hips.reduce((t, p) => t + p[0], 0) / hips.length;
  const nx = (personX - base.ox) / base.dw;
  const ny = (feetY - base.oy) / base.dh;
  const dw = base.dw * k;
  const dh = base.dh * k;
  const targetX = v.cw * (beside ? (portrait ? 0.27 : 0.34) : 0.5);
  return { ox: targetX - nx * dw, oy: roomFloorY(room, v.cw, v.ch) - ny * dh, dw, dh };
}

/**
 * Zeichnet eine Ansicht; liefert die Fläche, auf der der Trainer daneben steht: das Kamerabild oder – vor einem
 * Trainingsraum – der ganze Bildschirm mit dem Raumboden (nicht der auf die Person verkleinerte Ausschnitt).
 */
export function drawFrame(d: DrawInput): Fit & { camera?: boolean } {
  const { ctx, v, mode, video } = d;
  let f = coverFit(v);
  const beside = !!d.besideTrainer;
  const lms = usablePose(d.landmarks, v, f);
  ctx.clearRect(0, 0, v.cw, v.ch);

  const hasVideo = !!video && video.readyState >= 2;
  const splitImage = mode === "hybrid" && hasVideo && lms && d.mask;
  // Training im Echtbild: du selbst in der gewählten Arena. Liefert der Browser dauerhaft keine Maske, bleibt es beim Kamerabild.
  if (lms && !d.mask) cut.missingSince ??= d.ring.now;
  else cut.missingSince = null;
  if (mode === "echtbild" && beside && d.room && hasVideo && !(cut.missingSince !== null && d.ring.now - cut.missingSince > 1500)) {
    drawRoom(ctx, d.room, v.cw, v.ch, roomLight(d.ring), reducedMotion() ? undefined : d.ring.now);
    const floor = { ox: 0, oy: roomFloorY(d.room, v.cw, v.ch) - v.ch * 0.92, dw: v.cw, dh: v.ch, camera: false };
    const person = lms && d.mask ? personCutout(d.mask, video!, d.maskAt ?? d.ring.now, d.room.light) : null;
    if (!lms || !person) return floor;
    const at = cutoutFit(v, f, lms, d.room, d.ring.now);
    if (at.standing) {
      const x = (toPx(lms[LM.LEFT_ANKLE]!, v, at)[0] + toPx(lms[LM.RIGHT_ANKLE]!, v, at)[0]) / 2;
      const y = roomFloorY(d.room, v.cw, v.ch);
      const r = v.ch * (v.cw < v.ch ? 0.11 : 0.16);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.18);
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      shade.addColorStop(0, "rgba(0,0,0,0.5)");
      shade.addColorStop(0.55, "rgba(0,0,0,0.22)");
      shade.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawPrecisionRing(ctx, lms, v, at, d.ring);
    }
    ctx.save();
    if (v.mirror) ctx.setTransform(-1, 0, 0, 1, 2 * at.ox + at.dw, 0);
    ctx.drawImage(person, at.ox, at.oy, at.dw, at.dh);
    ctx.restore();
    return floor;
  }
  // Hintergrund ist das Raumbild (nicht das Kamerabild): Person auf den Raumboden stellen
  const roomBackground = !!d.room && !((mode === "echtbild" || mode === "hybrid") && hasVideo && !splitImage);
  if (lms && roomBackground) f = roomFit(v, f, lms, d.room!, d.ring.now, beside);
  if (!roomBackground && hasVideo && beside) f = besideFit(v);
  if ((mode === "echtbild" || mode === "hybrid") && hasVideo && !splitImage) drawVideo(ctx, video!, v, f);
  else if (d.room) drawRoom(ctx, d.room, v.cw, v.ch, roomLight(d.ring), reducedMotion() ? undefined : d.ring.now);
  else drawBackdrop(ctx, v);

  if (splitImage) {
    const split = (toPx(lms[LM.LEFT_HIP]!, v, f)[0] + toPx(lms[LM.RIGHT_HIP]!, v, f)[0]) / 2;
    const foreground = matte(d.mask!, video!);
    if (foreground) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, split, v.ch);
      ctx.clip();
      if (v.mirror) ctx.setTransform(-1, 0, 0, 1, 2 * f.ox + f.dw, 0);
      ctx.drawImage(foreground, f.ox, f.oy, f.dw, f.dh);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(split, 0, Math.max(0, v.cw - split), v.ch);
      ctx.clip();
      drawHologram(ctx, lms, d.mask, v, f, d.ring.now, true);
      drawSkeleton(ctx, lms, v, f, 0.7, 3);
      ctx.restore();
    }
  }

  if (mode === "silhouette") {
    if (d.mask) drawMask(ctx, d.mask, v, f);
  }

  if (mode === "spur") {
    d.trail.forEach((t, k) => drawSkeleton(ctx, t, v, f, ((k + 1) / (d.trail.length + 1)) * 0.35, 3));
  }

  if (mode === "hologramm") drawHologram(ctx, lms, d.mask, v, f, d.ring.now);

  if (lms) {
    if ((mode === "hybrid" && !splitImage) || mode === "skelett" || mode === "spur") drawSkeleton(ctx, lms, v, f);
    if (mode === "gitter") drawWireframe(ctx, lms, v, f);
    if (mode === "muskel") drawMuscleView(ctx, lms, d.bodyLoad ?? null, v, f);
    if (mode === "zonen") drawMotionZones(ctx, lms, d.jointSpeeds ?? null, v, f);
    if (mode === "avatar") {
      if (d.avatar) drawAvatar(ctx, lms, (i) => toPx(lms[i]!, v, f), bodyScale(lms, v, f), d.avatar);
      else drawAvatarPlaceholder(ctx, lms, v, f);
    }
    if (mode === "silhouette" && !d.mask) drawSkeleton(ctx, lms, v, f, 0.8); // Maske noch nicht da / Demo
    drawPrecisionRing(ctx, lms, v, f, d.ring);
  }
  if (roomBackground) return { ox: 0, oy: roomFloorY(d.room!, v.cw, v.ch) - v.ch * 0.92, dw: v.cw, dh: v.ch, camera: false };
  return { ...f, camera: true };
}
