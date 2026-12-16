import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ICONS, Icon, trainerPhoto } from "../components/common";
import { actions, useApp } from "../store";
import { exerciseById } from "../program/catalog";
import { programView } from "../program/view";
import { avatarById } from "../render/avatars";
import { SHOW_DEMO } from "../demo-mode";
import { Sheet } from "../components/Sheet";
import { TrainingSettings } from "../components/TrainingSettings";
import { signal, tickLate } from "../signals";
import { say, stopVoice, voiceBusy } from "../voice";
import { doseText, restParts, whatParts } from "../voice-phrases";

/**
 * Laufendes Training: eine Übung nach der anderen. Jede Übung läuft live im Raum mit Trainer und Avatar: Kniebeugen
 * zählt die Kamera, die anderen Übungen führt der Raum mit Timer bzw. Takt und Stimme (GuidedRunner).
 */
export function WorkoutScreen() {
  const run = useApp((s) => s.workout);
  const program = useApp((s) => s.program);
  const trainer = avatarById(useApp((s) => s.settings.trainer));
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (!run) {
    return (
      <main className="nx-workout">
        <h1>Kein Training aktiv</h1>
        <button className="btn btn-primary" onClick={() => actions.home()}>
          Zur Startseite
        </button>
      </main>
    );
  }

  const finished = run.index >= run.steps.length;
  const total = run.steps.length;
  const doneSteps = run.steps.filter((s) => s.skipped || s.setsDone >= s.sets).length;

  return (
    <main className="nx-workout">
      <div className="nx-planner-top">
        <button className="nx-icon-btn" aria-label="Training verlassen (bleibt gespeichert)" onClick={() => actions.home()}>
          <Icon d={ICONS.back} />
        </button>
        <span className="nx-planner-count">
          {finished ? "Fertig" : `Übung ${run.index + 1} von ${total}`}
        </span>
        {finished ? (
          <span style={{ width: 44 }} />
        ) : (
          <button className="nx-icon-btn" aria-label="Trainingseinstellungen" aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
            <Icon d={ICONS.settings} />
          </button>
        )}
      </div>
      <div className="nx-progressbar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneSteps} aria-label="Fortschritt im Training">
        <span style={{ width: `${(doneSteps / total) * 100}%` }} />
      </div>

      {finished ? (
        <Finished title={run.title} origin={run.origin} counted={run.counted} programDone={program ? programView(program) : null} didSomething={run.steps.some((s) => s.setsDone > 0)} />
      ) : (
        <Current trainerId={trainer.id} settingsOpen={settingsOpen} closeSettings={() => setSettingsOpen(false)} />
      )}

      <section aria-labelledby="ablauf">
        <h2 id="ablauf" className="nx-section-title">
          {run.title}
        </h2>
        <ol className="nx-steps">
          {run.steps.map((s, i) => {
            const e = exerciseById(s.exerciseId)!;
            const state = s.skipped ? "skipped" : s.setsDone >= s.sets ? "done" : i === run.index ? "now" : "";
            return (
              <li key={s.exerciseId} className={state}>
                <span className="nx-steps-dot" aria-hidden="true">
                  {state === "done" ? <Icon d={ICONS.check} size={14} /> : i + 1}
                </span>
                <span className="nx-steps-name">
                  {e.name}
                  {e.tracked && <em className="nx-cam">Kamera</em>}
                </span>
                <span className="nx-dose">
                  {state === "skipped" ? "übersprungen" : `${s.setsDone}/${s.sets} · ${s.reps ? `${s.reps} Wdh` : `${s.seconds} s`}`}
                </span>
              </li>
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
  const speak = (t: string | string[]) => {
    if (useApp.getState().settings.voice) say(t);
  };
  /** Ticken/Startton (nicht über eine laufende Ansage). */
  const beep = (kind: "tick" | "start") => {
    if (!useApp.getState().settings.beeps || (kind === "tick" && voiceBusy())) return;
    signal(kind);
  };

  // „wait“ = Countdown/Pause, „manual“ = Hand-Betrieb
  const [phase, setPhase] = useState<"wait" | "manual">(auto ? "wait" : "manual");
  const [deadline, setDeadline] = useState(0); // 0 = noch nicht gestellt (erst arm() setzt die Zeit)
  const [resting, setResting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const spoken = useRef<number | null>(null);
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
    setPhase("wait");
    const what = whatParts(e.name, step);
    speak(isRest ? restParts(Math.round((dl - Date.now()) / 1000), what) : ["Als Nächstes:", ...what]);
  };

  // Neuer Satz/neue Übung → zurücksetzen und (automatisch) Countdown starten
  useEffect(() => {
    if (auto) arm();
    else setPhase("manual");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setKey, auto]);

  /** Satz beginnen: ab in den Raum (Kniebeuge zählt die Kamera, sonst führt der Raum selbst mit Countdown). */
  const begin = () => {
    useApp.setState({ restUntil: null });
    if (e.tracked) beep("start");
    actions.workoutLive("camera");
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
    else if (remain <= 10 && !tickLate(deadline - Date.now(), remain)) beep("tick");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remain, phase]);

  const stop = () => {
    setPhase("manual");
    useApp.setState({ restUntil: null });
    stopVoice();
  };

  return (
    <section className="nx-current" aria-labelledby="aktuelle-uebung">
      <div className="nx-current-visual">
        <img src={trainerPhoto(trainerId)} alt="" />
        <span className="nx-current-area">{e.tracked ? "Kamera zählt" : e.area}</span>
      </div>
      <p className="nx-kicker">
        Satz {setNo} von {step.sets}
      </p>
      <h1 id="aktuelle-uebung">{e.name}</h1>
      <p className="nx-big-dose">{doseText(step)}</p>

      {phase === "wait" && (
        <div className={`nx-auto${resting ? " rest" : ""}`} role="timer" aria-label={`${resting ? "Pause" : "Start"} in ${remain} Sekunden`}>
          <div className="nx-auto-ring" style={{ "--p": `${Math.min(1, remain / (resting ? Math.max(restSeconds, remain) : READY_SECONDS))}` } as CSSProperties}>
            <b>{remain}</b>
            <small>s</small>
          </div>
          <div className="nx-auto-text">
            <strong>{resting ? "Pause" : "Gleich geht’s los"}</strong>
            <span>{e.tracked ? "Dann startet die Kamera" : step.seconds ? "Dann geht’s in den Raum – mit Timer" : "Dann geht’s in den Raum – gezählt wird im Takt des Trainers"}</span>
          </div>
          <div className="nx-auto-actions">
            <button className="btn btn-primary" onClick={begin}>
              Jetzt starten
            </button>
            <button className="btn btn-ghost" onClick={stop}>
              Anhalten
            </button>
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
            <Icon d={e.tracked ? ICONS.camera : ICONS.play} size={18} /> {e.tracked ? "Mit Kamera zählen" : "Im Raum trainieren"}
          </button>
          {SHOW_DEMO && (
            <button className="btn btn-ghost" onClick={() => actions.workoutLive("demo")}>
              Demo
            </button>
          )}
        </div>
      )}

      {/* Nebenwege, klein in einer Zeile */}
      <div className="nx-current-links">
        <button className="link-btn" onClick={() => actions.workoutSetDone()}>
          {e.tracked ? "Ohne Kamera abhaken" : "Satz erledigt"}
        </button>
        <button className="link-btn" onClick={() => actions.workoutSkip()}>
          Übung überspringen
        </button>
      </div>

      {auto && phase === "manual" && (
        <button className="btn btn-ghost nx-wide" onClick={arm}>
          Automatisch weiter ab hier
        </button>
      )}

      {settingsOpen && (
        <Sheet title="Trainingseinstellungen" onClose={closeSettings}>
          <TrainingSettings
            onRestChange={(r) => {
              // läuft gerade eine Pause: mit der neuen Länge neu beginnen (ohne erneute Ansage beim Drehen)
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
  useEffect(() => {
    if (useApp.getState().settings.voice) say(didSomething ? "Geschafft! Training beendet. Stark gemacht." : "Training beendet.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section className="nx-finished" aria-live="polite">
      <span className="nx-finished-badge" aria-hidden="true">
        <Icon d={ICONS.check} size={40} />
      </span>
      <h1>{didSomething ? "Geschafft!" : "Training beendet"}</h1>
      <p>
        {title}
        {origin === "program" && programDone && counted && didSomething
          ? ` – Einheit ${programDone.done} von ${programDone.total} erledigt.`
          : didSomething
            ? " ist erledigt."
            : " – alle Übungen übersprungen, die Einheit zählt nicht."}
      </p>
      <div className="actions">
        <button className="btn btn-primary" onClick={() => actions.endWorkout()}>
          Fertig
        </button>
        {origin === "program" && (
          <button
            className="btn btn-ghost"
            onClick={() => {
              actions.endWorkout();
              actions.navigate("program");
            }}
          >
            Zum Programm
          </button>
        )}
      </div>
    </section>
  );
}
