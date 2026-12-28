import { challenge30, progressStats, weekPlan, weekStreak } from "@motion-arena/motion-scoring";
import { useEffect, useState } from "react";
import { ICONS, MainLayout, trainerPhoto } from "../components/common";
import { MenuList, MenuRow, SubHead } from "../components/Menu";
import { actions, useApp, useTrainings } from "../store";
import { locale, tr, trn } from "../i18n";

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { weekday: "short", day: "2-digit", month: "2-digit" }) +
  " · " +
  new Date(iso).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });

const DAY_NAMES: Record<string, string> = {
  Mo: tr("Montag"), Di: tr("Dienstag"), Mi: tr("Mittwoch"), Do: tr("Donnerstag"), Fr: tr("Freitag"), Sa: tr("Samstag"), So: tr("Sonntag"),
};

/** Zählt beim Öffnen von 0 auf den Wert hoch (ohne Bewegung, wenn das Gerät weniger Bewegung möchte). */
function useCountUp(value: number): number {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [shown, setShown] = useState(calm ? value : 0);
  useEffect(() => {
    if (calm) return setShown(value);
    let id = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / 900));
      setShown(value * (1 - (1 - t) ** 3));
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value, calm]);
  return shown;
}

function CountUp({ value }: { value: number }) {
  return <>{Math.round(useCountUp(value)).toLocaleString(locale())}</>;
}

const R = 84;
const ROUND = 2 * Math.PI * R;

/** Großer Wochenring: Trainingstage dieser Woche gegen das Wochenziel. */
function WeekRing({ done, goal }: { done: number; goal: number }) {
  const part = Math.min(1, useCountUp(done) / goal);
  return (
    <div className="week-ring" role="img" aria-label={tr("{done} von {goal} Tagen diese Woche", { done, goal })}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r={R} className="week-ring-track" />
        {part > 0.005 && <circle cx="100" cy="100" r={R} className="week-ring-arc" strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - part)} transform="rotate(-90 100 100)" />}
      </svg>
      <div aria-hidden="true">
        <b>
          {done}
          <i>/{goal}</i>
        </b>
        <span>{tr("Tage diese Woche")}</span>
      </div>
    </div>
  );
}

