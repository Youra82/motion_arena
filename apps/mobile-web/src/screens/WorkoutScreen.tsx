import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import { ICONS, Icon, trainerPhoto } from "../components/common";
import { buzz } from "../haptics";
import { actions, useApp } from "../store";
import { exerciseById } from "../program/catalog";
import { restAfter } from "../program/planner";
import { StepHead } from "../components/StepHead";
import { programView } from "../program/view";
import { avatarById } from "../render/avatars";
import { SHOW_DEMO } from "../demo-mode";
import { Sheet } from "../components/Sheet";
import { TrainingSettings } from "../components/TrainingSettings";
import { signal, tickLate } from "../signals";
import { doseText, blockLabel } from "../program/dose";
import { tr } from "../i18n";

/**
 * Laufendes Training: eine Übung nach der anderen. Jede Übung läuft live im Raum mit Trainer und Avatar: Kniebeugen
 * zählt die Kamera, die anderen Übungen führt der Raum mit Timer bzw. Takt und Signaltönen (GuidedRunner).
 */
export function WorkoutScreen() {
  const run = useApp((s) => s.workout);
  const program = useApp((s) => s.program);
  const trainer = avatarById(useApp((s) => s.settings.trainer));
  const rest = useApp((s) => s.settings.restSeconds);
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (!run) {
    return (
      <main className="nx-workout">
        <h1>{tr("Kein Training aktiv")}</h1>
        <button className="btn btn-primary" onClick={() => actions.home()}>{tr("Zur Startseite")}</button>
      </main>
    );
  }

  const finished = run.index >= run.steps.length;
  const total = run.steps.length;
  const doneSteps = run.steps.filter((s) => s.skipped || s.setsDone >= s.sets).length;

  return (
    <main className="nx-workout">
      <div className="nx-planner-top">
        <button className="nx-icon-btn" aria-label={tr("Training verlassen (bleibt gespeichert)")} onClick={() => actions.home()}>
          <Icon d={ICONS.back} />
        </button>
        <span className="nx-planner-count">
          {finished ? tr("Fertig") : tr("Übung {x} von {total}", { x: run.index + 1, total })}
        </span>
        {finished ? (
          <span style={{ width: 44 }} />
        ) : (
          <button className="nx-icon-btn" aria-label={tr("Trainingseinstellungen")} aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
            <Icon d={ICONS.settings} />
          </button>
        )}
      </div>
      <div className="nx-progressbar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneSteps} aria-label={tr("Fortschritt im Training")}>
        <span style={{ width: `${(doneSteps / total) * 100}%` }} />
      </div>

      {finished ? (
        <Finished title={tr(run.title)} origin={run.origin} counted={run.counted} programDone={program ? programView(program) : null} didSomething={run.steps.some((s) => s.setsDone > 0)} />
      ) : (
        <Current trainerId={trainer.id} settingsOpen={settingsOpen} closeSettings={() => setSettingsOpen(false)} />
      )}

      <section aria-labelledby="ablauf">
        <h2 id="ablauf" className="nx-section-title">
          {tr(run.title)}
        </h2>
        <ol className="nx-steps">
          {run.steps.map((s, i) => {
            const e = exerciseById(s.exerciseId)!;
            const state = s.skipped ? "skipped" : s.setsDone >= s.sets ? "done" : i === run.index ? "now" : "";
            return (
              <Fragment key={i}>
                <StepHead steps={run.steps} at={i} rest={rest} />
                <li className={state}>
                  <span className="nx-steps-dot" aria-hidden="true">
                    {state === "done" ? <Icon d={ICONS.check} size={14} /> : i + 1}
                  </span>
                  <span className="nx-steps-name">
                    {e.name}
                    {e.tracked && <em className="nx-cam">{tr("Kamera")}</em>}
                  </span>
                  <span className="nx-dose">
                    {state === "skipped" ? tr("übersprungen") : `${s.setsDone}/${s.sets} · ${s.reps ? tr("{reps} Wdh", { reps: s.reps }) : tr("{n} s", { n: s.seconds! })}`}
                  </span>
                </li>
              </Fragment>
            );
          })}
        </ol>
      </section>
    </main>
  );
}

const READY_SECONDS = 10;

