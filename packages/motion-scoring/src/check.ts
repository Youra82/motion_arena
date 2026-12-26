import {
  Calibrator,
  DEFAULT_CALIBRATION,
  DEFAULT_QUALITY,
  angleDeg,
  clamp,
  dist,
  isReliable,
  median,
  mid,
  toSquare,
  type SquatFeatures,
  type Vec,
} from "@motion-arena/pose-engine";
import { LM, type Landmark, type PoseFrame } from "@motion-arena/shared";
import { SquatCounter } from "./squat.js";

/**
 * Körper-Check: sechs kurze Bewegungstests, wie sie Physiotherapie und Sportmedizin zur Einschätzung nutzen – Haltung
 * von vorn und von der Seite, Schulterbeweglichkeit, Beinkraft (Kniebeugen in 30 s) und Einbeinstand links/rechts.
 * Reine Logik ohne Oberfläche: bekommt Bild für Bild die Körperpunkte und führt selbst durch die Tests (niemand muss
 * zum Handy laufen). Gespeichert werden nur Messwerte; Bewertung und Empfehlung rechnet `evaluateCheck` daraus.
 */
export type CheckTestId = "front" | "side" | "arms" | "legs" | "balance1" | "balance2";
export const CHECK_TESTS: readonly CheckTestId[] = ["front", "side", "arms", "legs", "balance1", "balance2"];

export type AgeGroup = "u40" | "40-59" | "60+";
export type CheckPain = "keine" | "knie" | "ruecken" | "schultern";

/** Messwerte eines Checks; null = nicht sicher messbar (wird nie geraten). */
export interface CheckData {
  /** Neigung in Grad, positiv = links höher. */
  shoulderTilt: number | null;
  hipTilt: number | null;
  /** Kopf vor der Schulter (Seitenansicht): Winkel Schulter→Ohr zur Senkrechten, 0 = genau darüber. */
  headForward: number | null;
  /** Rumpfneigung in der Seitenansicht (Grad). */
  trunkLean: number | null;
  /** Arme nach oben: Winkel Hüfte–Schulter–Ellbogen, 180 = senkrecht über Kopf. */
  armLeft: number | null;
  armRight: number | null;
  /** Kniebeugen in 30 s (gezählt ab ausreichender Tiefe), mittlere Tiefe (1 ≈ Oberschenkel waagerecht). */
  squats: number | null;
  squatDepth: number | null;
  /** Links/Rechts-Unterschied der Knie (Grad) und ob die Knie nach innen knicken. */
  squatDiff: number | null;
  kneesIn: boolean | null;
  /** Einbeinstand auf dem linken/rechten Bein in Sekunden (höchstens 30). */
  balanceLeft: number | null;
  balanceRight: number | null;
}

const EMPTY: CheckData = {
  shoulderTilt: null, hipTilt: null, headForward: null, trunkLean: null, armLeft: null, armRight: null,
  squats: null, squatDepth: null, squatDiff: null, kneesIn: null, balanceLeft: null, balanceRight: null,
};

export const SQUAT_SECONDS = 30;
export const BALANCE_SECONDS = 30;

export interface CheckView {
  test: CheckTestId;
  /** 0-basiert */
  index: number;
  phase: "position" | "ready" | "measure" | "done";
  title: string;
  caption: string;
  /** Restsekunden bzw. gehaltene Sekunden; leer = keine Zahl. */
  big: string;
  unit: string;
}

export type CheckSignal = "tick" | "start" | "ende";

