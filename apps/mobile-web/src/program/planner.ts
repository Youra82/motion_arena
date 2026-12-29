/**
 * Programm-Planer: aus sechs Antworten ein mehrwöchiges Trainingsprogramm.
 *
 * Reine Funktionen (keine Zufälle, keine Uhrzeit) – dieselben Antworten ergeben immer dasselbe Programm, damit es
 * sich speichern, wiederherstellen und testen lässt. Eine Einheit wird erst beim Abrufen aus Woche, Phase und
 * Anpassung („zu schwer / zu leicht“) berechnet; gespeichert werden nur Antworten und Fortschritt.
 */
import { tr } from "../i18n";
import { EXERCISES, exerciseById, type Exercise, type Strain } from "./catalog";

export type Goal = "alltag" | "kraft" | "ausdauer" | "beweglich";
export type Level = "neu" | "manchmal" | "regel";
export type Focus = "beine" | "rumpf" | "oberkoerper" | "ganzkoerper";
export type Pain = "keine" | "knie" | "ruecken" | "schultern";
export type Weekday = "Mo" | "Di" | "Mi" | "Do" | "Fr" | "Sa" | "So";

export interface Answers {
  goal: Goal;
  level: Level;
  /** Trainingstage pro Woche (2–5). */
  days: 2 | 3 | 4 | 5;
  /** Minuten pro Einheit inkl. Aufwärmen. */
  minutes: 10 | 20 | 30 | 45;
  focus: Focus[];
  pain: Pain;
}

/** Ein Schritt einer Einheit. */
export interface Step {
  exerciseId: string;
  sets: number;
  /** Wiederholungen je Satz (bei measure "reps"). */
  reps?: number;
  /** Sekunden je Satz (bei measure "time"). */
  seconds?: number;
  /** Aufwärm-Block am Anfang einer Programm-Einheit: ein Satz, danach nur eine kurze Pause. */
  warmup?: true;
  /** Cool-down am Ende einer Programm-Einheit: auslaufen und dehnen, ebenfalls mit kurzen Pausen. */
  cooldown?: true;
}

export interface Session {
  /** Schwerpunkt dieser Einheit, z. B. „Beine & Po“. */
  title: string;
  steps: Step[];
  /** Geschätzte Dauer in Minuten (inkl. Aufwärmen und Pausen). */
  minutes: number;
}

export interface Plan {
  v: 1;
  answers: Answers;
  name: string;
  weeks: number;
  weekdays: Weekday[];
  /** Schwerpunkt je Trainingstag der Woche (gleiche Länge wie weekdays). */
  slots: SlotKind[];
}

export type SlotKind = Focus | "ausdauer" | "mobilitaet";

export const GOAL_LABEL: Record<Goal, string> = {
  alltag: tr("Fitter im Alltag"),
  kraft: tr("Kraft & Muskeln"),
  ausdauer: tr("Abnehmen & Ausdauer"),
  beweglich: tr("Beweglich & schmerzfrei"),
};
export const LEVEL_LABEL: Record<Level, string> = { neu: tr("Neu dabei"), manchmal: tr("Ab und zu aktiv"), regel: tr("Regelmäßig aktiv") };
export const FOCUS_LABEL: Record<Focus, string> = { beine: tr("Beine & Po"), rumpf: tr("Rumpf & Bauch"), oberkoerper: tr("Oberkörper & Arme"), ganzkoerper: tr("Ganzkörper") };
export const PAIN_LABEL: Record<Pain, string> = { keine: tr("Keine"), knie: tr("Knie"), ruecken: tr("Rücken"), schultern: tr("Schultern") };
/** Titel der Einheiten – deutsch, weil sie mit dem laufenden Training gespeichert werden; übersetzt wird bei der Anzeige. */
export const SLOT_LABEL: Record<SlotKind, string> = { beine: "Beine & Po", rumpf: "Rumpf & Bauch", oberkoerper: "Oberkörper & Arme", ganzkoerper: "Ganzkörper", ausdauer: "Puls & Ausdauer", mobilitaet: "Beweglichkeit" };
export const SLOT_SHORT: Record<SlotKind, string> = { beine: tr("Beine"), rumpf: tr("Rumpf"), oberkoerper: tr("Arme"), ganzkoerper: tr("Ganz"), ausdauer: tr("Puls"), mobilitaet: tr("Mobil") };

