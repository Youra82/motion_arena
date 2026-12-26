import { describe, expect, it } from "vitest";
import { FramePacer } from "./frame-pacer";

/** Bildschirm mit `hz`, Zeichnen kostet `cost` ms: gezeichnete Bilder je Sekunde nach dem Einschwingen. */
function rate(hz: number, cost: number, stall = 0): { fps: number; pacer: FramePacer } {
  const pacer = new FramePacer();
  const tick = 1000 / hz;
  let drawn = 0;
  let free = 0;
  for (let i = 1; i * tick < 20_000; i++) {
    const now = i * tick;
    if (now < free || !pacer.due(now)) continue;
    pacer.drawn(now, now + cost);
    free = now + cost + stall;
    if (now > 10_000) drawn++;
  }
  return { fps: drawn / 10, pacer };
}

describe("Takt der 3D-Arena", () => {
  it("zeichnet auf schnellen Geräten jedes Bild", () => {
    expect(rate(60, 6).fps).toBeGreaterThan(58);
    expect(rate(120, 4).fps).toBeGreaterThan(58);
  });
  it("wechselt auf überforderten Geräten in ruhige 30 Bilder/s", () => {
    const { fps, pacer } = rate(60, 12, 14);
    expect(pacer.half).toBe(true);
    expect(fps).toBeGreaterThan(28);
    expect(fps).toBeLessThan(32);
  });
  it("lässt sich von einem einzelnen Hänger nicht herunterstufen", () => {
    const pacer = new FramePacer();
    let t = 0;
    for (let i = 0; i < 600; i++) { t += i === 100 ? 350 : 16.7; pacer.drawn(t, t + 5); }
    expect(pacer.half).toBe(false);
  });
});
