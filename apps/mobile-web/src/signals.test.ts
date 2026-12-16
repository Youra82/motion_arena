import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** Web Audio nachbauen: jeder Oszillator meldet [Frequenz, Start]. */
function fakeAudio() {
  const tones: [number, number][] = [];
  class Ctx {
    state = "running";
    currentTime = 0;
    destination = {};
    resume = vi.fn(async () => undefined);
    createOscillator() {
      const o = { type: "", frequency: { value: 0 }, connect: (g: unknown) => g, start: (t: number) => tones.push([o.frequency.value, t]), stop: () => undefined };
      return o;
    }
    createGain() {
      const ramp = () => undefined;
      return { gain: { setValueAtTime: ramp, linearRampToValueAtTime: ramp, exponentialRampToValueAtTime: ramp }, connect: (d: unknown) => d };
    }
  }
  vi.stubGlobal("window", { AudioContext: Ctx });
  return tones;
}

it("Tick einfach, Start steigt, Ende fällt, Seitenwechsel doppelt", async () => {
  const tones = fakeAudio();
  const { signal } = await import("./signals");
  const hz = (kind: Parameters<typeof signal>[0]) => {
    tones.length = 0;
    signal(kind);
    return tones.map(([f]) => f);
  };
  expect(hz("tick")).toEqual([660]);
  expect(hz("start")).toEqual([660, 990]);
  expect(hz("ende")).toEqual([990, 660]);
  expect(hz("seite")).toEqual([880, 880]);
  expect(tones[1]![1]).toBeGreaterThan(tones[0]![1]); // zweiter Ton kurz nach dem ersten
});

it("ohne Web Audio passiert nichts (kein Fehler)", async () => {
  vi.stubGlobal("window", {});
  const { signal } = await import("./signals");
  expect(() => signal("start")).not.toThrow();
});

it("verspäteter Tick (> 250 ms nach der Sekundengrenze) wird erkannt", async () => {
  const { tickLate } = await import("./signals");
  expect(tickLate(2950, 3)).toBe(false);
  expect(tickLate(2700, 3)).toBe(true);
});