const PLAN_NAME: Record<Goal, string> = { alltag: tr("Alltags-Fit"), kraft: tr("Kraft-Aufbau"), ausdauer: tr("Puls & Power"), beweglich: tr("Beweglich & frei") };

export const WEEKDAYS_BY_DAYS: Record<Answers["days"], Weekday[]> = {
  2: ["Mo", "Do"],
  3: ["Mo", "Mi", "Fr"],
  4: ["Mo", "Di", "Do", "Fr"],
  5: ["Mo", "Di", "Mi", "Fr", "Sa"],
};
export const ALL_WEEKDAYS: Weekday[] = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** Übungsauswahl je Schwerpunkt, wichtigste zuerst. */
const POOL: Record<SlotKind, string[]> = {
  beine: ["squat", "glute-bridge", "lunge", "side-leg-raise", "half-squat", "donkey-kick", "reverse-lunge", "fire-hydrant"],
  rumpf: ["plank", "dead-bug", "bird-dog", "side-plank", "superman", "standing-crunch", "heel-touch"],
  oberkoerper: ["knee-pushup", "plank", "arm-circles", "side-plank", "bird-dog"],
  ganzkoerper: ["squat", "knee-pushup", "plank", "glute-bridge", "jumping-jack", "dead-bug"],
  ausdauer: ["jumping-jack", "high-knees", "burpee-light", "squat", "step-jack", "shadow-boxing", "butt-kicks"],
  mobilitaet: ["cat-cow", "hip-circles", "shoulder-circles", "bird-dog", "child-pose", "cobra", "hip-flexor", "forward-fold"],
};

/** Fordernde Übungen – kommen nur bei „Regelmäßig aktiv“ zur Auswahl dazu. */
const POOL_PLUS: Record<SlotKind, string[]> = {
  beine: ["jump-squat", "calf-raise", "jump-lunge", "prisoner-squat", "table-bridge", "sumo-squat", "lateral-lunge", "single-leg-bridge", "standing-scale"],
  rumpf: ["leg-raise", "russian-twist", "bicycle-crunch", "sit-up", "side-plank-arm", "crunch", "hollow-hold", "air-bike", "reverse-crunch", "flutter-kicks", "scissor-legs", "v-up"],
  oberkoerper: ["pushup", "shoulder-tap", "wide-pushup", "close-pushup", "pike-pushup", "inchworm"],
  ganzkoerper: ["burpee", "pushup", "leg-raise"],
  ausdauer: ["burpee", "jump-squat", "plank-jack"],
  mobilitaet: ["down-dog", "greatest-stretch"],
};

/** Ersatz, wenn eine Übung wegen Beschwerden entfällt. */
const SWAP: Record<string, string[]> = {
  squat: ["half-squat", "glute-bridge"],
  lunge: ["side-leg-raise", "glute-bridge"],
  plank: ["dead-bug", "bird-dog"],
  "side-plank": ["bird-dog", "dead-bug"],
  "knee-pushup": ["bird-dog", "arm-circles"],
  pushup: ["knee-pushup", "bird-dog"],
  "jump-squat": ["squat", "half-squat"],
  "prisoner-squat": ["half-squat", "glute-bridge"],
  "table-bridge": ["glute-bridge"],
  "side-plank-arm": ["bird-dog", "dead-bug"],
  "down-dog": ["cat-cow"],
  "jump-lunge": ["side-leg-raise", "glute-bridge"],
  "sit-up": ["dead-bug", "bird-dog"],
  "bicycle-crunch": ["dead-bug", "bird-dog"],
  "russian-twist": ["dead-bug", "bird-dog"],
  "leg-raise": ["dead-bug", "bird-dog"],
  "jumping-jack": ["step-jack", "high-knees"],
  "burpee-light": ["step-jack", "high-knees"],
  burpee: ["step-jack", "high-knees"],
  "reverse-lunge": ["donkey-kick", "side-leg-raise"],
  "lateral-lunge": ["side-leg-raise", "fire-hydrant"],
  "sumo-squat": ["half-squat", "glute-bridge"],
  superman: ["bird-dog", "dead-bug"],
  crunch: ["dead-bug", "standing-crunch"],
  "heel-touch": ["standing-crunch", "dead-bug"],
  "hollow-hold": ["dead-bug", "standing-crunch"],
  "air-bike": ["dead-bug", "standing-crunch"],
  "reverse-crunch": ["dead-bug", "standing-crunch"],
  "flutter-kicks": ["dead-bug", "standing-crunch"],
  "scissor-legs": ["dead-bug", "standing-crunch"],
  "v-up": ["dead-bug", "standing-crunch"],
  "shoulder-tap": ["bird-dog", "dead-bug"],
  "close-pushup": ["knee-pushup", "bird-dog"],
  "wide-pushup": ["knee-pushup", "bird-dog"],
  "pike-pushup": ["bird-dog", "arm-circles"],
  inchworm: ["bird-dog", "arm-circles"],
  "butt-kicks": ["step-jack", "high-knees"],
  "plank-jack": ["step-jack", "high-knees"],
  "child-pose": ["cat-cow"],
  "hip-flexor": ["hip-circles", "cobra"],
  "greatest-stretch": ["cat-cow", "hip-circles"],
  "forward-fold": ["cat-cow", "child-pose"],
};

