import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function fakeSynth(speaking: boolean) {
  const spoken: string[] = [];
  const s = {
    speaking,
    pending: false,
    cancel: vi.fn(() => {
      s.speaking = false;
    }),
    resume: vi.fn(),
    getVoices: () => [],
    speak: vi.fn((u: { text: string }) => spoken.push(u.text)),
  };
  vi.stubGlobal("window", { speechSynthesis: s });
  vi.stubGlobal("SpeechSynthesisUtterance", class { lang = ""; voice = null; rate = 1; volume = 1; constructor(public text: string) {} });
  return { s, spoken };
}

it("spricht sofort, wenn gerade nichts gesagt wird", async () => {
  const { s, spoken } = fakeSynth(false);
  const { say } = await import("./voice");
  say("Los!");
  expect(s.cancel).not.toHaveBeenCalled();
  expect(spoken).toEqual(["Los!"]);
});

it("bricht eine laufende Ansage ab und spricht kurz danach (Safari verschluckt sonst die neue)", async () => {
  vi.useFakeTimers();
  const { s, spoken } = fakeSynth(true);
  const { say } = await import("./voice");
  say("3");
  expect(s.cancel).toHaveBeenCalledOnce();
  expect(spoken).toEqual([]);
  vi.advanceTimersByTime(150);
  expect(spoken).toEqual(["3"]);
});

it("nur die letzte von mehreren schnellen Ansagen wird gesprochen", async () => {
  vi.useFakeTimers();
  const { s, spoken } = fakeSynth(true);
  const { say } = await import("./voice");
  say("2");
  s.speaking = true;
  say("1");
  vi.advanceTimersByTime(150);
  expect(spoken).toEqual(["1"]);
});

it("wählt eine natürliche deutsche Stimme statt Roboter-/Spaßstimmen", async () => {
  const { voiceScore } = await import("./voice");
  const voices = [
    { name: "Grandpa (Deutsch (Deutschland))", lang: "de-DE" },
    { name: "Rocko (Deutsch (Deutschland))", lang: "de-DE" },
    { name: "Anna", lang: "de-DE" },
    { name: "Anna (Premium)", lang: "de-DE" },
    { name: "Samantha", lang: "en-US" },
  ];
  const best = [...voices].sort((a, b) => voiceScore(b) - voiceScore(a))[0];
  expect(best?.name).toBe("Anna (Premium)");
  expect(voiceScore(voices[0]!)).toBeLessThan(0);
  expect(voiceScore(voices[4]!)).toBeLessThan(0);
});

/** Web Audio und Stimmpaket nachbauen: jeder Schnipsel ist ein „Buffer“ mit seinem Dateinamen. */
function fakeAudio(clips: Record<string, string>) {
  const started: string[] = [];
  const startTimes: number[] = [];
  /** Signaltöne: [Frequenz, Start] je Oszillator. */
  const tones: [number, number][] = [];
  class Ctx {
    state = "running";
    currentTime = 0;
    destination = {};
    resume = vi.fn(async () => undefined);
    createBuffer = () => ({ duration: 0 });
    decodeAudioData(a: { file: string }, ok: (b: unknown) => void) {
      ok({ duration: 0.5, file: a.file });
    }
    createBufferSource() {
      const src = {
        buffer: null as null | { file?: string },
        connect: () => undefined,
        stop: vi.fn(),
        start: (t: number) => {
          if (src.buffer?.file) started.push(src.buffer.file), startTimes.push(t);
        },
      };
      return src;
    }
    createOscillator() {
      const o = { type: "", frequency: { value: 0 }, connect: (g: unknown) => g, start: (t: number) => tones.push([o.frequency.value, t]), stop: () => undefined };
      return o;
    }
    createGain() {
      const ramp = () => undefined;
      return { gain: { setValueAtTime: ramp, linearRampToValueAtTime: ramp, exponentialRampToValueAtTime: ramp }, connect: (d: unknown) => d };
    }
  }
  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith("manifest.json")) return { ok: true, json: async () => ({ clips }) };
    return { ok: true, arrayBuffer: async () => ({ file: url.split("/").pop() }) };
  });
  return { Ctx, fetchMock, started, startTimes, tones };
}

