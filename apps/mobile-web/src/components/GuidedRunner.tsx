import { useEffect, useRef, useState } from "react";
import { actions, useApp, type GuidedView } from "../store";
import { exerciseById } from "../program/catalog";
import { PACE_SECONDS } from "../program/planner";
import { sideSwitchMs } from "../program/sides";
import { avatarById } from "../render/avatars";
import { repCycleMs } from "../render/trainer-clips";
import { signal, tickLate, type Signal } from "../signals";
import { preloadVoice, say, stopVoice, voiceBusy } from "../voice";
import { FIXED, doseText, restParts, whatParts } from "../voice-phrases";

/** Im Raum: kurz in Position gehen, bevor der Satz startet. */
export const GUIDED_READY_SECONDS = 5;

type Phase = GuidedView["phase"];

/**
 * Geführte Übung im Raum (alles außer der Kniebeuge, die die Kamera zählt): Bereitmachen → Timer bzw. Takt → Pause →
 * nächster Satz, ohne den Raum zu verlassen. Alle Zeiten hängen an festen Zeitpunkten (Date.now), Pause verschiebt
 * sie – so laufen Anzeige, Töne und Fernseher gleich. Die Anzeige selbst zeigt das HUD (`guidedView`).
 * Ton: die Stimme sagt nur in Pause/Bereitmachen an, was kommt; während der Übung gibt es nur Signaltöne – Ticken in
 * den letzten 10 Sekunden jedes Countdowns, Startton, Endton, Doppelton zum Seitenwechsel.
 */