const TEXT: Record<CheckTestId, { title: string; caption: string; measuring: string }> = {
  front: { title: "Haltung von vorn", caption: "Aufrecht hinstellen, Arme locker hängen lassen, zur Kamera schauen", measuring: "Ruhig stehen bleiben" },
  side: { title: "Haltung von der Seite", caption: "Zur Seite drehen – eine Schulter zeigt zur Kamera", measuring: "Ruhig stehen, geradeaus schauen" },
  arms: { title: "Schultern", caption: "Wieder zur Kamera drehen und beide Arme so weit wie möglich nach oben strecken", measuring: "Noch höher strecken und halten" },
  legs: { title: "Beinkraft", caption: "Zur Kamera, aufrecht und ruhig stehen. Danach 30 Sekunden Kniebeugen", measuring: "So viele saubere Kniebeugen wie möglich" },
  balance1: { title: "Gleichgewicht", caption: "Auf ein Bein stellen, das andere Knie anheben", measuring: "Halten – der Fuß bleibt oben" },
  balance2: { title: "Gleichgewicht, andere Seite", caption: "Jetzt auf das andere Bein stellen", measuring: "Halten – der Fuß bleibt oben" },
};

/** So lange wird die Anweisung mindestens gezeigt, bevor ein Test von selbst beginnt (ms). */
const INTRO_MS = 3000;
const HOLD_MS = 1000;
const POSTURE_MS = 5000;
const ARMS_MS = 4000;
const READY_MS = 5000;
const DONE_MS = 1800;
/** Locker stehende Beine misst die Kamera oft nur mit rund 140° (gemessen) – erst darunter gilt es als gebeugt. */
const RELAXED_KNEE = 125;
/** Klappt die Ausgangsposition so lange nicht (Person im Bild), geht es ohne Messwert weiter. */
const GIVE_UP_MS = 45_000;
/** Größte Zeitspanne, die ein einzelnes Bild zählen darf (Aussetzer zählen nicht als Messzeit). */
const MAX_DT = 250;
const LIFT_ON = 0.12;
const LIFT_OFF = 0.06;
const DOWN_MS = 250;
/** Unter dieser Haltezeit gibt es einen zweiten Versuch – der bessere zählt. */
const RETRY_BELOW_S = 20;

const LEFT_RIGHT = [
  [LM.LEFT_SHOULDER, LM.LEFT_ELBOW, LM.LEFT_HIP],
  [LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW, LM.RIGHT_HIP],
] as const;

/** Neigung der Linie linker→rechter Punkt; positiv = links höher. */
function tilt(l: Vec, r: Vec): number {
  return (Math.atan2(r.y - l.y, Math.abs(l.x - r.x)) * 180) / Math.PI;
}

/** Obere Lage der Werte (75 %-Punkt): der gehaltene Höchstwert ohne einzelne Ausreißer. */
function upper(values: number[]): number | null {
  if (values.length < 5) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) * 0.75)]!;
}
const med = (v: number[], min = 5): number | null => (v.length >= min ? median(v) : null);

export class BodyCheck {
  private readonly data: CheckData = { ...EMPTY };
  private index = 0;
  private phase: CheckView["phase"] = "position";
  private lastT: number | null = null;
  /** Zeit in dieser Phase, Zeit in gültiger Ausgangsposition, reine Messzeit (ms). */
  private phaseMs = 0;
  private holdMs = 0;
  private measuredMs = 0;
  private triedMs = 0;
  private hint: string | null = null;
  private note: string | null = null;
  private samples: Record<string, number[]> = {};
  private calibrator = new Calibrator({ ...DEFAULT_CALIBRATION, minStandingKneeAngle: 135 });
  private counter: SquatCounter | null = null;
  private repDepths: number[] = [];
  private repDiffs: number[] = [];
  private stand: "left" | "right" | null = null;
  /** Zweiter Versuch: muss auf demselben Bein sein (sonst landete der Wert beim falschen Bein). */
  private sameLeg: "left" | "right" | null = null;
  private firstStand: "left" | "right" | null = null;
  private standX = 0;
  private downMs = 0;
  private lostMs = 0;
  private attempt = 1;
  private best: number | null = null;
  private needBothFeet = false;
  private lastSecond = -1;
  private signals: CheckSignal[] = [];
  private gaveUp = false;
  private finished = false;

  get result(): CheckData | null {
    return this.finished ? { ...this.data } : null;
  }

