import { useState } from "react";
import type { AgeGroup, CheckPain } from "@motion-arena/motion-scoring";
import { CHECK_AREAS } from "@motion-arena/motion-scoring";
import { ICONS, Icon, MainLayout } from "../components/common";
import { MenuList, MenuRow, SubHead } from "../components/Menu";
import { levelHue } from "../components/LevelDial";
import { actions, useApp, type Source } from "../store";
import { SHOW_DEMO } from "../demo-mode";
import type { CheckEntry } from "../persist";
import { AREA_LABEL, checkWorkout, evaluate, finding, rating, worthSeeingDoctor } from "../program/check";
import { exerciseById } from "../program/catalog";
import { doseText } from "../program/dose";

const AGES: Array<[AgeGroup, string]> = [["u40", "unter 40"], ["40-59", "40–59"], ["60+", "60+"]];
const PAINS: Array<[CheckPain, string]> = [["keine", "Keine"], ["knie", "Knie"], ["ruecken", "Rücken"], ["schultern", "Schultern"]];
const TESTS: Array<[string, string]> = [
  ["Haltung", "von vorn und von der Seite"],
  ["Schultern", "wie weit die Arme nach oben kommen"],
  ["Beinkraft", "Kniebeugen in 30 Sekunden"],
  ["Gleichgewicht", "auf einem Bein stehen, links und rechts"],
];

/** Körperanalyse – Unterseite von „Heute“: geführter Körper-Check, Ergebnis mit Empfehlung und passendem Training. */
export function AnalysisScreen() {
  const checks = useApp((s) => s.checks);
  const target = useApp((s) => s.targetReps);
  const [again, setAgain] = useState(false);
  const last = checks.at(-1);
  return (
    <MainLayout className="nx-library">
      <SubHead title="Körperanalyse" onBack={() => (again ? setAgain(false) : actions.navigate("home"))} backLabel={again ? "Zurück zum Ergebnis" : "Zurück zu Heute"} />
      {last && !again ? <CheckResultView entry={last} previous={checks.at(-2)} onAgain={() => setAgain(true)} /> : <CheckStart />}
      <MenuList label="Weitere Analyse">
        <MenuRow icon={ICONS.analysis} title="Muskeln live ansehen" value="Frei bewegen – zeigt grob, was arbeitet" onClick={() => actions.openLive("camera", target, "analysis")} />
      </MenuList>
      {SHOW_DEMO && (
        <button className="link-btn" onClick={() => actions.openLive("demo", target, "analysis")}>
          Analyse-Demo ohne Kamera
        </button>
      )}
    </MainLayout>
  );
}