export function GuidedRunner() {
  const run = useApp((s) => s.workout);
  const auto = useApp((s) => s.settings.autoFlow);
  const engineReady = useApp((s) => s.engineStatus === "running");
  const trainer = useApp((s) => s.settings.trainer);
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
  /** Dauer einer Wiederholung (ms) – so lange wie eine Wiederholung des Trainers in seinem Clip, damit die Zahl mit
   *  ihm mitzählt; ohne Clip der Standardtakt. */
  const [repMs, setRepMs] = useState(PACE_SECONDS * 1000);
  /** Bereits gegebene Signale dieser Phase (jedes nur einmal). */
  const signaled = useRef(new Set<string>());

  const setKey = run && step ? `${run.index}:${step.setsDone}` : "";
  const timed = !!step?.seconds;

  // Takt des Trainers für diese Übung laden (meta.json des Clips, schon in der Bereit-Phase)
  const exId = e?.id;
  useEffect(() => {
    if (!exId || timed) return;
    let alive = true;
    void repCycleMs(trainer, exId).then((ms) => {
      if (alive) setRepMs(ms ?? PACE_SECONDS * 1000);
    });
    return () => {
      alive = false;
    };
  }, [trainer, exId, timed]);

  const speak = (t: string | string[]) => {
    if (useApp.getState().settings.voice) say(t);
  };
  const beep = (kind: Signal) => {
    if (useApp.getState().settings.beeps) signal(kind);
  };
  /** Signal einmal je Phase; Ticken nie über eine laufende Ansage (es setzt danach wieder ein). */
  const beepOnce = (key: string, kind: Signal) => {
    if (signaled.current.has(key)) return;
    signaled.current.add(key);
    if (kind === "tick" && (voiceBusy() || tickLate(leftMs, remain))) return;
    beep(kind);
  };

  /** Nächsten Satz vorbereiten: nach einem Satz Pause (falls gesetzt), sonst kurz bereit machen; ohne Automatik von Hand. */
  const arm = () => {
    if (!step || !e) return;
    const rest = useApp.getState().restUntil;
    const t = Date.now();
    setNow(t);
    setPhaseKey(setKey);
    signaled.current = new Set();
    const what = whatParts(e.name, step);
    preloadVoice(FIXED);
    if (rest !== null && rest > t + 1000) {
      setPhase("rest");
      setDeadline(rest);
      speak(restParts(Math.round((rest - t) / 1000), what));
    } else if (auto) {
      setPhase("ready");
      setDeadline(t + GUIDED_READY_SECONDS * 1000);
      speak(what); // den Countdown bis zum Start begleitet das Ticken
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
    signaled.current = new Set();
    setPhase("work");
    if (timed) setDeadline(t + step.seconds! * 1000);
    else setStartAt(t);
    stopVoice(); // eine noch laufende Ansage endet mit dem Start
    beep("start");
  };

  // Wiederholungen im Takt des Trainers: Satzdauer = Wiederholungen × seine Wiederholungsdauer; angezeigt wird die Zahl
  // der geschafften Wiederholungen (zählt hoch, sobald er eine beendet hat)
  const reps = step?.reps ?? 0;
  const repsMs = !timed && step ? reps * repMs : 0;
  const repsDone = (elapsedMs: number) => String(Math.min(reps, Math.max(0, Math.floor(elapsedMs / repMs))));
  /** Restzeit der laufenden Phase in ms (Bereitmachen, Pause, Timer oder Takt). */
  const leftMs = phase === "work" && !timed ? repsMs - (now - startAt) : deadline - now;
  const remain = Math.max(0, Math.ceil(leftMs / 1000));

  // Uhr: läuft, solange etwas abläuft – in den letzten Sekunden feiner, damit das Ticken gleichmäßig kommt
  const ticking = (phase === "ready" || phase === "rest" || phase === "work") && (deadline > 0 || (phase === "work" && !timed));
  const fine = ticking && leftMs < 11_000;
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), fine ? 40 : 200);
    return () => clearInterval(t);
  }, [ticking, fine]);

  // Einseitige Übung: ab hier (Bewegungszeit im Satz) die andere Seite
  const switchMs = step && e ? sideSwitchMs(step, e.sides, repMs) : null;
  /** Gesamtdauer der laufenden Phase in s (fürs Ticken: nicht gleich nach dem Startton). */
  const total = phase === "work" ? (timed ? step?.seconds ?? 0 : repsMs / 1000) : Infinity;
  const moved = phase === "work" ? (timed ? (step?.seconds ?? 0) * 1000 - (deadline - now) : now - startAt) : 0;

  // Töne und Übergänge
  useEffect(() => {
    if (!step || phaseKey !== setKey) return;
    if ((phase === "ready" || phase === "rest") && deadline > 0) {
      if (remain === 0) begin();
      else if (remain <= 10) beepOnce(`${phase}${remain}`, "tick");
    } else if (phase === "work") {
      if (leftMs <= 0) {
        beep("ende");
        actions.guidedSetDone();
      } else if (switchMs !== null && moved >= switchMs && !signaled.current.has("side")) beepOnce("side", "seite");
      // Ticken nur beim Zeit-Countdown – bei Wiederholungen zählt die Anzeige mit dem Trainer
      else if (timed && remain <= 10 && remain < total - 2 && !(switchMs !== null && Math.abs(moved - switchMs) < 1500)) beepOnce(`w${remain}`, "tick");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remain, leftMs <= 0, phase, phaseKey, switchMs !== null && moved >= switchMs]);

  const pause = () => {
    const t = Date.now();
    setFrozen(timed ? Math.max(0, deadline - t) : t - startAt);
    setPhase("paused");
    stopVoice();
  };
  const resume = () => {
    const t = Date.now();
    setNow(t);
    if (timed) setDeadline(t + frozen);
    else setStartAt(t - frozen);
    setPhase("work");
    beep("start");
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
          const pace = `Wiederholungen – im Takt mit ${avatarById(trainer).name}`;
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
                : { ...base, big: repsDone(now - startAt), unit: `/${reps}`, caption: pace };
            case "paused":
              return timed
                ? { ...base, big: String(Math.ceil(frozen / 1000)), unit: "s", caption: "Pausiert" }
                : { ...base, big: repsDone(frozen), unit: `/${reps}`, caption: "Pausiert" };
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