  /** Signaltöne seit dem letzten Abruf. */
  takeSignals(): CheckSignal[] {
    const s = this.signals;
    this.signals = [];
    return s;
  }

  /** Aktuellen Test auslassen (bleibt „nicht gemessen“). */
  skip(): void {
    if (!this.finished) this.next();
  }

  get view(): CheckView {
    const test = CHECK_TESTS[Math.min(this.index, CHECK_TESTS.length - 1)]!;
    const t = TEXT[test];
    const base = { test, index: Math.min(this.index, CHECK_TESTS.length - 1), phase: this.phase, title: t.title };
    const left = (total: number, ms: number) => String(Math.max(0, Math.ceil((total - ms) / 1000)));
    switch (this.phase) {
      case "position":
        return { ...base, caption: this.hint ?? this.note ?? t.caption, big: "", unit: "" };
      case "ready":
        return { ...base, caption: "Gleich geht’s los: 30 Sekunden Kniebeugen", big: left(READY_MS, this.phaseMs), unit: "s" };
      case "measure": {
        const caption = this.hint ?? t.measuring;
        if (test === "legs") return { ...base, caption: this.hint ?? `${this.counter?.repCount ?? 0} geschafft – weiter so`, big: left(SQUAT_SECONDS * 1000, this.measuredMs), unit: "s" };
        if (test === "balance1" || test === "balance2") return { ...base, caption, big: String(Math.floor(this.measuredMs / 1000)), unit: "s" };
        return { ...base, caption, big: left(test === "arms" ? ARMS_MS : POSTURE_MS, this.measuredMs), unit: "s" };
      }
      default:
        return { ...base, caption: this.gaveUp ? "Hier geht es ohne Messwert weiter" : "Geschafft", big: this.gaveUp ? "" : "✓", unit: "" };
    }
  }

  update(frame: PoseFrame, f: SquatFeatures): void {
    if (this.finished || !Number.isFinite(frame.t)) return;
    const raw = this.lastT === null ? 0 : frame.t - this.lastT;
    this.lastT = frame.t;
    if (raw < 0) return;
    const dt = Math.min(raw, MAX_DT);
    this.phaseMs += dt;
    if (this.phase === "done") {
      if (this.phaseMs >= DONE_MS) this.next();
      return;
    }
    const ok = f.quality.status === "ok" && !!frame.landmarks;
    const lms = frame.landmarks;
    if (this.phase === "position") this.position(frame, f, ok ? lms : null, dt);
    else if (this.phase === "ready") {
      if (!ok) return this.restart(); // aus dem Bild gegangen: noch einmal hinstellen
      this.countdownTicks(READY_MS - this.phaseMs, 3);
      if (this.phaseMs >= READY_MS) this.startMeasure();
    } else this.measure(frame, f, ok ? lms : null, dt);
  }

  private get test(): CheckTestId {
    return CHECK_TESTS[this.index]!;
  }

  private setPhase(phase: CheckView["phase"]): void {
    this.phase = phase;
    this.phaseMs = 0;
    this.lastSecond = -1;
    this.hint = null;
  }

  private restart(): void {
    this.setPhase("position");
    this.holdMs = 0;
    this.calibrator.reset();
    this.phaseMs = INTRO_MS; // die Anweisung ist schon bekannt
  }

  private startMeasure(): void {
    this.setPhase("measure");
    this.measuredMs = 0;
    this.downMs = 0;
    this.lostMs = 0;
    this.samples = {};
    this.signals.push("start");
  }

  private finishTest(): void {
    this.signals.push("ende");
    this.setPhase("done");
  }

  private next(): void {
    this.index++;
    this.setPhase("position");
    this.holdMs = 0;
    this.triedMs = 0;
    this.note = null;
    this.attempt = 1;
    this.best = null;
    this.gaveUp = false;
    this.needBothFeet = false;
    this.sameLeg = null;
    this.calibrator.reset();
    if (this.index >= CHECK_TESTS.length) this.finished = true;
  }

