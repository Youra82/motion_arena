import { useEffect, useRef, useState } from "react";
import { actions, useApp, type GuidedView } from "../store";
import { exerciseById } from "../program/catalog";
import { PACE_SECONDS } from "../program/planner";
import { sideSwitchMs } from "../program/sides";
import { say, stopVoice } from "../voice";

/** Im Raum: kurz in Position gehen, bevor der Satz startet. */
export const GUIDED_READY_SECONDS = 5;

type Phase = GuidedView["phase"];

const doseText = (st: { reps?: number; seconds?: number }) =>
  st.reps ? `${st.reps} ${st.reps === 1 ? "Wiederholung" : "Wiederholungen"}` : `${st.seconds} Sekunden`;

/**
 * Geführte Übung im Raum (alles außer der Kniebeuge, die die Kamera zählt): Bereitmachen → Timer bzw. Takt mit Stimme
 * → Pause → nächster Satz, ohne den Raum zu verlassen. Alle Zeiten hängen an festen Zeitpunkten (Date.now), Pause
 * verschiebt sie – so laufen Anzeige, Stimme und Fernseher gleich. Die Anzeige selbst zeigt das HUD (`guidedView`).
 */
export function GuidedRunner() {
  const run = useApp((s) => s.workout);
  const auto = useApp((s) => s.settings.autoFlow);
  const engineReady = useApp((s) => s.engineStatus === "running");
  const step = run && run.index < run.steps.length ? run.steps[run.index]! : null;
  const e = step ? exerciseById(step.exerciseId) : undefined;

  const [phase, setPhase] = useState<Phase>("ready");
  /** Satz, zu dem `phase` gehört: beim Wechsel zur nächsten Übung gilt die alte Phase nicht mehr (sonst wäre z. B. der
   *  Takt der neuen Übung mit dem alten Startzeitpunkt sofort „fertig“ und sie würde übersprungen). */
  const [phaseKey, setPhaseKey] = useState("");
  /** Ende von Bereitmachen/Pause bzw. Ende des Timers; 0 = noch nicht gestellt (Kamera lädt noch). */
  const [deadline, setDeadline] = useState(0);
  /** Start des Takts (Wiederholungen). */
  const [startAt, setStartAt] = useState(0);
  /** Pausiert: Restzeit (Timer) bzw. bisher vergangene Zeit (Takt) in ms. */
  const [frozen, setFrozen] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const spoken = useRef("");

  const setKey = run && step ? `${run.index}:${step.setsDone}` : "";
  const timed = !!step?.seconds;

  const speak = (t: string) => {
    if (useApp.getState().settings.voice) say(t);
  };
  const speakOnce = (key: string, t: string) => {
    if (spoken.current === key) return;
    spoken.current = key;
    speak(t);
  };

  /** Nächsten Satz vorbereiten: nach einem Satz Pause (falls gesetzt), sonst kurz bereit machen; ohne Automatik von Hand. */
  const arm = () => {
    if (!step || !e) return;
    const rest = useApp.getState().restUntil;
    const t = Date.now();
    setNow(t);
    setPhaseKey(setKey);
    spoken.current = "";
    const what = step.setsDone > 0 ? `Satz ${step.setsDone + 1} von ${step.sets}, ${e.name}` : `${e.name}, ${doseText(step)}`;
    if (rest !== null && rest > t + 1000) {
      setPhase("rest");
      setDeadline(rest);
      speak(`Geschafft. ${Math.round((rest - t) / 1000)} Sekunden Pause. Als Nächstes: ${what}.`);
    } else if (auto) {
      setPhase("ready");
      setDeadline(t + GUIDED_READY_SECONDS * 1000);
      speak(`${what}. Los in ${GUIDED_READY_SECONDS} Sekunden.`);
    } else {
      setPhase("manual");
      setDeadline(0);
    }
  };

  // Neuer Satz bzw. neue Übung (oder Kamera gerade bereit) → vorbereiten
  useEffect(() => {
    if (!engineReady) {
      setPhase("ready");
      setPhaseKey(setKey);
      setDeadline(0);
      return;
    }
    arm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setKey, engineReady]);

  const begin = () => {
    if (!step) return;
    useApp.setState({ restUntil: null });
    const t = Date.now();
    setNow(t);
    spoken.current = "";
    setPhase("work");
    if (timed) {
      setDeadline(t + step.seconds! * 1000);
      speak("Los!");
    } else {
      setStartAt(t);
      speak("Los! Ich zähle im Takt mit.");
    }
  };

  // Uhr: läuft, solange etwas abläuft
  const ticking = (phase === "ready" || phase === "rest" || phase === "work") && (deadline > 0 || (phase === "work" && !timed));
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [ticking]);

  const remain = Math.max(0, Math.ceil((deadline - now) / 1000));
  const count = !timed && step ? Math.min(step.reps ?? 0, Math.floor((now - startAt) / (PACE_SECONDS * 1000))) : 0;
  // Wiederholungen im Takt: Satzdauer = Wiederholungen × Takt – angezeigt wird nur der Countdown in Sekunden
  const repsMs = !timed && step ? (step.reps ?? 0) * PACE_SECONDS * 1000 : 0;
  const repsRemain = (elapsedMs: number) => String(Math.max(0, Math.ceil((repsMs - elapsedMs) / 1000)));
  // Einseitige Übung: ab hier (Bewegungszeit im Satz) die andere Seite
  const switchMs = step && e ? sideSwitchMs(step, e.sides) : null;

  // Ansagen und Übergänge
  useEffect(() => {
    if (!step || phaseKey !== setKey) return;
    if ((phase === "ready" || phase === "rest") && deadline > 0) {
      if (remain === 0) begin();
      else if (remain === 10 && phase === "rest") speakOnce(`${phase}10`, "Noch 10 Sekunden.");
      else if (remain <= 3) speakOnce(`${phase}${remain}`, String(remain));
    } else if (phase === "work" && timed) {
      if (remain === 0) actions.guidedSetDone();
      else if (switchMs !== null && remain === step.seconds! - switchMs / 1000) speakOnce("side", "Seite wechseln.");
      else if (remain === 10 && step.seconds! >= 20) speakOnce("w10", "Noch 10 Sekunden.");
      else if (remain <= 3) speakOnce(`w${remain}`, String(remain));
    } else if (phase === "work") {
      if (count >= (step.reps ?? 0)) actions.guidedSetDone();
      else if (switchMs !== null && count === switchMs / (PACE_SECONDS * 1000)) speakOnce("side", "Seite wechseln.");
      else if (count > 0) speakOnce(`c${count}`, String(count));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remain, count, phase, phaseKey]);

  const pause = () => {
    const t = Date.now();
    setFrozen(timed ? Math.max(0, deadline - t) : t - startAt);
    setPhase("paused");
    stopVoice();
    speak("Pause.");
  };
  const resume = () => {
    const t = Date.now();
    setNow(t);
    if (timed) setDeadline(t + frozen);
    else setStartAt(t - frozen);
    setPhase("work");
    speak("Weiter geht’s.");
  };
  const hold = () => {
    setPhase("manual");
    setDeadline(0);
    useApp.setState({ restUntil: null });
    stopVoice();
  };

  // Anzeige für Handy und Fernseher
  const view: GuidedView | null =
    step && e
      ? (() => {
          // Trainer: macht die Übung vor (Bewegungszeit des Satzes), zeigt vorher die Ausgangshaltung, steht in der Pause
          const total = (step.seconds ?? 0) * 1000;
          const moveMs = Math.max(0, Math.round(
            phase === "work" ? (timed ? total - (deadline - now) : now - startAt)
              : phase === "paused" ? (timed ? total - frozen : frozen) : 0,
          ));
          const base = {
            name: e.name, set: `Satz ${step.setsDone + 1} von ${step.sets}`, phase, cues: e.cues.slice(0, 3),
            ex: phase === "rest" ? "" : e.id, moveMs, moving: phase === "work",
            ...(switchMs !== null ? { mirror: (phase === "work" || phase === "paused") && moveMs >= switchMs } : {}),
          };
          const pace = `Takt: alle ${PACE_SECONDS} s eine Wiederholung`;
          switch (phase) {
            case "ready":
              return {
                ...base,
                big: deadline > 0 ? String(remain) : "",
                unit: deadline > 0 ? "s" : "",
                caption: deadline > 0 ? `Gleich geht’s los – ${doseText(step)}` : "Gleich geht’s los",
              };
            case "rest":
              return {
                ...base,
                big: String(remain),
                unit: "s",
                caption: step.setsDone > 0 ? `Pause – gleich Satz ${step.setsDone + 1}` : `Pause – als Nächstes: ${e.name}`,
              };
            case "work":
              return timed
                ? { ...base, big: String(remain), unit: "s", caption: "Durchhalten – sauber bleiben" }
                : { ...base, big: repsRemain(now - startAt), unit: "s", caption: pace };
            case "paused":
              return timed
                ? { ...base, big: String(Math.ceil(frozen / 1000)), unit: "s", caption: "Pausiert" }
                : { ...base, big: repsRemain(frozen), unit: "s", caption: "Pausiert" };
            default:
              return { ...base, big: "", unit: "", caption: `Bereit, wenn du es bist – ${doseText(step)}` };
          }
        })()
      : null;
  const viewKey = JSON.stringify(view);
  useEffect(() => {
    useApp.setState({ guidedView: view });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey]);
  useEffect(() => () => useApp.setState({ guidedView: null }), []);

  if (!step || !e) return null;

  return (
    <div className="guided-controls">
      {(phase === "ready" || phase === "rest") && (
        <>
          <button className="btn btn-primary" onClick={begin} disabled={!engineReady}>
            Jetzt starten
          </button>
          <button className="btn btn-ghost" onClick={hold}>
            Anhalten
          </button>
        </>
      )}
      {phase === "work" && (
        <>
          <button className="btn" onClick={pause}>
            ❚❚ Pause
          </button>
          <button className="btn btn-primary" onClick={() => actions.guidedSetDone()}>
            Satz erledigt
          </button>
        </>
      )}
      {phase === "paused" && (
        <>
          <button className="btn btn-primary" onClick={resume}>
            ▶ Weiter
          </button>
          <button className="btn" onClick={() => actions.guidedSetDone()}>
            Satz erledigt
          </button>
        </>
      )}
      {phase === "manual" && (
        <button className="btn btn-primary" onClick={begin}>
          ▶ Satz starten
        </button>
      )}
      <button className="link-btn" onClick={() => actions.guidedSkip()}>
        Übung überspringen
      </button>
    </div>
  );
}
