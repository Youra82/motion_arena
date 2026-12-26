import { describe, expect, it } from "vitest";
import { PORTRAIT_GROUND, ROOM_GROUND } from "./concept-art";
import { ROOM_MOTION } from "./room-motion";

describe("Bewegte Räume", () => {
  it("jede bewegte Stelle gibt es für Quer- und Hochformat", () => {
    // City Gym (11): Fenster nur im Querbild
    for (const key of Object.keys(ROOM_MOTION).map(Number).filter((k) => k !== 11)) expect(ROOM_MOTION[-key]?.kind).toBe(ROOM_MOTION[key]!.kind);
  });

  it("Bereiche liegen im Bild, die Bewegung in ihrer Leinwand und über der Standfläche", () => {
    for (const [key, { area, region, window }] of Object.entries(ROOM_MOTION)) {
      const nr = Number(key);
      for (const [x, y, w, h] of [area, region, ...(window ? [window] : [])]) {
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
        expect(Math.max(x + w, y + h)).toBeLessThanOrEqual(1 + 1e-9);
      }
      expect(area[0]).toBeGreaterThanOrEqual(region[0]);
      expect(area[1]).toBeGreaterThanOrEqual(region[1]);
      expect(area[0] + area[2]).toBeLessThanOrEqual(region[0] + region[2]);
      expect(area[1] + area[3]).toBeLessThanOrEqual(region[1] + region[3]);
      if (window) expect(window[1]).toBeGreaterThanOrEqual(region[1]);
      const ground = nr < 0 ? PORTRAIT_GROUND[-nr]! : ROOM_GROUND[nr]!;
      expect(area[1] + area[3]).toBeLessThan(ground.trainer);
    }
  });
});