  private push(key: string, v: number | null): void {
    if (v !== null && Number.isFinite(v)) (this.samples[key] ??= []).push(v);
  }

  private countdownTicks(leftMs: number, from: number): void {
    const s = Math.ceil(leftMs / 1000);
    if (s !== this.lastSecond && s >= 1 && s <= from) this.signals.push("tick");
    this.lastSecond = s;
  }

  /** Winkel des Oberarms zum Rumpf je Seite; null, wenn der Arm zur Kamera zeigt oder nicht sicher erkannt ist. */
  private armAngles(lms: Landmark[], aspect: number): [number | null, number | null] {
    return LEFT_RIGHT.map(([s, e, h]) => {
      if (![s, e, h].every((i) => isReliable(lms[i], DEFAULT_QUALITY))) return null;
      const [ps, pe, ph] = [s, e, h].map((i) => toSquare(lms[i]!, aspect)) as [Vec, Vec, Vec];
      if (dist(ps, pe) < 0.25 * dist(ps, ph)) return null;
      return angleDeg(ph, ps, pe);
    }) as [number | null, number | null];
  }

  /** Einbeinstand: welcher Fuß steht und wie hoch der andere ist (Anteil der Beinlänge). */
  private feet(lms: Landmark[]): { stand: "left" | "right"; lift: number; x: number } | null {
    const [la, ra] = [lms[LM.LEFT_ANKLE]!, lms[LM.RIGHT_ANKLE]!];
    if (![la.y, ra.y, la.x, ra.x].every(Number.isFinite)) return null;
    const stand = la.y >= ra.y ? "left" : "right";
    const foot = stand === "left" ? la : ra;
    const hip = lms[stand === "left" ? LM.LEFT_HIP : LM.RIGHT_HIP]!;
    const leg = foot.y - hip.y;
    if (!(leg > 0.08)) return null;
    return { stand, lift: Math.abs(la.y - ra.y) / leg, x: foot.x / leg };
  }

  private position(frame: PoseFrame, f: SquatFeatures, lms: Landmark[] | null, dt: number): void {
    // Zeit zum Aufgeben läuft nur, wenn jemand da ist – das Handy darf in Ruhe aufgestellt werden
    if (f.quality.status !== "no-person" && this.index > 0) this.triedMs += dt;
    if (this.triedMs > GIVE_UP_MS) {
      this.gaveUp = this.best === null; // ein erster Einbeinstand zählt trotzdem
      return this.finishTest();
    }
    if (!lms) {
      this.holdMs = 0;
      this.calibrator.reset();
      this.hint =
        f.quality.status === "no-person" ? "Stell dich mit dem ganzen Körper ins Bild"
          : f.quality.status === "partial" ? `Noch nicht im Bild: ${f.quality.missing.join(", ")}` : "Unsicher erkannt – mehr Licht oder etwas Abstand";
      return;
    }
    this.hint = null;
    if (this.phaseMs < INTRO_MS) return;
    const w = f.shoulderWidthRatio;
    const front = w !== null && w >= 0.5;
    const upright = f.kneeAngle === null || f.kneeAngle >= RELAXED_KNEE;
    // Nach ein paar Sekunden sagen, was noch fehlt, statt stumm zu warten
    const late = this.phaseMs > INTRO_MS + 2500;
    const missing = !front ? "Mehr zur Kamera drehen" : !upright ? "Aufrecht hinstellen, Beine strecken" : null;
    let good = false;
    switch (this.test) {
      case "front":
        good = front && upright && [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP].every((i) => isReliable(lms[i]));
        if (!good && late) this.hint = missing;
        break;
      case "side":
        good = w !== null && w <= 0.4 && upright;
        if (!good && late) this.hint = w !== null && w > 0.4 ? "Noch weiter zur Seite drehen" : "Aufrecht hinstellen, Beine strecken";
        break;
      case "arms": {
        const [l, r] = this.armAngles(lms, frame.aspect);
        good = front && Math.max(l ?? 0, r ?? 0) >= 80;
        if (!good && late && !front) this.hint = missing;
        break;
      }
      case "legs": {
        if (!front) {
          this.calibrator.reset();
          if (late) this.hint = missing;
          break;
        }
        const p = this.calibrator.update(f);
        if (p.result) {
          this.counter = new SquatCounter(p.result);
          this.repDepths = [];
          this.repDiffs = [];
          this.setPhase("ready");
        } else if (late) this.hint = p.message;
        return;
      }
      default: {
        const feet = this.feet(lms);
        if (!feet) break;
        if (this.needBothFeet) {
          if (feet.lift < LIFT_OFF) this.needBothFeet = false;
          break;
        }
        const lifted = feet.lift >= LIFT_ON;
        const done = lifted && this.test === "balance2" && feet.stand === this.firstStand;
        const other = lifted && this.sameLeg !== null && feet.stand !== this.sameLeg;
        const wrong = done || other;
        if (wrong) this.hint = done ? "Das war schon dran – bitte auf das andere Bein stellen" : "Bitte noch einmal auf dasselbe Bein wie eben stellen";
        good = lifted && !wrong;
        this.stand = feet.stand;
        this.standX = feet.x;
      }
    }
    // Einbeinstand beginnt fast sofort, sonst kurz ruhig in der Position
    this.holdMs = good ? this.holdMs + dt : 0;
    if (this.holdMs >= (this.test === "balance1" || this.test === "balance2" ? 300 : HOLD_MS)) this.startMeasure();
  }

