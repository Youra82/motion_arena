import type { ClipMeta } from "./trainer-clips";

/**
 * Leuchtring unter dem Foto-Trainer (wie im Konzeptbild: der Trainer steht auf einem orangen Ring). Die Größe passt
 * sich der Übung an: Der Trainer verlässt ihn mit den Füßen nie (Ausdehnung aus pack_video_uebung.py → meta.ringPx).
 */

/** Mindestradius in Körperhöhen (Konzeptbild: Ring ≈ 0,57 × Körperhöhe breit). */
export const RING_MIN = 0.28;

/** Ringradius in Körperhöhen für eine Übung (`p` = 0: im Stand davor bzw. danach). */
export function ringRadius(meta: Pick<ClipMeta, "standPx" | "ringPx">, p = 1): number {
  const own = meta.ringPx && meta.standPx > 0 ? meta.ringPx / meta.standPx : 0;
  return RING_MIN + (Math.max(RING_MIN, own) - RING_MIN) * p;
}

/** Linie des Rings im Bild (Anteil des halben Bildes) – außen bleibt Platz für den Schein. */
export const RING_LINE = 0.78;

let image: HTMLCanvasElement | null = null;

/** Ring von oben gesehen (quadratisch, transparent), einmal gezeichnet und überall wiederverwendet. */
export function ringImage(): HTMLCanvasElement | null {
  if (image) return image;
  if (typeof document === "undefined") return null;
  const n = 512;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d");
  if (!g) return null;
  const m = n / 2;
  const r = m * RING_LINE;
  // schwacher Boden-Schimmer innen
  const inner = g.createRadialGradient(m, m, 0, m, m, r);
  inner.addColorStop(0, "rgba(255,140,40,0.05)");
  inner.addColorStop(0.85, "rgba(255,140,40,0.10)");
  inner.addColorStop(1, "rgba(255,140,40,0.18)");
  g.fillStyle = inner;
  g.beginPath();
  g.arc(m, m, r, 0, Math.PI * 2);
  g.fill();
  // Schein um die Linie
  const glow = g.createRadialGradient(m, m, r * 0.86, m, m, m);
  glow.addColorStop(0, "rgba(255,130,30,0)");
  glow.addColorStop((r - r * 0.86) / (m - r * 0.86), "rgba(255,140,40,0.75)");
  glow.addColorStop(1, "rgba(255,120,20,0)");
  g.fillStyle = glow;
  g.beginPath();
  g.arc(m, m, m, 0, Math.PI * 2);
  g.fill();
  // helle Linie
  g.strokeStyle = "rgba(255,196,120,0.95)";
  g.lineWidth = n * 0.012;
  g.beginPath();
  g.arc(m, m, r, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = "rgba(255,150,50,0.9)";
  g.lineWidth = n * 0.028;
  g.globalAlpha = 0.5;
  g.beginPath();
  g.arc(m, m, r, 0, Math.PI * 2);
  g.stroke();
  image = c;
  return c;
}

/**
 * Ring in eine 2D-Ansicht zeichnen (Kamera-Ansichten): Mitte = Fußmitte, `radius` in Pixeln, flach gedrückt wie ein
 * Kreis auf dem Boden (`tilt` = Verhältnis Höhe/Breite).
 */
export function drawRing(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, tilt = 0.22): void {
  const img = ringImage();
  if (!img || !(radius > 0)) return;
  const size = (radius / RING_LINE) * 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, tilt);
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}
