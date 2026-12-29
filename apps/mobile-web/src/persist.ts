import type { TrainingEntry } from "@motion-arena/motion-scoring";
import { isViewMode, type ViewMode } from "./view-modes";
import { DEFAULT_ROOM, isRoomId } from "./render/rooms";
import { DEFAULT_AVATAR, TRAINERS, isAvatarId } from "./render/avatars";
import { ARENA_ROOMS, isArenaRoom, type ArenaRoom } from "./arena/rooms";
import { isAnswers, type Answers, type Step } from "./program/planner";
import type { DiaryEntry } from "./program/diary";
import { isLook, type Look } from "./render/theme";
import { CUSTOM_MAX_STEPS, exerciseById, REMOVED_IDS } from "./program/catalog";

/**
 * Speicherung auf dem Gerät (localStorage). Nichts wird übertragen.
 * Fehler (privater Modus, voller Speicher) brechen nichts ab; Schreib-/Löschfunktionen melden Erfolg zurück.
 */
const HISTORY_KEY = "motion-arena.history.v1";
/** Trainingstagebuch: abgeschlossene Trainings (Name, Dauer, Sätze, Wiederholungen). */
const DIARY_KEY = "motion-arena.diary.v1";
const SETTINGS_KEY = "motion-arena.settings.v1";
const MAX_ENTRIES = 1000;

export interface Settings {
  modelVariant: "lite" | "full";
  defaultTarget: number;
  /** Zuletzt gewählte Ansicht mit Kamera. */
  defaultView: ViewMode;
  /** Trainingstage pro Woche (Trainingsplan). */
  weeklyGoal: number;
  /** Trainingsraum (Hintergrund der Ansichten ohne Kamerabild). */
  room: string;
  /** Avatar für die Ansicht „Avatar“. */
  avatar: string;
  /** Trainer-Avatar (macht die Übung vor). */
  trainer: string;
  arenaRoom: ArenaRoom;
  /** Echtbild ist Standard fürs Kamera-Training (ältere gespeicherte „Arena“-Voreinstellung wurde einmal umgestellt). */
  realView: boolean;
  /** Automatischer Ablauf im Training: Countdown, Satz, Pause, nächster Satz – ohne zum Handy zu laufen. */
  autoFlow: boolean;
  /** Signaltöne zum Countdown (Ticken, Start, Ende, Seitenwechsel). */
  beeps: boolean;
  /** Pause zwischen den Sätzen (Sekunden). */
  restSeconds: number;
  /** Farbe der App: passend zum Raum oder eine feste Lieblingsfarbe. */
  look: Look;
  /** Gewählter Raum weich hinter jeder Seite. */
  roomBackdrop: boolean;
  /** Vibrieren bei Knöpfen und Signalen. */
  haptics: boolean;
}

/** Pausenlänge: jede ganze Sekunde von 5 s bis 2 min. */
const REST_MIN = 5;
const REST_MAX = 120;

export const DEFAULT_SETTINGS: Settings = { modelVariant: "lite", defaultTarget: 10, defaultView: "echtbild", weeklyGoal: 3, room: DEFAULT_ROOM, avatar: DEFAULT_AVATAR, trainer: DEFAULT_AVATAR, arenaRoom: ARENA_ROOMS[0].id, realView: true, autoFlow: true, beeps: true, restSeconds: 30, look: "room", roomBackdrop: true, haptics: true };

/** Speicher des Browsers; null = gibt es nicht, "denied" = Zugriff verweigert (z. B. Datenschutzeinstellung). */
function storage(): Storage | null | "denied" {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return "denied";
  }
}