  private measure(frame: PoseFrame, f: SquatFeatures, lms: Landmark[] | null, dt: number): void {
    const test = this.test;
    if (!lms) {
      this.hint = "Kurz nicht erkannt – bleib ganz im Bild";
      this.lostMs += dt;
      if (test === "legs") this.counter?.update(f);
      // zu lange weg: diesen Versuch neu beginnen (zählt nicht); geht es gar nicht, gibt es irgendwann keinen Messwert
      if (this.lostMs > (test === "legs" ? 5000 : 1000)) {
        this.triedMs += 10_000;
        this.needBothFeet = test === "balance1" || test === "balance2";
        this.restart();
      }
      return;
    }
    this.hint = null;
    this.lostMs = 0;
    this.measuredMs += dt;
    const sq = (i: number) => toSquare(lms[i]!, frame.aspect);

    if (test === "front") {
      const pair = (l: number, r: number) => (isReliable(lms[l]) && isReliable(lms[r]) ? tilt(sq(l), sq(r)) : null);
      this.push("shoulder", pair(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER));
      this.push("hip", pair(LM.LEFT_HIP, LM.RIGHT_HIP));
      if (this.measuredMs < POSTURE_MS) return;
      const s = med(this.samples.shoulder ?? []);
      const h = med(this.samples.hip ?? []);
      // Kippen beide gleich, steht das Handy schief – dieser Anteil gehört nicht zur Haltung
      const roll = s !== null && h !== null && s * h > 0 ? Math.sign(s) * Math.min(Math.abs(s), Math.abs(h)) : 0;
      this.data.shoulderTilt = s === null ? null : s - roll;
      this.data.hipTilt = h === null ? null : h - roll;
      return this.finishTest();
    }

    if (test === "side") {
      const ear = mid(sq(LM.LEFT_EAR), sq(LM.RIGHT_EAR));
      const sh = mid(sq(LM.LEFT_SHOULDER), sq(LM.RIGHT_SHOULDER));
      const look = Math.sign(sq(LM.NOSE).x - ear.x) || 1;
      if (isReliable(lms[LM.LEFT_EAR]) || isReliable(lms[LM.RIGHT_EAR])) this.push("head", (Math.atan2((ear.x - sh.x) * look, sh.y - ear.y) * 180) / Math.PI);
      this.push("lean", f.torsoLeanDeg);
      if (this.measuredMs < POSTURE_MS) return;
      const head = med(this.samples.head ?? []);
      this.data.headForward = head === null ? null : Math.max(0, head);
      this.data.trunkLean = med(this.samples.lean ?? []);
      return this.finishTest();
    }

    if (test === "arms") {
      const [l, r] = this.armAngles(lms, frame.aspect);
      this.push("l", l);
      this.push("r", r);
      if (this.measuredMs < ARMS_MS) return;
      this.data.armLeft = upper(this.samples.l ?? []);
      this.data.armRight = upper(this.samples.r ?? []);
      return this.finishTest();
    }

    if (test === "legs") {
      const u = this.counter!.update(f);
      for (const e of u.events) {
        if (e.type !== "rep") continue;
        this.repDepths.push(e.rep.maxDepth);
        if (e.rep.symmetryDiffDeg !== null) this.repDiffs.push(e.rep.symmetryDiffDeg);
      }
      const ankles = Math.abs(sq(LM.LEFT_ANKLE).x - sq(LM.RIGHT_ANKLE).x);
      // Füße (fast) geschlossen: das Verhältnis Knie/Füße sagt dann nichts
      if ((u.depth ?? 0) > 0.6 && ankles > 0.2 * (f.legLength ?? 1)) this.push("knees", Math.abs(sq(LM.LEFT_KNEE).x - sq(LM.RIGHT_KNEE).x) / ankles);
      this.countdownTicks(SQUAT_SECONDS * 1000 - this.measuredMs, 5);
      if (this.measuredMs < SQUAT_SECONDS * 1000) return;
      this.data.squats = this.counter!.repCount;
      this.data.squatDepth = med(this.repDepths, 1);
      this.data.squatDiff = med(this.repDiffs, 2);
      const k = med(this.samples.knees ?? []);
      this.data.kneesIn = k === null ? null : k < 0.75;
      return this.finishTest();
    }

    // Einbeinstand: endet, sobald der Fuß abgesetzt oder gehüpft wird
    const feet = this.feet(lms);
    const down = !feet || feet.lift < LIFT_OFF || feet.stand !== this.stand || Math.abs(feet.x - this.standX) > 0.3;
    this.downMs = down ? this.downMs + dt : 0;
    const full = this.measuredMs >= BALANCE_SECONDS * 1000;
    if (this.downMs < DOWN_MS && !full) return;
    const held = Math.min(BALANCE_SECONDS, Math.max(0, (this.measuredMs - this.downMs) / 1000));
    this.best = Math.max(this.best ?? 0, held);
    if (this.stand === "left") this.data.balanceLeft = this.best;
    else this.data.balanceRight = this.best;
    this.firstStand = test === "balance1" ? this.stand : this.firstStand;
    if (held < RETRY_BELOW_S && this.attempt === 1) {
      this.attempt = 2;
      this.sameLeg = this.stand;
      this.signals.push("ende");
      this.restart();
      this.needBothFeet = true;
      this.note = `${Math.floor(held)} s – noch ein Versuch auf demselben Bein, der bessere zählt`;
      return;
    }
    this.finishTest();
  }
}

