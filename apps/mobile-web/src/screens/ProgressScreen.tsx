import { challenge30, progressStats, weekPlan } from "@motion-arena/motion-scoring";
import { useState } from "react";
import { ICONS, MainLayout } from "../components/common";
import { MenuList, MenuRow, SubHead } from "../components/Menu";
import { actions, useApp } from "../store";
import { locale, tr, trn } from "../i18n";

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { weekday: "short", day: "2-digit", month: "2-digit" }) +
  " · " +
  new Date(iso).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });

/** Fortschritt: Trainingsplan (Woche), 30-Tage-Challenge, Kennzahlen; der Verlauf ist ein Untermenü. */
const DAY_NAMES: Record<string, string> = {
  Mo: tr("Montag"), Di: tr("Dienstag"), Mi: tr("Mittwoch"), Do: tr("Donnerstag"), Fr: tr("Freitag"), Sa: tr("Samstag"), So: tr("Sonntag"),
};

export function ProgressScreen() {
  const history = useApp((s) => s.history);
  const goal = useApp((s) => s.settings.weeklyGoal);
  const now = new Date();
  const stats = progressStats(history, now, 14);
  const plan = weekPlan(history, now, goal);
  const ch = challenge30(history, now);
  const maxReps = Math.max(1, ...stats.recentDays.map((d) => d.reps));
  const [all, setAll] = useState(false);

  if (all) {
    return (
      <MainLayout className="progress">
        <SubHead title={tr("Alle Trainings")} onBack={() => setAll(false)} backLabel={tr("Zurück zu Fortschritt")} />
        <History />
      </MainLayout>
    );
  }

  const last = history[history.length - 1];
  return (
    <MainLayout className="progress">
      <h1 className="page-title">{tr("Fortschritt")}</h1>

      <section className="card" aria-label={tr("Trainingsplan")}>
        <div className="row-between">
          <p className="eyebrow">{tr("Trainingsplan diese Woche")}</p>
          <span className="small">{tr("{done}/{goal} Tage", { done: plan.done, goal: plan.goal })}</span>
        </div>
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
        <div className="row-between small">
          <span className="muted">{tr("Wochenziel")}</span>
          <div className="segmented mini" role="group" aria-label={tr("Wochenziel")}>
            {[2, 3, 4, 5].map((g) => (
              <button key={g} aria-pressed={g === goal} onClick={() => actions.updateSettings({ weeklyGoal: g })}>
                {g}×
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card challenge-card" aria-label={tr("Challenge")}>
        <p className="eyebrow">{tr("Challenge")}</p>
        <h2>{tr(ch.title)}</h2>
        <p className="muted">{tr("An {goalDays} von {n} Tagen trainieren{x}", { goalDays: ch.goalDays, n: ch.length, x: ch.completed ? tr(" – geschafft! 🎉") : "" })}</p>
        <div className="bar">
          <div className="bar-fill" style={{ width: `${ch.progress * 100}%` }} />
        </div>
        <div className="row-between small">
          <span>{ch.day ? tr("Tag {day} von {n}", { day: ch.day, n: ch.length }) : tr("Startet mit deinem ersten Training")}</span>
          <span>{tr("{trainedDays}/{goalDays} Tage", { trainedDays: ch.trainedDays, goalDays: ch.goalDays })}</span>
        </div>
      </section>

      <section className="stats" aria-label={tr("Kennzahlen")}>
        {(
          [
            [tr("Trainings"), stats.totalTrainings],
            [tr("Wiederholungen"), stats.totalReps],
            [tr("Punkte"), stats.totalPoints],
            [tr("Serie"), `${stats.streakDays} ${trn(stats.streakDays, "Tag", "Tage")}`],
          ] as Array<[string, string | number]>
        ).map(([label, value]) => (
          <div className="card" key={label}>
            <div className="stat-value">{value}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </section>

      <section className="card" aria-label={tr("Letzte 14 Tage")}>
        <p className="eyebrow">{tr("Wiederholungen – letzte 14 Tage")}</p>
        <div className="chart" aria-hidden="true">
          {stats.recentDays.map((d) => (
            <div key={d.day} className="chart-col" title={tr("{day}: {reps} Wiederholungen", { day: d.day, reps: d.reps })}>
              <div className="chart-bar" style={{ height: `${(d.reps / maxReps) * 100}%` }} />
              <span>{Number(d.day.slice(8))}</span>
            </div>
          ))}
        </div>
        <table className="sr-only">
          <caption>{tr("Wiederholungen pro Tag, letzte 14 Tage")}</caption>
          <thead>
            <tr>
              <th scope="col">{tr("Datum")}</th>
              <th scope="col">{tr("Wiederholungen")}</th>
            </tr>
          </thead>
          <tbody>
            {stats.recentDays.map((d) => (
              <tr key={d.day}>
                <td>{new Date(`${d.day}T12:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "numeric" })}</td>
                <td>{d.reps}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <MenuList label={tr("Verlauf")}>
        <MenuRow
          icon={ICONS.list}
          title={tr("Alle Trainings")}
          value={last ? tr("{n} gespeichert · zuletzt {date}", { n: history.length, date: fmtDate(last.date) }) : tr("Noch keine Trainings gespeichert")}
          onClick={() => setAll(true)}
        />
      </MenuList>
    </MainLayout>
  );
}

/** Untermenü „Alle Trainings“: die gespeicherten Trainings, neueste zuerst. */
function History() {
  const history = useApp((s) => s.history);
  return (
    <section aria-label={tr("Verlauf")}>
      {history.length === 0 ? (
        <p className="muted">{tr("Noch keine Trainings gespeichert. Demo-Durchläufe zählen nicht.")}</p>
      ) : (
        <ul className="rep-list">
          {[...history]
            .reverse()
            .map((e) => (
              <li key={e.id}>
                <span className="rep-score" style={{ color: (e.averageScore ?? 0) >= 70 ? "var(--motion)" : "var(--warning)" }}>
                  {e.averageScore ?? "–"}
                </span>
                <span style={{ flex: 1 }}>
                  {e.reps}/{e.targetReps}{" "}{tr("Kniebeugen")}
                  <br />
                  <span className="muted small">{fmtDate(e.date)}</span>
                </span>
                <span className="muted">+{e.points}</span>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
