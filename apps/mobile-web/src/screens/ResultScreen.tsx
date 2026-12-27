import { summarize } from "@motion-arena/motion-scoring";
import { useEffect, useState } from "react";
import { actions, useApp } from "../store";
import { tr } from "../i18n";

const BACK_SECONDS = 5;

export function ResultScreen() {
  const session = useApp((s) => s.session);
  const source = useApp((s) => s.source);
  const s = summarize(session);
  // Teil eines laufenden Trainings (Programm/eigenes Training)? Dann geht es von hier zur nächsten Übung.
  const inWorkout = useApp((st) => !!st.workout && st.workout.index < st.workout.steps.length);
  // Automatischer Ablauf: nach einem gezählten Satz von selbst zurück ins Training (Pause, dann nächster Satz)
  const auto = useApp((st) => st.settings.autoFlow);
  const autoBack = inWorkout && auto && source === "camera" && s.reps > 0;
  const [stay, setStay] = useState(false);
  const [back, setBack] = useState(BACK_SECONDS);
  useEffect(() => {
    if (!autoBack || stay) return;
    if (back <= 0) {
      actions.returnToWorkout(true);
      return;
    }
    const t = setTimeout(() => setBack((b) => b - 1), 1000);
    return () => clearTimeout(t);
  }, [autoBack, stay, back]);

  const stats: Array<[string, string]> = [
    [tr("Wiederholungen"), `${s.reps} / ${s.targetReps}`],
    [tr("Punkte"), String(s.points)],
    [tr("Ø Bewertung"), s.averageScore === null ? "–" : `${s.averageScore}/100`],
    [tr("Beste Combo"), s.bestCombo ? `×${s.bestCombo}` : "–"],
    [tr("Aktive Zeit"), `${Math.floor(s.activeSeconds / 60)}:${String(s.activeSeconds % 60).padStart(2, "0")}`],
    [tr("Nicht gezählt"), String(s.failedAttempts)],
  ];

  return (
    <main className="result">
      <p className="eyebrow">{tr("Ergebnis · Kniebeugen{x}", { x: source === "demo" ? " · DEMO" : "" })}</p>
      <h1>{s.reps >= s.targetReps ? tr("Ziel erreicht") : tr("Training beendet")}</h1>

      {autoBack && !stay && (
        <div className="result-auto" role="status">
          <span>{tr("Satz gezählt · weiter im Training in {back} s", { back })}</span>
          <button className="btn btn-ghost" style={{ minHeight: 40 }} onClick={() => setStay(true)}>{tr("Hier bleiben")}</button>
        </div>
      )}

      <div className="stats">
        {stats.map(([label, value]) => (
          <div className="card" key={label}>
            <div className="stat-value">{value}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>

      {s.trackingInterruptions > 0 && (
        <p className="muted">{tr("{trackingInterruptions}× war der Körper nicht sicher erkennbar – diese Momente wurden nicht gewertet.", { trackingInterruptions: s.trackingInterruptions })}</p>
      )}

      {session.reps.length > 0 && (
        <section>
          <p className="eyebrow">{tr("Wiederholungen")}</p>
          <ul className="rep-list">
            {session.reps.map((r) => (
              <li key={r.rep.index}>
                <span className="rep-score" style={{ color: r.score.total >= 70 ? "var(--motion)" : "var(--warning)" }}>
                  {r.score.total}
                </span>
                <span style={{ flex: 1 }}>{r.score.feedback.map((f) => tr(f)).join(" · ")}</span>
                <span className="muted">+{r.points}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="actions">
        {inWorkout && (
          <button className="btn btn-primary" onClick={() => actions.returnToWorkout(s.reps > 0 && source === "camera")}>
            {s.reps > 0 && source === "camera" ? tr("Satz zählen · weiter im Training") : tr("Zurück zum Training")}
          </button>
        )}
        <button className={inWorkout ? "btn btn-ghost" : "btn btn-primary"} onClick={() => actions.openLive(source, session.targetReps)}>{tr("Nochmal")}</button>
        <button className="btn btn-ghost" onClick={() => actions.home()}>{tr("Zur Startseite")}</button>
      </div>

      <p className="disclaimer">{tr("Alle Werte sind Schätzungen aus dem Kamerabild (Tiefe, Tempo, Links/Rechts-Gleichmäßigkeit, Rumpfneigung bei seitlicher Ansicht). Die Kamera misst keine Muskelkraft und ersetzt keine medizinische oder trainerische Beurteilung.")}</p>
    </main>
  );
}
