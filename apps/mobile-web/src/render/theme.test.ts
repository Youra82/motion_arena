import { describe, expect, it } from "vitest";
import { ROOMS } from "./rooms";
import { LOOKS, ROOM_TONES, isLook, themeVars, toneOf } from "./theme";

type Rgb = [number, number, number];
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const lum = (c: number[]) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const parse = (css: string) => css.match(/\d+/g)!.map(Number);

describe("Farben der App", () => {
  it("jeder Raum hat ein Farbpaar, auch Lebombo", () => {
    for (const nr of [0, ...ROOMS.map((r) => r.nr)]) expect(ROOM_TONES[nr], String(nr)).toBeDefined();
  });

  it("„Passend zum Raum“ folgt dem Raum, eine Lieblingsfarbe bleibt", () => {
    expect(toneOf({ look: "room", room: "forest-trail", arenaRoom: "loft" })).toBe(ROOM_TONES[6]);
    expect(toneOf({ look: "room", room: "forest-trail", arenaRoom: "lebombo" })).toBe(ROOM_TONES[0]);
    expect(toneOf({ look: "blau", room: "forest-trail", arenaRoom: "loft" }).accent).toBe(LOOKS.find((l) => l.id === "blau")!.accent);
    expect(isLook("kariert")).toBe(false);
  });

  it("Schrift bleibt in jeder Farbe lesbar", () => {
    for (const t of [...Object.values(ROOM_TONES), ...LOOKS]) {
      const v = themeVars(rgb(t.accent), rgb(t.deep));
      const c = (a: string, b: string) => contrast(parse(v[a]!), parse(v[b]!));
      expect(c("--text", "--surface-raised"), t.accent).toBeGreaterThan(7);
      expect(c("--muted", "--surface"), t.accent).toBeGreaterThan(4.5);
      expect(c("--primary", "--surface"), t.accent).toBeGreaterThan(4.5);
      expect(c("--on-primary", "--primary"), t.accent).toBeGreaterThan(4.5);
    }
  });
});
