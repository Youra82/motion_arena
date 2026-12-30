import { describe, expect, it } from "vitest";
import { applyMask, toEvict } from "./clip-store";

describe("Clip-Speicher", () => {
  it("gibt nur lange ungenutzte Clips frei und behält die zuletzt gebrauchten", () => {
    const list = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ key: `c${n}`, used: n * 1000 }));
    expect(toEvict(list, 20_000, 5)).toEqual(["c2", "c1"]);
    expect(toEvict(list, 11_500, 5)).toEqual(["c1"]); // c2 vor 9,5 s noch gebraucht
    expect(toEvict(list.slice(0, 5), 99_000, 5)).toEqual([]);
  });

  it("übernimmt die Maske als Deckkraft; Reste vom Komprimieren werden ganz durchsichtig bzw. ganz deckend", () => {
    const color = new Uint8ClampedArray([10, 20, 30, 255, 1, 2, 3, 255, 4, 5, 6, 255]);
    applyMask(color, new Uint8ClampedArray([3, 3, 3, 255, 128, 128, 128, 255, 252, 252, 252, 255]));
    expect([...color]).toEqual([10, 20, 30, 0, 1, 2, 3, 128, 4, 5, 6, 255]);
  });
});