const PAIN_STRAIN: Record<Exclude<Pain, "keine">, keyof Strain> = { knie: "knee", ruecken: "back", schultern: "shoulder" };

/** Darf diese Übung bei den angegebenen Beschwerden in den Plan? */
export function allowed(e: Exercise, pain: Pain): boolean {
  if (pain === "keine") return true;
  if (e.strain[PAIN_STRAIN[pain]]) return false;
  // Bei Knieproblemen auch keine Sprünge
  if (pain === "knie" && e.strain.jump) return false;
  return true;
}

/** Übung oder ihr Ersatz bei Beschwerden; null, wenn nichts Passendes übrig bleibt. */
export function resolveExercise(id: string, pain: Pain): string | null {
  const e = exerciseById(id);
  if (e && allowed(e, pain)) return id;
  for (const alt of SWAP[id] ?? []) {
    const a = exerciseById(alt);
    if (a && allowed(a, pain)) return alt;
  }
  return null;
}

export function createPlan(a: Answers): Plan {
  const weekdays = WEEKDAYS_BY_DAYS[a.days];
  const focus: SlotKind[] = a.focus.length ? [...a.focus] : ["ganzkoerper"];
  // Ziel bestimmt, was zusätzlich in die Woche kommt
  if (a.goal === "ausdauer") focus.push("ausdauer");
  if (a.goal === "beweglich") focus.push("mobilitaet");
  if (a.goal === "alltag" && !focus.includes("ganzkoerper") && a.days >= 4) focus.push("ganzkoerper");
  const slots = weekdays.map((_, i) => focus[i % focus.length]!);
  return { v: 1, answers: { ...a, focus: [...a.focus] }, name: PLAN_NAME[a.goal], weeks: a.level === "neu" ? 6 : 8, weekdays, slots };
}

/** Phase 0 = Grundlage, 1 = Aufbau, 2 = Steigerung. */
export function phaseOf(plan: Plan, week: number): 0 | 1 | 2 {
  const third = plan.weeks / 3;
  return week <= third ? 0 : week <= 2 * third ? 1 : 2;
}

export const PHASE_NAMES = [tr("Grundlage"), tr("Aufbau"), tr("Steigerung")] as const;

