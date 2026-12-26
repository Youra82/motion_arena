import { describe, expect, it } from "vitest";
import { extractSquatFeatures, seededRng, synthPose, type SynthOptions } from "@motion-arena/pose-engine";
import { BodyCheck, evaluateCheck, isCheckData, type CheckData, type CheckView } from "../src/index.js";

type Pose = Partial<SynthOptions> | null;
/** Führt den Check mit einer Person durch, die auf die Anweisungen reagiert (`act`: Haltung je Test/Phase). */
function run(act: (v: CheckView, ms: number) => Pose, maxS = 600) {
  const c = new BodyCheck();
  const rng = seededRng(7);
  const signals: string[] = [];
  const seen: string[] = [];
  let since = 0;
  let key = "";
  let t = 0;
  for (; t < maxS * 1000 && !c.result; t += 33) {
    const v = c.view;
    const k = `${v.test}:${v.phase}`;
    if (k !== key) {
      key = k;
      since = t;
      seen.push(k);
    }
    const o = act(v, t - since);
    const p = o ? synthPose({ kneeFlexDeg: 0, view: "front", arms: "down", noise: 0.0015, rng, ...o }) : { landmarks: null, worldLandmarks: null };
    const frame = { t, aspect: 9 / 16, ...p };
    c.update(frame, extractSquatFeatures(frame));
    signals.push(...c.takeSignals());
  }
  return { data: c.result, signals, seen, ms: t };
}

const squatFlex = (ms: number, cycle: number) => 95 * (0.5 - 0.5 * Math.cos((ms / cycle) * 2 * Math.PI));
const good = (v: CheckView, ms: number): Pose => {
  switch (v.test) {
    case "side":
      return { view: "side" };
    case "arms":
      return { arms: 172 };
    case "legs":
      return { kneeFlexDeg: v.phase === "measure" ? squatFlex(ms, 1500) : 0 };
    case "balance1":
      return { liftLeftKneeDeg: 70 };
    default:
      return {};
  }
};

describe("Körper-Check – Ablauf", () => {
  it("führt durch alle Tests und misst eine fitte Person", () => {
    // zweiter Einbeinstand: das andere Bein (gespiegelte Person)
    const c = new BodyCheck();
    const rng = seededRng(3);
    let since = 0;
    let key = "";
    let t = 0;
    for (; t < 400_000 && !c.result; t += 33) {
      const v = c.view;
      if (`${v.test}:${v.phase}` !== key) {
        key = `${v.test}:${v.phase}`;
        since = t;
      }
      const pose = synthPose({ kneeFlexDeg: 0, view: "front", arms: "down", noise: 0.0015, rng, ...(v.test === "balance2" ? { liftLeftKneeDeg: 70 } : good(v, t - since)) });
      if (v.test === "balance2") swapSides(pose);
      const frame = { t, aspect: 9 / 16, ...pose };
      c.update(frame, extractSquatFeatures(frame));
    }
    const d = c.result!;
    expect(d).not.toBeNull();
    expect(Math.abs(d.shoulderTilt!)).toBeLessThan(1.5);
    expect(d.headForward!).toBeLessThan(10);
    expect(d.armLeft!).toBeGreaterThan(160);
    expect(d.squats!).toBeGreaterThanOrEqual(18);
    expect(d.squats!).toBeLessThanOrEqual(20);
    expect(d.kneesIn).toBe(false);
    expect(d.balanceLeft).toBe(30);
    expect(d.balanceRight).toBe(30);
    expect(isCheckData(d)).toBe(true);
    expect(evaluateCheck(d, "u40", "keine").level!).toBeGreaterThanOrEqual(8);
  });

  it("Einbeinstand: Fuß setzt nach 6 s ab → zweiter Versuch, der bessere zählt; dasselbe Bein gilt nicht als andere Seite", () => {
    let tries = 0;
    let last = "";
    const { data, seen } = run((v, ms) => {
      if (v.test !== "balance1" && v.test !== "balance2") return good(v, ms);
      const k = `${v.test}:${v.phase}`;
      if (k !== last && k === "balance1:measure") tries++;
      last = k;
      if (v.test === "balance2") return { liftLeftKneeDeg: 70 };
      if (v.phase === "measure") return { liftLeftKneeDeg: ms < (tries === 1 ? 6000 : 9000) ? 70 : 0 };
      return { liftLeftKneeDeg: ms > 1500 ? 70 : 0 };
    });
    expect(tries).toBe(2);
    expect(data!.balanceRight!).toBeGreaterThan(8.3);
    expect(data!.balanceRight!).toBeLessThan(9.8);
    expect(data!.balanceLeft).toBeNull(); // nie auf dem linken Bein gestanden
    expect(seen).not.toContain("balance2:measure");
  });

  it("lockeres Stehen (Knie laut Kamera nur rund 140°) reicht; in der Hocke sagt er, was fehlt", () => {
    expect(run(() => ({ kneeFlexDeg: 38 }), 20).seen).toContain("front:measure");
    const captions = new Set<string>();
    const squatting = run((v) => (captions.add(v.caption), { kneeFlexDeg: 85 }), 12);
    expect(squatting.seen).toEqual(["front:position"]);
    expect(captions).toContain("Aufrecht hinstellen, Beine strecken");
  });

  it("ohne Person passiert nichts – auch nach langer Zeit; Auslassen lässt den Wert leer", () => {
    expect(run(() => null, 120).seen).toEqual(["front:position"]);
    const c = new BodyCheck();
    for (let i = 0; i < 6; i++) c.skip();
    expect(Object.values(c.result!).every((v) => v === null)).toBe(true);
    expect(evaluateCheck(c.result!, "u40", "keine")).toMatchObject({ total: null, level: null, focus: [] });
  });

  it("Töne: je Test Start und Ende", () => {
    const { signals } = run(good, 60);
    expect(signals.filter((s) => s === "start").length).toBeGreaterThanOrEqual(4);
  });
});

