import { describe, expect, it } from "vitest";
import { PORTRAIT_GROUND, ROOM_GROUND, ROOM_PLATFORM, backdropZoom, portraitCrop, roomBackdropFor, usesPortrait, wideFit } from "./concept-art";
import { ROOMS } from "./rooms";

/** Figuren müssen in jedem Raumbild auf dem Boden stehen – nie schweben, nie hinter Banner/Leiste verschwinden. */
describe("Standhöhe je Raumbild", () => {
  it("hat für jeden der 20 Räume eine Bodenhöhe für Spieler und Trainer", () => {
    for (const r of ROOMS) {
      const g = ROOM_GROUND[r.nr];
      expect(g, r.name).toBeDefined();
      // Trainer steht weiter hinten → im Bild höher als der Spieler
      expect(g!.trainer, r.name).toBeLessThan(g!.player);
      expect(g!.player, r.name).toBeGreaterThan(0.6);
      expect(g!.player, r.name).toBeLessThan(0.95);
    }
  });

  it("vergrößert Bilder mit tiefem Boden, damit die Füße über den Bedienelementen bleiben", () => {
    for (const r of ROOMS) {
      const g = ROOM_GROUND[r.nr]!;
      const zoom = backdropZoom(r.nr);
      // unten verankert: sichtbarer Bereich [1 - 1/zoom, 1]
      const screen = (v: number) => (v - (1 - 1 / zoom)) * zoom;
      expect(screen(g.player), r.name).toBeLessThanOrEqual(0.88);
    }
  });

  it("Hochformat-Bilder: jede Bildschirmform wird ohne Verzerren gefüllt, der Boden bleibt auf derselben Höhe", () => {
    for (const nr of Object.keys(PORTRAIT_GROUND).map(Number)) {
      const g = PORTRAIT_GROUND[nr]!;
      expect(g.trainer).toBeLessThan(g.player);
      // 21:9-Handy, iPhone, 16:9-Handy, Tablet
      for (const aspect of [9 / 21, 414 / 896, 9 / 16, 3 / 4]) {
        expect(usesPortrait(nr, aspect)).toBe(true);
        expect(roomBackdropFor(nr, aspect)).toContain("/hoch/");
        const c = portraitCrop(nr, aspect);
        expect((c.w * 0.5) / c.h).toBeCloseTo(aspect);
        expect(Math.min(c.x, c.y)).toBeGreaterThanOrEqual(0);
        expect(Math.max(c.x + c.w, c.y + c.h)).toBeLessThanOrEqual(1.0001);
        expect((g.player - c.y) / c.h).toBeCloseTo(g.player);
      }
      // Querformat, Fernseher: das breite Bild
      expect(roomBackdropFor(nr, 16 / 9)).not.toContain("/hoch/");
    }
  });

  it("Breites Bild in gezeichneten Ansichten: füllt die Fläche, Füße bleiben auch quer über der Leiste", () => {
    for (const r of ROOMS) {
      for (const [w, h] of [[896, 414], [740, 360], [1280, 800], [1920, 1080]] as const) {
        const p = wideFit(r.nr, 2304, 1208, w, h);
        expect(p.x, r.name).toBeLessThanOrEqual(0.01);
        expect(p.y, r.name).toBeLessThanOrEqual(0.01);
        expect(p.x + p.w, r.name).toBeGreaterThanOrEqual(w - 0.01);
        expect(p.y + p.h, r.name).toBeGreaterThanOrEqual(h - 0.01);
        expect(p.floor / h, r.name).toBeLessThanOrEqual(0.83);
      }
    }
  });

  it("jeder Raum hat ein Hochformat-Bild, Ersatzböden nur für bekannte Räume", () => {
    expect(ROOMS.every((r) => PORTRAIT_GROUND[r.nr])).toBe(true);
    expect([...ROOM_PLATFORM].every((n) => ROOMS.some((r) => r.nr === n))).toBe(true);
  });
});