export function phaseRanges(plan: Plan): Array<{ name: string; from: number; to: number }> {
  const out: Array<{ name: string; from: number; to: number }> = [];
  for (let w = 1; w <= plan.weeks; w++) {
    const p = phaseOf(plan, w);
    if (out[p]) out[p].to = w;
    else out[p] = { name: PHASE_NAMES[p], from: w, to: w };
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Stufe 1 (sehr leicht) bis 10 (sehr schwer); 5 = Vorgabe des Plans. */
export const LEVEL_DEFAULT = 5;
export const LEVEL_MAX = 10;

/** Satz-/Zeitvorgabe für eine Übung in einer Woche und Stufe (1–10, 5 = Plan). */
export function dose(e: Exercise, a: Answers, phase: number, level: number = LEVEL_DEFAULT): Omit<Step, "exerciseId"> {
  const o = clamp(Math.round(level), 1, LEVEL_MAX) - LEVEL_DEFAULT; // −4 … +5
  const lvl = a.level === "neu" ? 0 : a.level === "manchmal" ? 1 : 2;
  const baseSets = (lvl === 0 ? 2 : 3) + (phase >= 1 && lvl === 0 ? 1 : 0);
  // Stufe 1–2: ein Satz weniger (nie unter zwei – ein einzelner Satz ist kaum ein Training); Stufe 8–10: einer mehr
  const sets = clamp(baseSets + (o <= -3 && baseSets > 2 ? -1 : 0) + (o >= 3 ? 1 : 0), 2, 5);
  if (e.measure === "time") {
    const base = a.goal === "ausdauer" ? 30 : a.goal === "beweglich" ? 40 : 20;
    return { sets, seconds: clamp(base + lvl * 10 + phase * 10 + o * 5, 10, 120) };
  }
  const base = a.goal === "kraft" ? 8 : 10;
  return { sets, reps: clamp(base + lvl * 2 + phase * 2 + o, 4, 25) };
}

/** Pause nach jedem Satz (Sekunden) – so rechnet der Plan und so lange wartet der automatische Ablauf. */
export const REST_SECONDS = 30;
/** Takt für Übungen ohne Kamera: eine Wiederholung alle 3 s. */
export const PACE_SECONDS = 3;

/** Geschätzte Sekunden eines Schritts: Ausführung (3 s je Wiederholung, einseitig mit Umstellen) plus Pause je Satz. */
export function stepSeconds(s: Step, rest = REST_SECONDS): number {
  const work = s.seconds ?? (s.reps ?? 0) * PACE_SECONDS;
  return s.sets * (work + (exerciseById(s.exerciseId)?.sides ?? 0) + restAfter(s, rest));
}

/** Gehört der Schritt zum Hauptteil (nicht zu Aufwärmen oder Cool-down)? */
export const isMain = (s: Step): boolean => !s.warmup && !s.cooldown;

/** Pause nach einem Schritt im Aufwärmen oder Cool-down: nur kurz umstellen. */
export const WARMUP_REST_SECONDS = 10;

/** Pause nach einem Satz dieses Schritts. */
export const restAfter = (s: Step, rest: number): number => (!isMain(s) ? Math.min(rest, WARMUP_REST_SECONDS) : rest);

/** Pauschale für eigene Trainings ohne Aufwärm-Übungen. */
const WARMUP_SECONDS = 120;

/** Aufwärmen je Trainingslänge: Gesamtdauer in Sekunden (mit kurzen Pausen) und Anzahl Übungen. */
export const WARMUP: Record<Answers["minutes"], { seconds: number; count: number }> = {
  10: { seconds: 180, count: 4 },
  20: { seconds: 300, count: 6 },
  30: { seconds: 420, count: 7 },
  45: { seconds: 480, count: 8 },
};

/** Reihenfolge im Aufwärmen: locker in Gang kommen → Gelenke von oben nach unten → Puls hochbringen. Alles im Stehen. */
const WARMUP_ORDER = ["march", "shoulder-circles", "arm-circles", "torso-twist", "hip-circles", "leg-swings", "shadow-boxing", "step-jack", "high-knees"];

/** Was der Tag zuerst braucht (wichtigste zuerst); fehlt noch etwas, füllt WARMUP_ORDER auf. */
const WARMUP_FOR: Record<SlotKind, string[]> = {
  beine: ["march", "hip-circles", "leg-swings", "step-jack", "torso-twist", "high-knees", "shoulder-circles"],
  rumpf: ["march", "torso-twist", "hip-circles", "step-jack", "shoulder-circles", "leg-swings", "high-knees"],
  oberkoerper: ["march", "shoulder-circles", "arm-circles", "step-jack", "torso-twist", "shadow-boxing", "hip-circles"],
  ganzkoerper: ["march", "shoulder-circles", "hip-circles", "step-jack", "torso-twist", "leg-swings", "high-knees"],
  ausdauer: ["march", "hip-circles", "leg-swings", "step-jack", "shoulder-circles", "torso-twist", "high-knees"],
  mobilitaet: ["march", "torso-twist", "leg-swings", "step-jack", "shoulder-circles", "hip-circles", "high-knees"],
};

/** Bei Schulterbeschwerden nur, wenn sonst nichts übrig ist: Arme lang auf Schulterhöhe oder über dem Kopf. */
const WARMUP_SHOULDER_LAST = ["arm-circles", "step-jack"];

/**
 * Aufwärm-Block passend zum Schwerpunkt des Tages. Übungen, die im Hauptteil vorkommen, bleiben dort (`main`) –
 * dafür dauern die übrigen etwas länger. Hängt nicht von der Stufe ab: Aufgewärmt wird immer gleich gründlich.
 */
export function warmupSteps(kind: SlotKind, a: Pick<Answers, "minutes" | "pain">, main: ReadonlySet<string>): Step[] {
  const { seconds, count } = WARMUP[a.minutes];
  const late = (id: string) => a.pain === "schultern" && WARMUP_SHOULDER_LAST.includes(id);
  const all = [...new Set([...WARMUP_FOR[kind], ...WARMUP_ORDER])].filter((id) => !main.has(id) && allowed(exerciseById(id)!, a.pain));
  const chosen = [...all.filter((id) => !late(id)), ...all.filter(late)].slice(0, count);
  const sides = chosen.reduce((t, id) => t + (exerciseById(id)!.sides ?? 0), 0);
  const each = clamp(Math.round(((seconds - sides) / chosen.length - WARMUP_REST_SECONDS) / 5) * 5, 30, 60);
  return WARMUP_ORDER.filter((id) => chosen.includes(id)).map((exerciseId) => ({ exerciseId, sets: 1, seconds: each, warmup: true }));
}

/** Cool-down je Trainingslänge: Gesamtdauer (s), davon Auslaufen auf der Stelle (s), und Anzahl Dehnübungen. */
export const COOLDOWN: Record<Answers["minutes"], { seconds: number; walk: number; count: number }> = {
  10: { seconds: 120, walk: 0, count: 2 },
  20: { seconds: 180, walk: 40, count: 2 },
  30: { seconds: 270, walk: 40, count: 3 },
  45: { seconds: 360, walk: 40, count: 5 },
};

/** Reihenfolge beim Dehnen: vom Stand zum Boden, ruhig ausklingen. */
const STRETCH_ORDER = ["mountain-pose", "triangle-pose", "forward-fold", "hip-flexor", "garland-pose", "down-dog", "cat-cow", "cobra", "pigeon-pose", "seated-twist", "seated-fold", "child-pose"];

/** Dehnen, was der Tag beansprucht hat (wichtigste zuerst). */
const STRETCH_FOR: Record<SlotKind, string[]> = {
  beine: ["hip-flexor", "seated-fold", "pigeon-pose", "triangle-pose", "child-pose"],
  rumpf: ["cobra", "child-pose", "seated-twist", "triangle-pose", "hip-flexor"],
  oberkoerper: ["child-pose", "triangle-pose", "cobra", "seated-twist", "cat-cow"],
  ganzkoerper: ["hip-flexor", "child-pose", "triangle-pose", "cobra", "seated-fold"],
  ausdauer: ["hip-flexor", "seated-fold", "triangle-pose", "child-pose", "pigeon-pose"],
  mobilitaet: ["triangle-pose", "seated-fold", "seated-twist", "pigeon-pose", "child-pose"],
};
const STRETCH_FILL = ["triangle-pose", "seated-fold", "seated-twist", "cobra", "cat-cow", "pigeon-pose", "mountain-pose", "child-pose", "garland-pose", "forward-fold", "down-dog"];

/** Cool-down passend zum Schwerpunkt: Puls senken, dann rund 30 s je Seite dehnen. Unabhängig von der Stufe. */
export function cooldownSteps(kind: SlotKind, a: Pick<Answers, "minutes" | "pain">, main: ReadonlySet<string>): Step[] {
  const { seconds, walk, count } = COOLDOWN[a.minutes];
  const chosen = [...new Set([...STRETCH_FOR[kind], ...STRETCH_FILL])].filter((id) => !main.has(id) && allowed(exerciseById(id)!, a.pain)).slice(0, count);
  const ex = chosen.map((id) => exerciseById(id)!);
  const fixed = (walk ? walk + WARMUP_REST_SECONDS : 0) + ex.reduce((t, e) => t + WARMUP_REST_SECONDS + (e.sides ?? 0), 0);
  const parts = ex.reduce((t, e) => t + (e.sides ? 2 : 1), 0);
  const hold = clamp(Math.round((seconds - fixed) / parts / 5) * 5, 20, 40);
  const stretch = STRETCH_ORDER.filter((id) => chosen.includes(id)).map((exerciseId): Step => {
    const e = exerciseById(exerciseId)!;
    if (e.measure === "reps") return { exerciseId, sets: 1, reps: Math.round(hold / PACE_SECONDS / 2) * 2, cooldown: true };
    return { exerciseId, sets: 1, seconds: e.sides ? hold * 2 : hold, cooldown: true };
  });
  return walk ? [{ exerciseId: "march", sets: 1, seconds: walk, cooldown: true }, ...stretch] : stretch;
}

/** Geschätzte Minuten einer Einheit; ohne eigene Aufwärm-Übungen kommen 2 Minuten Aufwärmen dazu. */
export function sessionMinutes(steps: Step[], rest = REST_SECONDS): number {
  const ownWarmup = steps.some((s) => !isMain(s) || exerciseById(s.exerciseId)?.area === "Aufwärmen");
  return Math.max(1, Math.round(((ownWarmup ? 0 : WARMUP_SECONDS) + steps.reduce((t, s) => t + stepSeconds(s, rest), 0)) / 60));
}

/** Anzahl Einheiten im ganzen Programm. */
export function totalSessions(plan: Plan): number {
  return plan.weeks * plan.weekdays.length;
}

/** Woche (1-basiert) und Trainingstag der Woche (0-basiert) der Einheit mit diesem Index. */
export function positionOf(plan: Plan, index: number): { week: number; slot: number; weekday: Weekday } {
  const per = plan.weekdays.length;
  const week = Math.floor(index / per) + 1;
  const slot = index % per;
  return { week, slot, weekday: plan.weekdays[slot]! };
}

/**
 * Die Einheit mit diesem Index (0 = erste): Aufwärm-Block, Hauptteil, Cool-down. Im Hauptteil Übungen aus dem Schwerpunkt des Tages, bei Beschwerden ersetzt, so viele
 * wie in die gewünschte Zeit passen (mindestens zwei).
 */
export function sessionAt(plan: Plan, index: number, level: number = LEVEL_DEFAULT): Session {
  const a = plan.answers;
  const { week, slot } = positionOf(plan, clamp(index, 0, totalSessions(plan) - 1));
  const kind = plan.slots[slot]!;
  const phase = phaseOf(plan, week);
  // Wechselnde Reihenfolge von Woche zu Woche, damit es nicht immer gleich ist (deterministisch)
  const pool = a.level === "regel" ? [...POOL[kind], ...POOL_PLUS[kind]] : POOL[kind];
  // Schrittweite so, dass über alle Wochen jede Übung der Auswahl einmal vorn steht
  const stride = Math.ceil(pool.length / plan.weeks);
  const rotated = pool.map((_, i) => pool[(i + (week - 1) * stride) % pool.length]!);
  const fallback = POOL[kind === "ganzkoerper" ? "rumpf" : "ganzkoerper"];
  /** Zeit für den Hauptteil */
  const budget = a.minutes * 60 - WARMUP[a.minutes].seconds - COOLDOWN[a.minutes].seconds;
  const steps: Step[] = [];
  const used = new Set<string>();
  for (const id of [...rotated, ...fallback]) {
    const rid = resolveExercise(id, a.pain);
    if (!rid || used.has(rid)) continue;
    const e = exerciseById(rid)!;
    // Auswahl nach der normalen Stufe: die Stufe ändert nur Sätze/Wiederholungen, nicht welche Übungen drankommen
    const step: Step = { exerciseId: rid, ...dose(e, a, phase) };
    const next = [...steps, step];
    const secs = next.reduce((t, s) => t + stepSeconds(s), 0);
    if (steps.length >= 2 && secs > budget) break;
    steps.push(step);
    used.add(rid);
    if (steps.length >= 8) break;
  }
  // Sprengen schon zwei Übungen die Zeit (kurze Einheiten, Geübte), je Übung ein Satz weniger und höchstens rund 50 s – nicht an Aufwärmen und Dehnen sparen
  const planned = steps.reduce((t, s) => t + stepSeconds(s), 0);
  const less = planned > budget + 30 ? 1 : 0;
  const dosed = steps.map((s) => {
    const d = dose(exerciseById(s.exerciseId)!, a, phase, level);
    if (less && d.seconds) d.seconds = Math.min(d.seconds, 50 + (level - LEVEL_DEFAULT) * 5);
    return { exerciseId: s.exerciseId, ...d, sets: Math.max(2, d.sets - less) };
  });
  const all = [...warmupSteps(kind, a, used), ...dosed, ...cooldownSteps(kind, a, used)];
  return { title: SLOT_LABEL[kind], steps: all, minutes: sessionMinutes(all) };
}

/** Kurze Begründungen „Warum so?“ – direkt aus den Antworten. */
export function explain(plan: Plan): string[] {
  const a = plan.answers;
  const out: string[] = [];
  out.push(
    a.days <= 3
      ? tr("{days} Tage pro Woche, immer mit Ruhetag dazwischen – Muskeln werden in der Pause stärker.", { days: a.days })
      : tr("{days} Tage pro Woche – an aufeinanderfolgenden Tagen trainierst du verschiedene Bereiche.", { days: a.days }),
  );
  out.push(
    a.level === "neu"
      ? tr("Ruhiger Einstieg: {weeks} Wochen, erst saubere Technik mit 2 Sätzen, ab der Aufbauphase 3 Sätze.", { weeks: plan.weeks })
      : tr("Du bist schon aktiv – deshalb ab Woche 1 drei Sätze; alle {weeks} Wochen wird es fordernder.", { weeks: Math.round(plan.weeks / 3) }),
  );
  out.push(tr("Jedes Training beginnt mit rund {n} Minuten Aufwärmen und endet mit rund {m} Minuten Cool-down und Dehnen – beides passend zu dem, was an dem Tag dran ist.", { n: WARMUP[a.minutes].seconds / 60, m: Math.round(COOLDOWN[a.minutes].seconds / 60) }));
  if (a.pain !== "keine") {
    const removed = EXERCISES.filter((e) => !allowed(e, a.pain)).map((e) => e.name);
    out.push(tr("Wegen {pain}: ohne {names} – dafür schonende Varianten.", { pain: PAIN_LABEL[a.pain], names: removed.slice(0, 3).join(", ") }));
  } else {
    out.push(tr("Keine Beschwerden angegeben – volle Übungsauswahl."));
  }
  out.push(
    sessionHasTracked(plan)
      ? tr("Kniebeugen zählt und bewertet die Kamera; die anderen Übungen führst du mit Anleitung und Timer aus.")
      : tr("Der Trainer macht jede Übung vor – du machst mit: Wiederholungen werden in seinem Takt gezählt, Zeitübungen laufen mit Countdown."),
  );
  return out;
}

function sessionHasTracked(plan: Plan): boolean {
  for (let i = 0; i < plan.weekdays.length; i++) {
    if (sessionAt(plan, i).steps.some((s) => exerciseById(s.exerciseId)?.tracked)) return true;
  }
  return false;
}

/** Plausibilitätsprüfung für gespeicherte Antworten (kaputte Daten dürfen nichts stören). */
export function isAnswers(v: unknown): v is Answers {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return (
    ["alltag", "kraft", "ausdauer", "beweglich"].includes(x.goal as string) &&
    ["neu", "manchmal", "regel"].includes(x.level as string) &&
    [2, 3, 4, 5].includes(x.days as number) &&
    [10, 20, 30, 45].includes(x.minutes as number) &&
    Array.isArray(x.focus) &&
    x.focus.every((f) => ["beine", "rumpf", "oberkoerper", "ganzkoerper"].includes(f as string)) &&
    ["keine", "knie", "ruecken", "schultern"].includes(x.pain as string)
  );
}