function read<T>(key: string): T | null {
  try {
    const st = storage();
    const raw = st && st !== "denied" ? st.getItem(key) : null;
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Schreibt; false bei vollem/gesperrtem Speicher. */
function write(key: string, value: unknown): boolean {
  try {
    const st = storage();
    if (!st || st === "denied") return false;
    st.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const num = (v: unknown, min = 0): v is number => typeof v === "number" && Number.isFinite(v) && v >= min;
const COMPONENT_KEYS = new Set(["depth", "control", "symmetry", "posture"]);

/** Strenge Prüfung eines gespeicherten Eintrags – kaputte oder fremde Daten dürfen keine Anzeige stören. */
function isEntry(e: unknown): e is TrainingEntry {
  if (!e || typeof e !== "object") return false;
  const x = e as Record<string, unknown>;
  if (typeof x.id !== "string" || x.id === "") return false;
  if (typeof x.date !== "string" || !Number.isFinite(Date.parse(x.date))) return false;
  if (x.exerciseId !== "squat") return false;
  if (!Number.isInteger(x.reps) || !num(x.reps)) return false;
  if (!Number.isInteger(x.targetReps) || !num(x.targetReps)) return false;
  if (!num(x.points) || !num(x.bestCombo) || !num(x.activeSeconds)) return false;
  if (x.averageScore !== null && !(num(x.averageScore) && x.averageScore <= 100)) return false;
  const c = x.components;
  if (!c || typeof c !== "object" || Array.isArray(c)) return false;
  for (const [k, v] of Object.entries(c)) if (!COMPONENT_KEYS.has(k) || !num(v) || v > 1) return false;
  return true;
}

export function loadHistory(): TrainingEntry[] {
  const v = read<unknown>(HISTORY_KEY);
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: TrainingEntry[] = [];
  for (const e of v) {
    if (!isEntry(e) || seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
  }
  return out.slice(-MAX_ENTRIES); // gleiche Aufbewahrungsregel wie beim Schreiben
}

/**
 * Speichert höchstens die letzten 1000 Einträge. Gibt genau diese Liste zurück (für den Store) und ob das
 * Schreiben geklappt hat – bei vollem/gesperrtem Speicher zeigt das Profil das an.
 */
export function saveHistory(entries: TrainingEntry[]): { entries: TrainingEntry[]; ok: boolean } {
  const kept = entries.slice(-MAX_ENTRIES);
  return { entries: kept, ok: write(HISTORY_KEY, kept) };
}

const isDate = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));

function isDiaryEntry(e: unknown): e is DiaryEntry {
  if (!e || typeof e !== "object") return false;
  const x = e as Record<string, unknown>;
  return typeof x.id === "string" && x.id !== "" && isDate(x.date) && isDate(x.startedAt) && typeof x.title === "string" && num(x.minutes) && num(x.sets) && num(x.reps);
}

export function loadDiary(): DiaryEntry[] {
  const v = read<unknown>(DIARY_KEY);
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v.filter((e): e is DiaryEntry => isDiaryEntry(e) && !seen.has(e.id) && !!seen.add(e.id)).slice(-MAX_ENTRIES);
}

/** Wie der Verlauf: höchstens die letzten 1000. */
export function saveDiary(entries: DiaryEntry[]): { entries: DiaryEntry[]; ok: boolean } {
  const kept = entries.slice(-MAX_ENTRIES);
  return { entries: kept, ok: write(DIARY_KEY, kept) };
}

export function loadSettings(): Settings {
  const raw = read<unknown>(SETTINGS_KEY);
  const v: Partial<Record<keyof Settings, unknown>> = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    modelVariant: v.modelVariant === "full" ? "full" : "lite",
    defaultTarget: [5, 10, 15, 20].includes(v.defaultTarget as number) ? (v.defaultTarget as number) : DEFAULT_SETTINGS.defaultTarget,
    // Einmalige Umstellung: Training mit Kamera startet im Echtbild (Trainer real neben dir), außer man wählt bewusst anders
    defaultView:
      typeof v.defaultView === "string" && isViewMode(v.defaultView) && (v.realView === true || v.defaultView !== "arena")
        ? v.defaultView
        : v.defaultView === "avatar" ? "hologramm" // Ansicht „Avatar“ gibt es nicht mehr: am nächsten ist das Hologramm
          : DEFAULT_SETTINGS.defaultView,
    realView: true,
    weeklyGoal:
      typeof v.weeklyGoal === "number" && Number.isInteger(v.weeklyGoal) && v.weeklyGoal >= 1 && v.weeklyGoal <= 7
        ? v.weeklyGoal
        : DEFAULT_SETTINGS.weeklyGoal,
    room: isRoomId(v.room) ? v.room : DEFAULT_SETTINGS.room,
    avatar: isAvatarId(v.avatar) ? v.avatar : DEFAULT_SETTINGS.avatar,
    // Früher gewählte Trainer, die es nicht mehr gibt, fallen auf Max zurück
    trainer: TRAINERS.includes(v.trainer as string) ? (v.trainer as string) : DEFAULT_SETTINGS.trainer,
    arenaRoom: isArenaRoom(v.arenaRoom) ? v.arenaRoom : DEFAULT_SETTINGS.arenaRoom,
    autoFlow: v.autoFlow !== false,
    beeps: v.beeps !== false,
    restSeconds:
      Number.isInteger(v.restSeconds) && (v.restSeconds as number) >= REST_MIN && (v.restSeconds as number) <= REST_MAX
        ? (v.restSeconds as number)
        : DEFAULT_SETTINGS.restSeconds,
    look: isLook(v.look) ? v.look : DEFAULT_SETTINGS.look,
    roomBackdrop: v.roomBackdrop !== false,
    haptics: v.haptics !== false,
  };
}

export function saveSettings(s: Settings): boolean {
  return write(SETTINGS_KEY, s);
}

/**
 * Aktives Programm: gespeichert werden nur die Antworten und der Fortschritt – der Plan selbst wird daraus jedes
 * Mal neu berechnet (createPlan), so bleiben gespeicherte Daten klein und immer zur aktuellen Planer-Version passend.
 */
const PROGRAM_KEY = "motion-arena.program.v1";
const CUSTOM_KEY = "motion-arena.custom.v1";

export interface StoredProgram {
  answers: Answers;
  /** Abgeschlossene Einheiten. */
  done: number;
  /** Stufe 1 (sehr leicht) bis 10 (sehr schwer); 5 = Vorgabe des Plans. */
  level: number;
  startedAt: string;
  /** Eigener Name (fertige Programme), sonst der Name aus dem Ziel. */
  name?: string;
}

export interface CustomWorkout {
  name: string;
  steps: Step[];
}

export function loadProgram(): StoredProgram | null {
  const v = read<Record<string, unknown>>(PROGRAM_KEY);
  if (!v || typeof v !== "object" || !isAnswers(v.answers)) return null;
  const done = Number.isInteger(v.done) && (v.done as number) >= 0 ? (v.done as number) : 0;
  // früher „zu schwer / passt / zu leicht“ (adjust −1/0/+1) → Stufe 3/5/7
  const level = Number.isInteger(v.level) && (v.level as number) >= 1 && (v.level as number) <= 10 ? (v.level as number) : v.adjust === -1 ? 3 : v.adjust === 1 ? 7 : 5;
  const startedAt = typeof v.startedAt === "string" && Number.isFinite(Date.parse(v.startedAt)) ? v.startedAt : new Date(0).toISOString();
  const name = typeof v.name === "string" && v.name.trim() ? v.name.slice(0, 40) : undefined;
  return { answers: v.answers, done, level, startedAt, ...(name ? { name } : {}) };
}

/** null entfernt das Programm. */
export function saveProgram(p: StoredProgram | null): boolean {
  if (p) return write(PROGRAM_KEY, p);
  try {
    const st = storage();
    if (!st || st === "denied") return false;
    st.removeItem(PROGRAM_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Schritt einer entfernten Übung (siehe REMOVED_IDS)? Solche Schritte fallen beim Laden still weg. */
const isRemoved = (s: unknown): boolean => {
  const id = s && typeof s === "object" ? (s as Record<string, unknown>).exerciseId : undefined;
  return typeof id === "string" && REMOVED_IDS.has(id);
};

const isStep = (s: unknown): s is Step => {
  if (!s || typeof s !== "object") return false;
  const x = s as Record<string, unknown>;
  const e = typeof x.exerciseId === "string" ? exerciseById(x.exerciseId) : undefined;
  if (!e || !Number.isInteger(x.sets) || (x.sets as number) < 1 || (x.sets as number) > 6) return false;
  if (e.measure === "reps") return Number.isInteger(x.reps) && (x.reps as number) >= 1 && (x.reps as number) <= 50;
  return Number.isInteger(x.seconds) && (x.seconds as number) >= 5 && (x.seconds as number) <= 300;
};

export function loadCustom(): CustomWorkout | null {
  const v = read<Record<string, unknown>>(CUSTOM_KEY);
  if (!v || typeof v !== "object" || typeof v.name !== "string" || !Array.isArray(v.steps)) return null;
  const steps = v.steps.filter((s) => !isRemoved(s)).filter(isStep).slice(0, CUSTOM_MAX_STEPS);
  return steps.length ? { name: v.name.slice(0, 40) || "Mein Training", steps } : null;
}

export function saveCustom(c: CustomWorkout): boolean {
  return write(CUSTOM_KEY, c);
}

/** Messwerte der früheren Körperanalyse: Die Funktion gibt es nicht mehr, die Daten werden beim Start gelöscht. */
export function dropOldChecks(): void {
  try {
    localStorage.removeItem("motion-arena.check.v1");
  } catch {
    // Speicher gesperrt – dann liegt dort auch nichts
  }
}

/**
 * Laufendes bzw. zuletzt gestartetes Training (Fortsetzen / Neu starten auf der Startseite). Gespeichert werden die
 * Schritte und der Stand je Schritt; kaputte Daten werden verworfen.
 */
const WORKOUT_KEY = "motion-arena.workout.v1";

export interface StoredWorkoutStep extends Step {
  setsDone: number;
  skipped: boolean;
}

export interface StoredWorkout {
  origin: "program" | "custom" | "single";
  title: string;
  steps: StoredWorkoutStep[];
  index: number;
  programIndex?: number;
  counted: boolean;
  /** Beginn (ISO); fehlt bei Trainings aus älteren Versionen. */
  startedAt?: string;
}

export function loadWorkout(): StoredWorkout | null {
  const v = read<Record<string, unknown>>(WORKOUT_KEY);
  if (!v || typeof v !== "object" || !Array.isArray(v.steps)) return null;
  if (v.origin !== "program" && v.origin !== "custom" && v.origin !== "single") return null;
  const steps: StoredWorkoutStep[] = [];
  let index = Number.isInteger(v.index) ? (v.index as number) : 0;
  for (const [i, raw] of v.steps.entries()) {
    if (isRemoved(raw)) {
      if (i < index) index--; // die aktuelle Übung bleibt dieselbe
      continue;
    }
    if (!isStep(raw)) return null;
    const x = raw as unknown as Record<string, unknown>;
    const setsDone = Number.isInteger(x.setsDone) ? Math.max(0, Math.min(raw.sets, x.setsDone as number)) : 0;
    steps.push({ ...raw, setsDone, skipped: x.skipped === true });
  }
  if (!steps.length) return null;
  index = Math.max(0, Math.min(steps.length, index));
  return {
    origin: v.origin,
    title: typeof v.title === "string" ? v.title.slice(0, 60) : "Training",
    steps,
    index,
    ...(Number.isInteger(v.programIndex) ? { programIndex: v.programIndex as number } : {}),
    counted: v.counted === true,
    ...(isDate(v.startedAt) ? { startedAt: v.startedAt } : {}),
  };
}

export function saveWorkout(w: StoredWorkout | null): boolean {
  if (w) return write(WORKOUT_KEY, w);
  try {
    const st = storage();
    if (!st || st === "denied") return false;
    st.removeItem(WORKOUT_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * Notfall, wenn ein Widerruf nicht gespeichert werden kann: gespeicherte Einstellungen ganz entfernen, damit beim
 * nächsten Start nicht die alte Freigabe gilt (danach wird wieder gefragt). false, wenn auch das scheitert.
 */
export function forgetSettings(): boolean {
  try {
    const st = storage();
    if (!st || st === "denied") return false;
    st.removeItem(SETTINGS_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Löscht Verlauf und Trainingstagebuch; false, wenn der Speicher das verweigert. */
export function clearAll(): boolean {
  try {
    const st = storage();
    if (st === "denied") return false; // Zugriff verweigert → Löschen nicht bestätigt
    if (!st) return true; // kein Speicher vorhanden → es gibt nichts zu löschen
    st.removeItem(HISTORY_KEY);
    st.removeItem(DIARY_KEY);
    return true;
  } catch {
    return false;
  }
}
