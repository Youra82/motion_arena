import type { TrainingEntry } from "@motion-arena/motion-scoring";
import type { StoredWorkout } from "../persist";
import { exerciseById } from "./catalog";
import { isMain, stepSeconds } from "./planner";

/** Ein abgeschlossenes Training (Programm-Einheit, eigenes oder einzelnes) im Trainingstagebuch. */
export interface DiaryEntry {
  id: string;
  /** Beginn und Ende (ISO). */
  startedAt: string;
  date: string;
  title: string;
  minutes: number;
  sets: number;
  /** Wiederholungen der geführten Übungen (zählt die Kamera mit, stehen sie mit Bewertung im Verlauf). */
  reps: number;
}

/** Eintrag für ein fertiges Training; null, wenn kein Satz gemacht wurde (alles übersprungen). */
export function diaryEntry(run: StoredWorkout, end: Date, rest: number): DiaryEntry | null {
  const done = run.steps.filter((s) => s.setsDone > 0);
  if (!done.length) return null;
  const seconds = done.reduce((t, s) => t + (stepSeconds(s, rest) * s.setsDone) / s.sets, 0);
  // Sätze und Wiederholungen zählt der Hauptteil; Aufwärmen und Cool-down stecken in der Zeit
  const main = done.some(isMain) ? done.filter(isMain) : done;
  const date = end.toISOString();
  return {
    id: `t${end.getTime()}`,
    startedAt: run.startedAt ?? date,
    date,
    title: run.title,
    minutes: Math.max(1, Math.round(seconds / 60)),
    sets: main.reduce((t, s) => t + s.setsDone, 0),
    reps: main.reduce((t, s) => t + (exerciseById(s.exerciseId)?.tracked ? 0 : (s.reps ?? 0) * s.setsDone), 0),
  };
}

/** Ein Training, wie Fortschritt, Startseite und Profil es zählen. */
export interface Training {
  id: string;
  date: string;
  /** Name des Trainings; null = Kniebeugen mit Kamera für sich allein. */
  title: string | null;
  minutes: number;
  sets: number;
  reps: number;
  points: number;
  squat?: TrainingEntry;
}

/**
 * Alle Trainings, ältestes zuerst. Kamera-Kniebeugen aus einem Training gehören zu ihm und zählen nicht extra – aber
 * nur am Tag, an dem es fertig wurde: Wer Montag anfängt und Mittwoch weitermacht, hat an beiden Tagen trainiert.
 */
export function allTrainings(history: TrainingEntry[], diary: DiaryEntry[]): Training[] {
  const own = new Set<string>();
  const out: Training[] = diary.map((d) => {
    const from = Math.max(Date.parse(d.startedAt), new Date(d.date).setHours(0, 0, 0, 0));
    const inside = history.filter((h) => !own.has(h.id) && Date.parse(h.date) >= from && Date.parse(h.date) <= Date.parse(d.date));
    for (const h of inside) own.add(h.id);
    const sum = (f: (h: TrainingEntry) => number) => inside.reduce((t, h) => t + f(h), 0);
    return { id: d.id, date: d.date, title: d.title, minutes: d.minutes, sets: d.sets, reps: d.reps + sum((h) => h.reps), points: sum((h) => h.points) };
  });
  for (const h of history) {
    if (own.has(h.id)) continue;
    out.push({ id: h.id, date: h.date, title: null, minutes: Math.max(1, Math.round(h.activeSeconds / 60)), sets: 1, reps: h.reps, points: h.points, squat: h });
  }
  return out.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}