it("spielt Bausteine als Trainer-Stimme nacheinander, ohne Gerätestimme", async () => {
  const { s, spoken } = fakeSynth(false);
  const { Ctx, fetchMock, started } = fakeAudio({ Geschafft: "a.mp3", "30 Sekunden Pause": "b.mp3", Ausfallschritt: "c.mp3" });
  vi.stubGlobal("window", { speechSynthesis: s, AudioContext: Ctx });
  vi.stubGlobal("fetch", fetchMock);
  const { say, unlockVoice } = await import("./voice");
  unlockVoice();
  say(["Geschafft.", "30 Sekunden Pause.", "Ausfallschritt."]);
  await vi.waitFor(() => expect(started).toEqual(["a.mp3", "b.mp3", "c.mp3"]));
  expect(spoken.filter((t) => t !== ".")).toEqual([]);
});

it("fehlt ein Schnipsel, sagt die Gerätestimme den ganzen Satz", async () => {
  const { s, spoken } = fakeSynth(false);
  const { Ctx, fetchMock, started } = fakeAudio({ Geschafft: "a.mp3" });
  vi.stubGlobal("window", { speechSynthesis: s, AudioContext: Ctx });
  vi.stubGlobal("fetch", fetchMock);
  const { say, unlockVoice } = await import("./voice");
  unlockVoice();
  say(["Geschafft.", "31 Sekunden Pause."]);
  await vi.waitFor(() => expect(spoken).toContain("Geschafft. 31 Sekunden Pause."));
  expect(started).toEqual([]);
});

it("Signaltöne: Start steigt, Ende fällt, Seitenwechsel doppelt; eine Ansage wartet, bis der Ton verklungen ist", async () => {
  const { s } = fakeSynth(false);
  const { Ctx, fetchMock, started, startTimes, tones } = fakeAudio({ Geschafft: "a.mp3" });
  vi.stubGlobal("window", { speechSynthesis: s, AudioContext: Ctx });
  vi.stubGlobal("fetch", fetchMock);
  const { say, unlockVoice, voiceBusy } = await import("./voice");
  const { signal } = await import("./signals");
  unlockVoice();
  signal("tick");
  expect(tones.map(([hz]) => hz)).toEqual([660]);
  tones.length = 0;
  signal("start");
  expect(tones.map(([hz]) => hz)).toEqual([660, 990]);
  tones.length = 0;
  signal("seite");
  expect(tones.map(([hz]) => hz)).toEqual([880, 880]);
  tones.length = 0;
  signal("ende");
  expect(tones.map(([hz]) => hz)).toEqual([990, 660]);
  expect(voiceBusy()).toBe(false);
  say("Geschafft.");
  expect(voiceBusy()).toBe(true);
  await vi.waitFor(() => expect(started).toEqual(["a.mp3"]));
  expect(startTimes[0]).toBeGreaterThan(tones[1]![1] + 0.5); // erst nach dem Endton
});

it("Trainerin: lädt das Frauen-Paket; fehlt es, spricht die Gerätestimme", async () => {
  const { s, spoken } = fakeSynth(false);
  const { Ctx, started } = fakeAudio({ Los: "m.mp3" });
  const urls: string[] = [];
  vi.stubGlobal("window", { speechSynthesis: s, AudioContext: Ctx });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    return url.includes("/voice/w/") ? { ok: false } : { ok: true, json: async () => ({ clips: { "Los!": "m.mp3" } }) };
  }));
  const { say, setVoicePack, unlockVoice } = await import("./voice");
  setVoicePack("w");
  unlockVoice();
  say("Los!");
  await vi.waitFor(() => expect(spoken).toContain("Los!"));
  expect(urls.some((u) => u.endsWith("/voice/w/manifest.json"))).toBe(true);
  expect(started).toEqual([]);
});