/** Linke und rechte Körperseite tauschen (Person spiegeln). */
function swapSides(p: ReturnType<typeof synthPose>) {
  for (const l of [p.landmarks, p.worldLandmarks]) {
    if (!l) continue;
    for (let i = 7; i < 33; i += 2) [l[i], l[i + 1]] = [l[i + 1]!, l[i]!];
    for (const q of l) q.x = l === p.landmarks ? 1 - q.x : -q.x;
  }
}

const base: CheckData = {
  shoulderTilt: 1, hipTilt: 0.5, headForward: 12, trunkLean: 3, armLeft: 168, armRight: 166, squats: 14, squatDepth: 0.9, squatDiff: 4, kneesIn: false, balanceLeft: 25, balanceRight: 28,
};
describe("Körper-Check – Auswertung", () => {
  it("mehr Leistung → höhere Stufe, Beschwerden → vorsichtiger, Alter wird berücksichtigt", () => {
    const lvl = (p: Partial<CheckData>, age: "u40" | "40-59" | "60+" = "u40", pain: "keine" | "knie" = "keine") => evaluateCheck({ ...base, ...p }, age, pain).level!;
    expect(lvl({ squats: 25 })).toBeGreaterThan(lvl({ squats: 8 }));
    expect(lvl({}, "60+")).toBeGreaterThan(lvl({}, "u40"));
    expect(lvl({}, "u40", "knie")).toBeLessThan(lvl({}));
    expect(lvl({ squats: 24, balanceLeft: 2, balanceRight: 3 })).toBeLessThanOrEqual(4);
    for (const squats of [0, 10, 60]) for (const b of [0, 30]) expect(lvl({ squats, balanceLeft: b, balanceRight: b })).toBeGreaterThanOrEqual(1);
  });
  it("ohne Beintest keine Empfehlung; schwächster Bereich zuerst", () => {
    expect(evaluateCheck({ ...base, squats: null }, "u40", "keine").level).toBeNull();
    expect(evaluateCheck({ ...base, armLeft: 110, balanceLeft: 14, balanceRight: 16 }, "u40", "keine").focus[0]).toBe("schultern");
  });
  it("weist kaputte gespeicherte Werte ab", () => {
    expect(isCheckData({ ...base, squats: "viele" })).toBe(false);
    expect(isCheckData({ ...base, balanceLeft: 99 })).toBe(false);
    expect(isCheckData({})).toBe(false);
  });
});