/**
 * Aktuelle Übung. Automatischer Ablauf (Standard): Countdown → die Übung startet von selbst im Raum (Kniebeuge mit
 * Kamerazählung, sonst geführt mit Timer bzw. Takt) → Pause → nächster Satz. So muss man im Training nicht zum Handy
 * laufen. „Anhalten“ schaltet auf Hand-Betrieb.
 */
function Current({ trainerId, settingsOpen, closeSettings }: { trainerId: string; settingsOpen: boolean; closeSettings: () => void }) {
  const run = useApp((s) => s.workout)!;
  const auto = useApp((s) => s.settings.autoFlow);
  const restSeconds = useApp((s) => s.settings.restSeconds);
  const step = run.steps[run.index]!;
  const e = exerciseById(step.exerciseId)!;
  const setNo = step.setsDone + 1;
  /** Länge der laufenden Pause: nach einem Aufwärm-Schritt kürzer. */
  const before = step.setsDone ? step : run.steps[run.index - 1];
  const restTotal = before ? restAfter(before, restSeconds) : restSeconds;
  const beep = (kind: "tick" | "start") => {
    if (useApp.getState().settings.beeps) signal(kind);
    buzz(kind);
  };

  // „wait“ = Countdown/Pause, „manual“ = Hand-Betrieb
  const [phase, setPhase] = useState<"wait" | "manual">(auto ? "wait" : "manual");
  const [deadline, setDeadline] = useState(0); // 0 = noch nicht gestellt (erst arm() setzt die Zeit)
  const [resting, setResting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const spoken = useRef<number | null>(null);
  /** Beginn des Countdowns: in der ersten Sekunde kein Tick. */
  const armedAt = useRef(0);
  const setKey = `${run.index}:${step.setsDone}`;

  /** Countdown bis zum nächsten Satz starten (nach einem Satz: Pause, sonst kurz bereit machen). */
  const arm = () => {
    const rest = useApp.getState().restUntil;
    const isRest = rest !== null && rest > Date.now() + 1000;
    const dl = isRest ? rest : Date.now() + READY_SECONDS * 1000;
    setDeadline(dl);
    setResting(isRest);
    setNow(Date.now());
    spoken.current = null;
    armedAt.current = Date.now();
    setPhase("wait");
  };

  // Neuer Satz/neue Übung → zurücksetzen und (automatisch) Countdown starten
  useEffect(() => {
    if (auto) arm();
    else setPhase("manual");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setKey, auto]);

  /** Countdown vorbei (oder „Jetzt starten“): ab in den Raum, dort beginnt der Satz sofort – kein zweiter Countdown. */
  const begin = () => {
    useApp.setState({ restUntil: null });
    if (e.tracked) beep("start");
    actions.workoutLive("camera", true);
  };

  // Countdown-Uhr
  const fine = phase === "wait" && deadline > 0 && deadline - now < 11_000;
  useEffect(() => {
    if (phase !== "wait") return;
    const t = setInterval(() => setNow(Date.now()), fine ? 40 : 200);
    return () => clearInterval(t);
  }, [phase, fine]);
  const remain = Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => {
    if (phase !== "wait" || deadline === 0 || spoken.current === remain) return;
    spoken.current = remain;
    if (remain === 0) begin();
    else if (remain <= 10 && Date.now() - armedAt.current >= 900 && !tickLate(deadline - Date.now(), remain)) beep("tick");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remain, phase]);

  const stop = () => {
    setPhase("manual");
    useApp.setState({ restUntil: null });
  };

  return (
    <section className="nx-current" aria-labelledby="aktuelle-uebung">
      <div className="nx-current-visual">
        <img src={trainerPhoto(trainerId)} alt="" />
        <span className="nx-current-area">{e.tracked ? tr("Kamera zählt") : tr(e.area)}</span>
      </div>
      <p className="nx-kicker">{blockLabel(run) ?? tr("Satz {setNo} von {sets}", { setNo, sets: step.sets })}</p>
      <h1 id="aktuelle-uebung">{e.name}</h1>
      <p className="nx-big-dose">{doseText(step)}</p>

      {phase === "wait" && (
        <div className={`nx-auto${resting ? " rest" : ""}`} role="timer" aria-label={tr("{x} in {remain} Sekunden", { x: resting ? tr("Pause") : tr("Start"), remain })}>
          <div className="nx-auto-ring" style={{ "--p": `${Math.min(1, remain / (resting ? Math.max(restTotal, remain) : READY_SECONDS))}` } as CSSProperties}>
            <b>{remain}</b>
            <small>s</small>
          </div>
          <div className="nx-auto-text">
            <strong>{resting ? tr("Pause") : tr("Gleich geht’s los")}</strong>
            <span>{e.tracked ? tr("Dann startet die Kamera") : step.seconds ? tr("Dann geht’s in den Raum – mit Timer") : tr("Dann geht’s in den Raum – gezählt wird im Takt des Trainers")}</span>
          </div>
          <div className="nx-auto-actions">
            <button className="btn btn-primary" onClick={begin}>{tr("Jetzt starten")}</button>
            <button className="btn btn-ghost" onClick={stop}>{tr("Anhalten")}</button>
          </div>
        </div>
      )}

      <ol className="nx-cues">
        {e.cues.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      {/* Hauptknopf je Übungsart – während des Countdowns übernimmt „Jetzt starten“ diese Rolle (kein doppelter Start) */}
      {phase !== "wait" && (
        <div className="nx-current-actions">
          <button className="btn btn-primary nx-wide" onClick={() => actions.workoutLive("camera")}>
            <Icon d={e.tracked ? ICONS.camera : ICONS.play} size={18} /> {e.tracked ? tr("Mit Kamera zählen") : tr("Im Raum trainieren")}
          </button>
          {SHOW_DEMO && (
            <button className="btn btn-ghost" onClick={() => actions.workoutLive("demo")}>{tr("Demo")}</button>
          )}
        </div>
      )}

      {/* Nebenwege, klein in einer Zeile */}
      <div className="nx-current-links">
        <button className="link-btn" onClick={() => actions.workoutSetDone()}>
          {e.tracked ? tr("Ohne Kamera abhaken") : tr("Satz erledigt")}
        </button>
        <button className="link-btn" onClick={() => actions.workoutSkip()}>{tr("Übung überspringen")}</button>
      </div>

      {auto && phase === "manual" && (
        <button className="btn btn-ghost nx-wide" onClick={arm}>{tr("Automatisch weiter ab hier")}</button>
      )}

      {settingsOpen && (
        <Sheet title={tr("Trainingseinstellungen")} onClose={closeSettings}>
          <TrainingSettings
            onRestChange={(r) => {
              // läuft gerade eine Pause: mit der neuen Länge neu beginnen (beim Drehen nicht ständig neu)
              if (phase === "wait" && resting) {
                setDeadline(Date.now() + r * 1000);
                useApp.setState({ restUntil: Date.now() + r * 1000 });
              }
            }}
          />
        </Sheet>
      )}
    </section>
  );
}

function Finished({
  title,
  origin,
  counted,
  programDone,
  didSomething,
}: {
  title: string;
  origin: "program" | "custom" | "single";
  counted: boolean;
  programDone: ReturnType<typeof programView> | null;
  didSomething: boolean;
}) {
  return (
    <section className="nx-finished" aria-live="polite">
      <span className="nx-finished-badge" aria-hidden="true">
        <Icon d={ICONS.check} size={40} />
      </span>
      <h1>{didSomething ? tr("Geschafft!") : tr("Training beendet")}</h1>
      <p>
        {origin === "program" && programDone && counted && didSomething
          ? tr("{title} – Einheit {done} von {total} erledigt.", { title, done: programDone.done, total: programDone.total })
          : didSomething
            ? tr("{title} ist erledigt.", { title })
            : tr("{title} – alle Übungen übersprungen, die Einheit zählt nicht.", { title })}
      </p>
      <div className="actions">
        <button className="btn btn-primary" onClick={() => actions.endWorkout()}>{tr("Fertig")}</button>
        {origin === "program" && (
          <button
            className="btn btn-ghost"
            onClick={() => {
              actions.endWorkout();
              actions.navigate("program");
            }}
          >{tr("Zum Programm")}</button>
        )}
      </div>
    </section>
  );
}