function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: Array<[T, string]>; onPick: (v: T) => void }) {
  return (
    <div className="check-choice">
      <span className="muted small">{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        {options.map(([id, text]) => (
          <button key={id} aria-pressed={id === value} onClick={() => onPick(id)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function CheckStart() {
  const saved = useApp((s) => s.checkProfile);
  const programPain = useApp((s) => s.program?.answers.pain);
  const hasCheck = useApp((s) => s.checks.length > 0);
  const [age, setAge] = useState(saved.age);
  const [pain, setPain] = useState<CheckPain>(hasCheck ? saved.pain : (programPain ?? saved.pain));
  const start = (source: Source) => actions.startCheck(source, { age, pain });
  return (
    <>
      <section className="card check-start" aria-label="Körper-Check">
        <h2>Körper-Check</h2>
        <p className="muted">
          Rund 3 Minuten, ohne Geräte. Der Trainer macht jeden Test vor, Töne sagen dir Start und Ende. Danach weißt du, welche
          Schwierigkeit zu dir passt und welche Übungen dir am meisten bringen.
        </p>
        <ol className="check-tests">
          {TESTS.map(([name, text]) => (
            <li key={name}>
              <b>{name}</b>
              <small>{text}</small>
            </li>
          ))}
        </ol>
        <Choice label="Alter" value={age} options={AGES} onPick={setAge} />
        <Choice label="Beschwerden" value={pain} options={PAINS} onPick={setPain} />
        <p className="nx-note warn">
          Bei Schwindel, Schmerzen in der Brust, frischer Verletzung oder Operation bitte nicht machen, sondern erst ärztlich abklären.
          Sobald etwas wehtut: aufhören.
        </p>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => start("camera")}>
            Körper-Check starten
          </button>
          {SHOW_DEMO && (
            <button className="link-btn" onClick={() => start("demo")}>
              Check-Demo ohne Kamera
            </button>
          )}
        </div>
      </section>
      <details className="card tips-card">
        <summary>So klappt die Erkennung</summary>
        <ul className="tips">
          <li>Handy senkrecht und etwa auf Hüfthöhe aufstellen, 2–3 m Abstand.</li>
          <li>Ganzer Körper im Bild – Kopf bis Füße, auch mit gestreckten Armen.</li>
          <li>Gutes Licht von vorne, eng anliegende Kleidung hilft.</li>
          <li>Neben etwas Festem stehen, falls du auf einem Bein wackelst.</li>
        </ul>
      </details>
    </>
  );
}

const dateText = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long" });

function CheckResultView({ entry, previous, onAgain }: { entry: CheckEntry; previous?: CheckEntry; onAgain: () => void }) {
  const program = useApp((s) => s.program);
  const saveFailed = useApp((s) => s.checkSaveFailed);
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState(false);
  const ev = evaluate(entry);
  const before = previous ? evaluate(previous) : null;
  const steps = checkWorkout(ev.focus.length ? ev.focus : [...CHECK_AREAS].filter((a) => ev.scores[a] !== null).sort((a, b) => ev.scores[a]! - ev.scores[b]!), entry.pain, ev.level);
  const names = steps.map((s) => exerciseById(s.exerciseId)!);
  return (
    <>
      <section className="card check-result" aria-label="Ergebnis">
        <div className="check-total">
          <div className="check-score" style={{ "--p": `${ev.total ?? 0}%` } as React.CSSProperties}>
            <b>{ev.total ?? "–"}</b>
            <small>von 100</small>
          </div>
          <div>
            <p className="eyebrow">Check vom {dateText(entry.date)}</p>
            {ev.level !== null ? (
              <h2>
                Deine Schwierigkeit: <span style={{ color: `hsl(${levelHue(ev.level, 10)} 68% 62%)` }}>Stufe {ev.level}</span>
              </h2>
            ) : (
              <h2>Noch keine Empfehlung – dafür braucht es den Beintest</h2>
            )}
            {before?.total != null && ev.total !== null && (
              <p className="muted small">
                {ev.total === before.total ? "Gleich wie beim letzten Mal" : `${Math.abs(ev.total - before.total)} Punkte ${ev.total > before.total ? "besser" : "weniger"} als beim letzten Mal`}
              </p>
            )}
          </div>
        </div>
        {ev.level !== null &&
          (program ? (
            program.level === ev.level ? (
              <p className="nx-note good">Dein Programm läuft schon auf dieser Stufe.</p>
            ) : (
              <button className="btn btn-primary" onClick={() => actions.setProgramLevel(ev.level!)}>
                Stufe {ev.level} für mein Programm übernehmen
              </button>
            )
          ) : (
            <>
              <p className="muted small">Neue Programme starten ab jetzt auf dieser Stufe.</p>
              <button className="btn btn-primary" onClick={() => actions.navigate("programs")}>
                Programm wählen
              </button>
            </>
          ))}
        {saveFailed && (
          <p className="error-text" role="alert">
            Das Ergebnis konnte nicht gespeichert werden – es gilt nur bis zum Schließen der App.
          </p>
        )}
      </section>

      <section className="card" aria-label="Bereiche">
        <ul className="check-areas">
          {CHECK_AREAS.map((a) => {
            const score = ev.scores[a];
            const rate = rating(score);
            const f = finding(a, entry.data);
            const delta = before && score !== null && before.scores[a] !== null ? score - before.scores[a]! : 0;
            return (
              <li key={a} className={rate.tone}>
                <div className="row-between">
                  <b>{AREA_LABEL[a]}</b>
                  <span className="check-rate">
                    {rate.text}
                    {delta !== 0 && ` ${delta > 0 ? "▲" : "▼"} ${Math.abs(delta)}`}
                  </span>
                </div>
                <div className="check-bar" aria-hidden="true">
                  <span style={{ width: `${score ?? 0}%` }} />
                </div>
                {f.value && <small>{f.value}</small>}
                {f.note && <small className="check-note">{f.note}</small>}
              </li>
            );
          })}
        </ul>
        {worthSeeingDoctor(entry.data) && (
          <p className="nx-note warn">Ein Wert ist auffällig. Ist das neu oder tut etwas weh, lass es ärztlich oder physiotherapeutisch anschauen.</p>
        )}
        <p className="nx-note">Einschätzung aus dem Kamerabild, keine ärztliche Untersuchung.</p>
      </section>

      {steps.length > 0 && (
        <section className="card check-help" aria-label="Passendes Training">
          <h2>Das bringt dir am meisten</h2>
          <ul className="check-ex">
            {names.map((e, i) => (
              <li key={e.id}>
                <img src={`${import.meta.env.BASE_URL}menu/uebungen/${e.id}.webp`} alt="" loading="lazy" />
                <span>
                  <b>{e.name}</b>
                  <small>{doseText(steps[i]!)}</small>
                </span>
              </li>
            ))}
          </ul>
          <button className="btn btn-primary" onClick={() => actions.startSteps("Dein Ausgleich", steps)}>
            <Icon d={ICONS.play} size={16} /> Jetzt trainieren
          </button>
        </section>
      )}

      <div className="actions prog-end">
        <button className="btn btn-ghost" onClick={onAgain}>
          <Icon d={ICONS.restart} size={18} /> Check wiederholen
        </button>
        <button
          className="btn btn-ghost"
          onClick={() => {
            if (!confirm) return setConfirm(true);
            setFailed(!actions.clearChecks());
            setConfirm(false);
          }}
        >
          {confirm ? "Wirklich alle Checks löschen?" : "Ergebnisse löschen"}
        </button>
        {failed && (
          <p className="error-text" role="alert">
            Löschen hat nicht geklappt – der Browser verweigert den Zugriff auf den Speicher.
          </p>
        )}
      </div>
    </>
  );
}