/* ---------- Auswertung ---------- */

export type CheckArea = "haltung" | "schultern" | "beine" | "gleichgewicht";
export const CHECK_AREAS: readonly CheckArea[] = ["haltung", "schultern", "beine", "gleichgewicht"];

export interface CheckEvaluation {
  /** 0–100 je Bereich, null = nicht gemessen. */
  scores: Record<CheckArea, number | null>;
  total: number | null;
  /** Empfohlene Schwierigkeit 1–10 (5 = wie im Plan), null = zu wenig gemessen. */
  level: number | null;
  /** Bereiche, die am meisten bringen (schwächste zuerst). */
  focus: CheckArea[];
}

const line = (v: number, zero: number, full: number) => clamp(((v - zero) / (full - zero)) * 100, 0, 100);
const avg = (v: Array<number | null>): number | null => {
  const x = v.filter((n): n is number => n !== null);
  return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null;
};

/** Kniebeugen in 30 s für 0 bzw. 100 Punkte und Sekunden im Einbeinstand für 100 Punkte, je Altersgruppe. */
const NORM: Record<AgeGroup, { squatZero: number; squatFull: number; balanceFull: number }> = {
  u40: { squatZero: 4, squatFull: 24, balanceFull: 30 },
  "40-59": { squatZero: 3, squatFull: 20, balanceFull: 30 },
  "60+": { squatZero: 2, squatFull: 15, balanceFull: 20 },
};
const WEIGHT: Record<CheckArea, number> = { beine: 0.4, gleichgewicht: 0.25, schultern: 0.2, haltung: 0.15 };

