import { describe, expect, it } from "vitest";
import { QualityGuard } from "./quality-guard";

function run(guard: QualityGuard, frames: number, gap: (scale: number) => number, start = 1000): number {
  let now = start;
  for (let i = 0; i < frames; i++) guard.frame((now += gap(guard.scale)));
  return now;
}

describe("QualityGuard", () => {
  it("bleibt auf schnellen Geräten bei voller Schärfe", () => {
    const g = new QualityGuard();
    run(g, 500, () => 33);
    expect(g.scale).toBe(1);
  });
  it("senkt die Auflösung, wenn die Grafik bremst und es hilft", () => {
    const g = new QualityGuard();
    run(g, 500, (s) => 90 * s);
    expect(g.scale).toBe(0.5);
  });
  it("kehrt zurück, wenn weniger Pixel nichts bringen (Erkennung bremst)", () => {
    const g = new QualityGuard();
    run(g, 500, () => 80);
    expect(g.scale).toBe(1);
  });
  it("zählt lange Unterbrechungen nicht", () => {
    const g = new QualityGuard();
    run(g, 500, () => 1000);
    expect(g.scale).toBe(1);
  });
});
