import { useState } from "react";
import { ICONS, Icon, MainLayout, trainerPhoto } from "../components/common";
import { actions, useApp } from "../store";
import { phaseOf } from "../program/planner";
import { programView } from "../program/view";
import { useStage } from "./HomeScreen";
import { LevelDial } from "../components/LevelDial";
import { tr, trn } from "../i18n";

/** Kurzer Name je Stufe 1–10. */
const LEVEL_NAME = [tr("sehr leicht"), tr("sehr leicht"), tr("leicht"), tr("leicht"), tr("mittel"), tr("mittel"), tr("schwer"), tr("schwer"), tr("sehr schwer"), tr("sehr schwer")];

function levelNote(level: number): string {
  const o = level - 5;
  const head = tr("Stufe {level} – {x}", { level, x: LEVEL_NAME[level - 1] ?? "" });
  if (o === 0) return tr("{head}: so wie der Plan es vorsieht, normale Steigerung von Woche zu Woche.", { head });
  const n = Math.abs(o);
  const sets = o <= -3 ? tr(" und wo möglich ein Satz weniger") : o >= 3 ? tr(" und ein Satz mehr") : "";
  return o < 0
    ? tr("{head}: bis zu {n} {x} weniger und bis zu {x2} s kürzer halten als Stufe 5{sets}.", { head, n, x: trn(n, "Wiederholung", "Wiederholungen"), x2: n * 5, sets })
    : tr("{head}: {n} {x} mehr und {x2} s länger halten als Stufe 5{sets}.", { head, n, x: trn(n, "Wiederholung", "Wiederholungen"), x2: n * 5, sets });
}

/** Dein Programm: Steigerung über die Wochen, diese Woche, Schwierigkeit, neu starten. */
export function ProgramScreen() {
  const program = useApp((s) => s.program);
  const { trainer, backdrop } = useStage();
  // Rückfrage vor „Neu starten“ bzw. „Programm beenden“ (nur eine offen)
  const [confirm, setConfirm] = useState<"neu" | "ende" | null>(null);
  const [restarted, setRestarted] = useState(false);

  if (!program) {
    return (
      <MainLayout className="nx-program">
        <h1 className="page-title">{tr("Dein Programm")}</h1>
        <section className="card">
          <p>{tr("Du hast noch kein Programm. In einer Minute ist eins fertig – passend zu Ziel, Zeit und Körper.")}</p>
          <div className="actions">
            <button className="btn btn-primary" onClick={() => actions.navigate("planner")}>{tr("Programm erstellen")}</button>
            <button className="btn btn-ghost" onClick={() => actions.navigate("builder")}>{tr("Selbst bauen")}</button>
          </div>
        </section>
      </MainLayout>
    );
  }

  const v = programView(program);

  return (
    <MainLayout className="nx-program nx-program-hero">
      <section className="nx-prog-hero">
        <button className="nx-prog-back" aria-label={tr("Zurück zu Training")} onClick={() => actions.navigate("programs")}>
          <Icon d={ICONS.back} size={20} />{" "}{tr("Training")}
        </button>
        <img className="nx-prog-hero-bg" src={backdrop} alt="" />
        <img className="nx-prog-hero-trainer" src={trainerPhoto(trainer.id)} alt="" />
        <div className="nx-prog-hero-text">
          <span className="nx-kicker">{tr("{x} · mit {name}", { x: v.finished ? tr("Abgeschlossen") : tr("Woche {week} von {weeks}", { week: v.week, weeks: v.plan.weeks }), name: trainer.name })}</span>
          <h1>{v.name}</h1>
          <span className="nx-meta">{tr("{n}× pro Woche · ca. {minutes} Min · {done}/{total} Einheiten", { n: v.plan.weekdays.length, minutes: v.next.minutes, done: v.done, total: v.total })}</span>
        </div>
      </section>

      <section aria-labelledby="steigerung">
        <div className="row-between">
          <h2 id="steigerung" className="nx-section-title">{tr("So steigert sich dein Programm")}</h2>
          <span className="muted small">{tr("Umfang je Woche")}</span>
        </div>
        <div className="nx-loadbars" role="img" aria-label={tr("Umfang steigt von Woche 1 bis {weeks}; aktuell Woche {week}", { weeks: v.plan.weeks, week: v.week })}>
          {v.weekLoad.map((l, i) => {
            const w = i + 1;
            const cls = w < v.week || v.finished ? "done" : w === v.week ? "now" : "";
            return (
              <span key={w} className={`nx-loadbar ${cls} ph${phaseOf(v.plan, w)}`}>
                <span style={{ height: `${Math.round(18 + l * 70)}px` }} />
                <small>{tr("W{n}", { n: w })}</small>
              </span>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="diese-woche">
        <h2 id="diese-woche" className="nx-section-title">
          {v.finished ? tr("Letzte Woche") : tr("Diese Woche")}
        </h2>
        <ul className="nx-weeklist">
          {v.thisWeek.map((e) => (
            <li key={e.index} className={e.status}>
              <span className="nx-weeklist-dot" aria-hidden="true">
                {e.status === "done" ? <Icon d={ICONS.check} size={16} /> : e.status === "next" ? <Icon d={ICONS.play} size={14} /> : null}
              </span>
              <span className="nx-weeklist-text">
                <b>
                  {e.weekday} · {e.title}
                </b>
                <small>
                  {e.status === "done" ? tr("geschafft") : tr("Aufwärmen, {exercises} Übungen, Dehnen · {minutes} Min", { exercises: e.exercises, minutes: e.minutes }).replace(/ (?=\S+$)/, "\u00a0")}
                </small>
              </span>
              {e.status === "next" && (
                <button className="btn btn-primary nx-small-btn" onClick={() => actions.startProgramSession()}>{tr("Starten")}</button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="schwierigkeit">
        <h2 id="schwierigkeit" className="nx-section-title">{tr("Schwierigkeit")}</h2>
        <div className="card prog-level">
          <LevelDial value={program.level} names={LEVEL_NAME} onChange={(l) => actions.setProgramLevel(l)} />
          <p className="nx-note" role="status">{tr("{levelNote} Gilt ab der nächsten Einheit.", { levelNote: levelNote(program.level) })}</p>
        </div>
      </section>

      <div className="actions prog-end">
        {restarted && (
          <p className="nx-note good" role="status">{tr("Neu gestartet – du beginnst wieder bei Woche 1.")}</p>
        )}
        <button
          className="btn btn-ghost"
          onClick={() => {
            if (confirm === "neu") actions.restartProgram();
            setRestarted(confirm === "neu");
            setConfirm(confirm === "neu" ? null : "neu");
          }}
        >
          <Icon d={ICONS.restart} size={18} /> {confirm === "neu" ? tr("Wirklich ab Woche 1?") : tr("Neu starten")}
        </button>
        <button className="btn btn-ghost" onClick={() => actions.navigate("planner")}>
          <Icon d={ICONS.settings} size={18} />{" "}{tr("Neu planen")}
        </button>
        <button
          className="btn btn-ghost"
          onClick={() => {
            if (confirm !== "ende") return setConfirm("ende");
            actions.removeProgram();
            actions.navigate("programs");
          }}
        >
          {confirm === "ende" ? tr("Wirklich beenden?") : tr("Programm beenden")}
        </button>
      </div>
    </MainLayout>
  );
}
