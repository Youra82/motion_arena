import { tr } from "../i18n";
import type { Settings } from "../persist";
import { roomById } from "./rooms";

/**
 * Farben der App: eine Akzentfarbe und ein dunkler Grundton, alles andere (Flächen, Linien, Schrift) wird daraus
 * gemischt. „Passend zum Raum“ nimmt das Farbpaar des gewählten Raums, sonst gilt die feste Lieblingsfarbe.
 */
export interface Tone {
  accent: string;
  deep: string;
}

/** Je Raum (Nummer) die Farbe seines Lichts und der dunkle Ton seines Bildes; 0 = Lebombo. */
export const ROOM_TONES: Record<number, Tone> = {
  0: { accent: "#f0b070", deep: "#17130e" },
  1: { accent: "#ff8a3d", deep: "#17110d" },
  2: { accent: "#f2a65a", deep: "#111820" },
  3: { accent: "#ff9f7a", deep: "#261820" },
  4: { accent: "#ffcf7d", deep: "#0d1524" },
  5: { accent: "#f2a3bf", deep: "#1b1412" },
  6: { accent: "#b4d95f", deep: "#10190d" },
  7: { accent: "#7cd3ff", deep: "#081826" },
  8: { accent: "#ff6a3a", deep: "#190c09" },
  9: { accent: "#6eb4ff", deep: "#070d1c" },
  10: { accent: "#5fd6e6", deep: "#06191f" },
  11: { accent: "#f06cc4", deep: "#14151b" },
  12: { accent: "#f0a45c", deep: "#1b110a" },
  13: { accent: "#f5b36a", deep: "#1f150f" },
  14: { accent: "#ff5fd2", deep: "#12081f" },
  15: { accent: "#ffd08f", deep: "#0c111a" },
  16: { accent: "#8fe0c4", deep: "#0b1915" },
  17: { accent: "#a9c4f2", deep: "#131a29" },
  18: { accent: "#ff5a52", deep: "#121214" },
  19: { accent: "#4fdcea", deep: "#06151a" },
  20: { accent: "#ffb453", deep: "#1f140c" },
};

/** Feste Lieblingsfarben zur Wahl. */
export const LOOKS = [
  { id: "orange", label: tr("Orange"), accent: "#ff8a3d", deep: "#17110d" },
  { id: "gold", label: tr("Gold"), accent: "#ffcb6b", deep: "#15120c" },
  { id: "gruen", label: tr("Grün"), accent: "#b4d95f", deep: "#10190d" },
  { id: "tuerkis", label: tr("Türkis"), accent: "#4fdcd6", deep: "#07181a" },
  { id: "blau", label: tr("Blau"), accent: "#6eb4ff", deep: "#081120" },
  { id: "violett", label: tr("Violett"), accent: "#b79bff", deep: "#110d20" },
  { id: "pink", label: tr("Pink"), accent: "#ff74c8", deep: "#190d18" },
  { id: "rot", label: tr("Rot"), accent: "#ff5f57", deep: "#160e0e" },
] as const;

export type Look = "room" | (typeof LOOKS)[number]["id"];
export const isLook = (v: unknown): v is Look => v === "room" || LOOKS.some((l) => l.id === v);

/** Nummer des gewählten Raums (0 = Lebombo). */
export const roomNumber = (s: Pick<Settings, "room" | "arenaRoom">): number => (s.arenaRoom === "lebombo" ? 0 : roomById(s.room).nr);

export function toneOf(s: Pick<Settings, "look" | "room" | "arenaRoom">): Tone {
  return LOOKS.find((l) => l.id === s.look) ?? ROOM_TONES[roomNumber(s)]!;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => Math.round(v + (b[i]! - v) * t)) as Rgb;
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

/** Alle Farben der Oberfläche als CSS-Variablen; `--x-rgb` sind dieselben Töne für durchscheinende Flächen. */
export function themeVars(accent: Rgb, deep: Rgb): Record<string, string> {
  const light = mix(accent, WHITE, 0.45);
  const surface = mix(deep, light, 0.09);
  const raised = mix(deep, light, 0.17);
  const css = (c: Rgb) => `rgb(${c.join(" ")})`;
  return {
    "--primary": css(accent),
    "--primary-rgb": accent.join(" "),
    "--primary-soft": css(mix(accent, WHITE, 0.3)),
    "--on-primary": css(mix(deep, BLACK, 0.35)),
    "--motion": css(accent),
    "--bg": css(deep),
    "--bg-rgb": deep.join(" "),
    "--surface": css(surface),
    "--surface-rgb": surface.join(" "),
    "--surface-raised": css(raised),
    "--raised-rgb": raised.join(" "),
    "--line": css(mix(deep, accent, 0.36)),
    "--muted": css(mix(mix(deep, WHITE, 0.7), accent, 0.12)),
    "--text": css(mix(WHITE, accent, 0.07)),
    "--tile-1": css(mix(deep, accent, 0.52)),
    "--tile-2": css(mix(deep, accent, 0.32)),
    "--tile-3": css(mix(deep, accent, 0.2)),
  };
}

let shown: [Rgb, Rgb] | null = null;
let run = 0;

/** Farben setzen; `soft` blendet in einer halben Sekunde über (Farbwechsel, während man zuschaut). */
export function applyTone(tone: Tone, soft: boolean): void {
  const root = document.documentElement;
  const to: [Rgb, Rgb] = [rgb(tone.accent), rgb(tone.deep)];
  const from = shown;
  const id = ++run;
  const set = (a: Rgb, d: Rgb) => {
    shown = [a, d];
    for (const [k, v] of Object.entries(themeVars(a, d))) root.style.setProperty(k, v);
  };
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tone.deep);
  if (!from || !soft || matchMedia("(prefers-reduced-motion: reduce)").matches) return set(...to);
  const t0 = performance.now();
  const step = (now: number) => {
    if (id !== run) return;
    const t = Math.min(1, Math.max(0, (now - t0) / 500));
    const e = t * t * (3 - 2 * t);
    set(mix(from[0], to[0], e), mix(from[1], to[1], e));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