export function evaluateCheck(d: CheckData, age: AgeGroup, pain: CheckPain): CheckEvaluation {
  const n = NORM[age];
  const tilts = [d.shoulderTilt, d.hipTilt].filter((v): v is number => v !== null).map(Math.abs);
  const front = tilts.length ? line(Math.max(...tilts), 9, 2) : null;
  const side = avg([d.headForward === null ? null : line(d.headForward, 45, 15), d.trunkLean === null ? null : line(d.trunkLean, 18, 5)]);
  const arms = [d.armLeft, d.armRight].filter((v): v is number => v !== null);
  const legs = d.squats === null ? null : line(d.squats, n.squatZero, n.squatFull) * (pain === "knie" || d.squatDepth === null ? 1 : 0.75 + 0.25 * clamp((d.squatDepth - 0.5) / 0.35, 0, 1));
  const holds = [d.balanceLeft, d.balanceRight].filter((v): v is number => v !== null);
  const scores: CheckEvaluation["scores"] = {
    haltung: avg([front, side]),
    // die steifere Seite zählt mehr
    schultern: arms.length ? line(0.7 * Math.min(...arms) + 0.3 * Math.max(...arms), 95, 165) : null,
    beine: legs,
    gleichgewicht: holds.length ? line(0.6 * Math.min(...holds) + 0.4 * Math.max(...holds), 0, n.balanceFull) : null,
  };
  for (const a of CHECK_AREAS) if (scores[a] !== null) scores[a] = Math.round(scores[a]!);
  const have = CHECK_AREAS.filter((a) => scores[a] !== null);
  const total = have.length ? Math.round(have.reduce((t, a) => t + WEIGHT[a] * scores[a]!, 0) / have.reduce((t, a) => t + WEIGHT[a], 0)) : null;
  let level: number | null = null;
  // Belastung richtet sich vor allem nach den Beinen; ohne sie (oder mit nur einem Bereich) keine Empfehlung
  if (total !== null && scores.beine !== null && have.length >= 2) {
    level = Math.round(2 + (total / 100) * 7) - (pain === "keine" ? 0 : 1);
    if (scores.beine < 25 || (scores.gleichgewicht ?? 100) < 25) level = Math.min(level, 4);
    level = clamp(level, 1, 10);
  }
  const focus = have.filter((a) => scores[a]! < 75).sort((a, b) => scores[a]! - scores[b]!);
  return { scores, total, level, focus };
}

const inRange = (v: unknown, lo: number, hi: number) => v === null || (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi);

/** Gespeicherte Messwerte prüfen (fremde/kaputte Daten verwerfen). */
export function isCheckData(v: unknown): v is CheckData {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return (
    ["shoulderTilt", "hipTilt", "headForward", "trunkLean"].every((k) => inRange(x[k], -180, 180)) &&
    ["armLeft", "armRight", "squatDiff"].every((k) => inRange(x[k], 0, 180)) &&
    inRange(x.squats, 0, 200) && inRange(x.squatDepth, 0, 3) &&
    ["balanceLeft", "balanceRight"].every((k) => inRange(x[k], 0, BALANCE_SECONDS)) &&
    (x.kneesIn === null || typeof x.kneesIn === "boolean")
  );
}