/** Fortschritt: Wochenring mit Wochentagen, Zahlen, 30-Tage-Challenge, letzte 14 Tage; der Verlauf ist ein Untermenü. */
export function ProgressScreen() {
  const trainings = useTrainings();
  const goal = useApp((s) => s.settings.weeklyGoal);
  const now = new Date();
  const [all, setAll] = useState(false);

  if (all) {
    return (
      <MainLayout className="progress">
        <SubHead title={tr("Alle Trainings")} onBack={() => setAll(false)} backLabel={tr("Zurück zu Fortschritt")} />
        <History />
      </MainLayout>
    );
  }
  if (!trainings.length) return <FirstDay />;

  const stats = progressStats(trainings, now, 14);
  const plan = weekPlan(trainings, now, goal);
  const ch = challenge30(trainings, now);
  const weeks = weekStreak(trainings, now, goal);
  const maxMinutes = Math.max(1, ...stats.recentDays.map((d) => d.minutes));
  const left = goal - plan.done;
  const last = trainings[trainings.length - 1]!;
  return (
    <MainLayout className="progress">
      <h1 className="page-title">{tr("Fortschritt")}</h1>

      <section className="week-card" aria-label={tr("Trainingsplan")}>
        <WeekRing done={plan.done} goal={plan.goal} />
        <p className="week-note">{left > 0 ? tr("Noch {n} {x} bis zum Wochenziel", { n: left, x: trn(left, "Tag", "Tage") }) : tr("Wochenziel geschafft!")}</p>
        <ul className="week" aria-label={tr("Wochentage")}>
          {plan.days.map((d) => (
            <li
              key={d.day}
              className={`week-day${d.trained ? " done" : ""}${d.isToday ? " today" : ""}`}
              aria-current={d.isToday ? "date" : undefined}
              aria-label={`${DAY_NAMES[d.label] ?? d.label}${d.isToday ? tr(" (heute)") : ""}: ${d.trained ? tr("trainiert") : d.isFuture ? tr("noch offen") : tr("nicht trainiert")}`}
            >
              <span className="week-dot" aria-hidden="true">{d.trained ? "✓" : ""}</span>
              <span aria-hidden="true">{tr(d.label)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="big-nums" aria-label={tr("Kennzahlen")}>
        {(
          [
            [trn(stats.totalTrainings, "Training", "Trainings"), stats.totalTrainings],
            [trn(stats.totalMinutes, "Minute", "Minuten"), stats.totalMinutes],
            [tr("Wochen-Serie"), weeks],
          ] as Array<[string, number]>
        ).map(([label, value]) => (
          <div key={label}>
            <b><CountUp value={value} /></b>
            <span>{label}</span>
          </div>
        ))}
      </section>

      <section className="card challenge-card" aria-label={tr("Challenge")}>
        <div className="row-between">
          <h2>{tr(ch.title)}</h2>
          <span className="small">{tr("{trainedDays}/{goalDays} Tage", { trainedDays: ch.trainedDays, goalDays: ch.goalDays })}</span>
        </div>
        <div className="bar">
          <div className="bar-fill" style={{ width: `${ch.progress * 100}%` }} />
        </div>
        <div className="row-between small muted">
          <span>{tr("An {goalDays} von {n} Tagen trainieren{x}", { goalDays: ch.goalDays, n: ch.length, x: ch.completed ? tr(" – geschafft! 🎉") : "" })}</span>
          <span>{tr("Tag {day} von {n}", { day: ch.day, n: ch.length })}</span>
        </div>
      </section>

      <section className="card" aria-label={tr("Letzte 14 Tage")}>
        <h2>{tr("Letzte 14 Tage")}</h2>
        <div className="chart" aria-hidden="true">
          {stats.recentDays.map((d) => (
            <div key={d.day} className="chart-col">
              <div className="chart-bar" style={{ height: `${(d.minutes / maxMinutes) * 100}%` }} />
              <span>{Number(d.day.slice(8))}</span>
            </div>
          ))}
        </div>
        <p className="muted small chart-note">{tr("Minuten je Tag")}</p>
        <table className="sr-only">
          <caption>{tr("Minuten je Tag, letzte 14 Tage")}</caption>
          <thead>
            <tr>
              <th scope="col">{tr("Datum")}</th>
              <th scope="col">{tr("Minuten")}</th>
            </tr>
          </thead>
          <tbody>
            {stats.recentDays.map((d) => (
              <tr key={d.day}>
                <td>{new Date(`${d.day}T12:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "numeric" })}</td>
                <td>{d.minutes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <GoalPicker goal={goal} />

      <MenuList label={tr("Verlauf")}>
        <MenuRow
          icon={ICONS.list}
          title={tr("Alle Trainings")}
          value={tr("{n} gespeichert · zuletzt {date}", { n: trainings.length, date: fmtDate(last.date) })}
          onClick={() => setAll(true)}
        />
      </MenuList>
    </MainLayout>
  );
}

function GoalPicker({ goal }: { goal: number }) {
  return (
    <section className="card row-between goal-card">
      <b>{tr("Wochenziel")}</b>
      <div className="segmented mini" role="group" aria-label={tr("Wochenziel")}>
        {[2, 3, 4, 5].map((g) => (
          <button key={g} aria-pressed={g === goal} onClick={() => actions.updateSettings({ weeklyGoal: g })}>
            {g}×
          </button>
        ))}
      </div>
    </section>
  );
}

/** Noch kein Training: der Trainer und ein klarer erster Schritt statt lauter Nullen. */
function FirstDay() {
  const trainer = useApp((s) => s.settings.trainer);
  return (
    <MainLayout className="progress first-day">
      <h1 className="page-title">{tr("Fortschritt")}</h1>
      <img className="first-day-trainer" src={trainerPhoto(trainer)} alt="" />
      <div className="first-day-text">
        <h2>{tr("Hier wächst deine Serie")}</h2>
        <p>{tr("Nach dem ersten Training füllt sich dein Wochenring.")}</p>
        <button className="btn btn-primary" onClick={() => actions.navigate("programs")}>{tr("Erstes Training starten")}</button>
      </div>
    </MainLayout>
  );
}

/** Untermenü „Alle Trainings“: die gespeicherten Trainings, neueste zuerst. */
function History() {
  const trainings = useTrainings();
  return (
    <section aria-label={tr("Verlauf")}>
      <ul className="rep-list">
        {[...trainings].reverse().map((t) => (
          <li key={t.id}>
            {t.squat ? (
              <span className="rep-score" style={{ color: (t.squat.averageScore ?? 0) >= 70 ? "var(--motion)" : "var(--warning)" }}>{t.squat.averageScore ?? "–"}</span>
            ) : (
              <span className="rep-score">✓</span>
            )}
            <span style={{ flex: 1 }}>
              {t.squat ? `${t.squat.reps}/${t.squat.targetReps} ${tr("Kniebeugen")}` : tr(t.title ?? "")}
              <br />
              <span className="muted small">{fmtDate(t.date)}</span>
            </span>
            <span className="muted">{t.squat ? `+${t.points}` : tr("{minutes} Min", { minutes: t.minutes })}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
