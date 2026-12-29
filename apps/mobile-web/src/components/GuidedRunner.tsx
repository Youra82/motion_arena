import { useEffect, useRef, useState } from "react";
import { buzz } from "../haptics";
import { actions, useApp, type GuidedView } from "../store";
import { exerciseById } from "../program/catalog";
import { PACE_SECONDS } from "../program/planner";
import { changeLeftMs, sideSwitchMs, workedMs, type SideSwitch } from "../program/sides";
import { avatarById } from "../render/avatars";
import { SETTLED_MS, STAND_MS, trainerWay, type LastSet } from "../program/way";
import { repCycleMs, wayMs } from "../render/trainer-clips";
import { signal, tickLate, type Signal } from "../signals";
import { doseText, blockLabel } from "../program/dose";
import { tr } from "../i18n";

/** Im Raum: kurz in Position gehen, bevor der Satz startet. */
export const GUIDED_READY_SECONDS = 5;

/** So lange (ms) dauert „in Position gehen“ mindestens; braucht der Trainer länger, zählt das. */
const MIN_PLACE_MS = 1500;
/** Nach dem letzten Satz steht der Trainer noch kurz da, bevor das Training zurück zur Übersicht geht (ms). */
const DONE_STAND_MS = 900;

type Phase = GuidedView["phase"];

/**
 * Geführte Übung im Raum (alles außer der Kniebeuge, die die Kamera zählt): Countdown (der Trainer
 * steht) → er geht ohne Countdown in Position → Timer bzw. Takt → Pause (er steht) → in Position → nächster Satz, ohne den Raum zu verlassen. Alle Zeiten hängen an festen Zeitpunkten (Date.now), Pause verschiebt
 * sie – so laufen Anzeige und Töne gleich. Die Anzeige selbst zeigt das HUD (`guidedView`).
 * Ton: keine Sprache, nur Signaltöne – Ticken in den letzten 10 Sekunden jedes Countdowns, Startton, Endton,
 * Doppelton zum Seitenwechsel. Zum Umstellen steht der Satz ein paar Sekunden still (Countdown „Seitenwechsel“).
 */
export function GuidedRunner() {
  const run = useApp((s) => s.workout);
  const auto = useApp((s) => s.settings.autoFlow);
  // erst los, wenn der Raum fertig aufgebaut ist (sonst liefe der Satz schon, während noch geladen wird)
  const engineReady = useApp((s) => s.engineStatus === "running" && s.stageReady);
  const trainer = useApp((s) => s.settings.trainer);
  const step = run && run.index < run.steps.length ? run.steps[run.index]! : null;
  const e = step ? exerciseById(step.exerciseId) : undefined;

  const [phase, setPhase] = useState<Phase>("ready");
  /** Satz, zu dem `phase` gehört: beim Wechsel zur nächsten Übung gilt die alte Phase nicht mehr (sonst wäre z. B. der
   *  Takt der neuen Übung mit dem alten Startzeitpunkt sofort „fertig“ und sie würde übersprungen). */
  const [phaseKey, setPhaseKey] = useState("");
  /** Ende von Bereitmachen/Pause; 0 = noch nicht gestellt (Kamera lädt noch). */
  const [deadline, setDeadline] = useState(0);
  /** Start des Satzes. */
  const [startAt, setStartAt] = useState(0);
  /** Pausiert: bisher vergangene Zeit im Satz (ms). */
  const [frozen, setFrozen] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  /** Dauer einer Wiederholung (ms) – so lange wie eine Wiederholung des Trainers in seinem Clip, damit die Zahl mit
   *  ihm mitzählt; ohne Clip der Standardtakt. */
  const [repMs, setRepMs] = useState(PACE_SECONDS * 1000);
  /** Bereits gegebene Signale dieser Phase (jedes nur einmal). */
  const signaled = useRef(new Set<string>());
  /** Beginn von Bereitmachen/Pause: in der ersten Sekunde kein Tick (sonst fällt er auf den Endton des Satzes). */
  const armedAt = useRef(0);
  /** Dauer des Wegs Stand → Ausgangslage für diese Übung (ms); null = noch nicht geladen */
  const [down, setDown] = useState<number | null>(null);
  const downRef = useRef(0);
  /** Countdown bzw. Pause ist um: Der Trainer geht in Position (ohne Zahl und Ticken), dann beginnt der Satz */
  const [placing, setPlacing] = useState(false);
  /** Letzter Satz: von dort steht der Trainer auf */
  const last = useRef<LastSet | null>(null);

  const setKey = run && step ? `${run.index}:${step.setsDone}` : "";
  const timed = !!step?.seconds;

  // Takt des Trainers für diese Übung laden (meta.json des Clips, schon in der Bereit-Phase)
  const exId = e?.id;
  useEffect(() => {
    if (!exId) return;
    let alive = true;
    void repCycleMs(trainer, exId).then((ms) => {
      if (alive) setRepMs(ms ?? PACE_SECONDS * 1000);
    });
    void wayMs(trainer, exId).then((ms) => {
      if (!alive) return;
      downRef.current = ms;
      setDown(ms);
    });
    return () => {
      alive = false;
    };
  }, [trainer, exId]);

  const beep = (kind: Signal) => {
    if (useApp.getState().settings.beeps) signal(kind);
    buzz(kind);
  };
  /** Signal einmal je Phase; ein verspäteter Tick (Browser kurz blockiert) entfällt. */
  const beepOnce = (key: string, kind: Signal) => {
    if (signaled.current.has(key)) return;
    signaled.current.add(key);
    if (kind === "tick" && tickLate(leftMs, remain)) return;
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
    armedAt.current = t;
    setPlacing(false);
    if (useApp.getState().guidedStartNow) {
      // Countdown lief schon auf der Trainingsseite → der Trainer geht nur noch in Position, dann gleich los
      useApp.setState({ guidedStartNow: false });
      goPlace(t, STAND_MS);
    } else if (rest !== null && rest > t + 1000) {
      setPhase("rest");
      setDeadline(rest);
    } else if (auto) {
      setPhase("ready");
      setDeadline(t + GUIDED_READY_SECONDS * 1000);
    } else {
      setPhase("manual");
      setDeadline(0);
    }
  };

  // Neuer Satz bzw. neue Übung (oder Kamera gerade bereit) → vorbereiten
  useEffect(() => {
    if (!engineReady) {
      setPlacing(false);
      setPhase("ready");
      setPhaseKey(setKey);
      setDeadline(0);
      return;
    }
    arm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setKey, engineReady]);

  /** Der Trainer geht aus dem Stand in die Ausgangslage (ohne Countdown); danach beginnt der Satz. */
  const goPlace = (t: number, stand = 0) => {
    signaled.current = new Set();
    armedAt.current = t;
    last.current = null;
    useApp.setState({ restUntil: null });
    setNow(t);
    setPhase("ready");
    setPlacing(true);
    setDeadline(t + stand + Math.max(MIN_PLACE_MS, downRef.current + SETTLED_MS));
  };
  /** „Jetzt starten“: Rest der Wartezeit überspringen; steht er noch, geht er erst in Position. */
  const startSoon = () => (placing ? begin() : goPlace(Date.now()));

  /** Satz zu Ende (`early` = mitten in der Bewegung): der Trainer steht auf; nach dem letzten Satz erst dann zurück. */
  const finishSet = (early: boolean) => {
    if (!step || !e || !run) return;
    const t = Date.now();
    last.current = { ex: e.id, mirror: !!side && part === 2, cut: early, up: downRef.current };
    armedAt.current = t;
    const lastSet = step.setsDone + 1 >= step.sets;
    const next = lastSet ? run.steps.slice(run.index + 1).find((s) => !s.skipped && s.setsDone < s.sets) : step;
    if (next || !downRef.current) return actions.guidedSetDone();
    setNow(t);
    setPhase("done");
    setDeadline(t + downRef.current + DONE_STAND_MS);
  };

  const skip = () => {
    // mitten im Satz: von dort aufstehen, sonst steht er schon
    last.current = e && (phase === "work" || phase === "paused") ? { ex: e.id, mirror: !!side && part === 2, cut: true, up: downRef.current } : null;
    actions.guidedSkip();
  };

  const begin = () => {
    if (!step) return;
    useApp.setState({ restUntil: null });
    const t = Date.now();
    setNow(t);
    signaled.current = new Set();
    setPlacing(false);
    setPhase("work");
    setStartAt(t);
    beep("start");
  };

  // Wiederholungen im Takt des Trainers: Satzdauer = Wiederholungen × seine Wiederholungsdauer; angezeigt wird die Zahl
  // der geschafften Wiederholungen (zählt hoch, sobald er eine beendet hat)
  const reps = step?.reps ?? 0;
  /** Übungszeit des Satzes (ms), ohne die Zeit zum Umstellen */
  const workMs = timed ? step!.seconds! * 1000 : reps * repMs;
  // Einseitige Übung: nach der ersten Seite kurz umstellen, dann die andere Seite
  const switchMs = step && e ? sideSwitchMs(step, e.sides, repMs) : null;
  const side: SideSwitch | undefined = switchMs !== null ? { at: switchMs, gap: (e?.sides ?? 0) * 1000, cycle: repMs, total: workMs } : undefined;
  /** Zeit im laufenden bzw. pausierten Satz (ms), mit Umstellen */
  const elapsed = phase === "work" ? Math.max(0, now - startAt) : phase === "paused" ? frozen : 0;
  const worked = workedMs(elapsed, side);
  /** Seitenwechsel läuft: Restzeit zum Umstellen (ms), sonst 0 */
  const changeMs = changeLeftMs(elapsed, side);
  const repsDone = (elapsedMs: number) => String(Math.min(reps, Math.max(0, Math.floor(elapsedMs / repMs))));
  /** Restzeit der laufenden Phase in ms (Bereitmachen, Pause, Umstellen, Timer oder Takt). */
  const leftMs = phase === "work" ? changeMs || workMs - worked : deadline - now;
  const remain = Math.max(0, Math.ceil(leftMs / 1000));

  // Uhr: läuft, solange etwas abläuft – in den letzten Sekunden feiner, damit das Ticken gleichmäßig kommt
  const ticking = ((phase === "ready" || phase === "rest" || phase === "done") && deadline > 0) || phase === "work" || (phase === "manual" && now - armedAt.current < 6000);
  const nearSwitch = switchMs !== null && Math.abs(elapsed - switchMs) < 1000; // Doppelton genau zum Wechsel
  const fine = ticking && (leftMs < 11_000 || nearSwitch);
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), fine ? 40 : 200);
    return () => clearInterval(t);
  }, [ticking, fine]);

  /** Gesamtdauer der laufenden Phase in s (fürs Ticken: nicht gleich nach dem Startton). */
  const total = phase === "work" ? workMs / 1000 : Infinity;
  /** 0 = erste Seite, 1 = beim Umstellen, 2 = zweite Seite */
  const part = switchMs === null || elapsed < switchMs ? 0 : changeMs > 0 ? 1 : 2;

  // Töne und Übergänge
  useEffect(() => {
    if (!step || phaseKey !== setKey) return;
    if ((phase === "ready" || phase === "rest") && deadline > 0) {
      if (remain === 0) {
        if (placing) begin();
        else {
          // Countdown bzw. Pause vorbei: erst jetzt geht er in Position (Doppelton wie beim Seitenwechsel)
          beep("seite");
          goPlace(Date.now());
        }
      } else if (!placing && remain <= 10 && now - armedAt.current >= 900) beepOnce(`${phase}${remain}`, "tick");
    } else if (phase === "done") {
      if (leftMs <= 0) actions.guidedSetDone();
    } else if (phase === "work") {
      if (leftMs <= 0) {
        beep("ende");
        finishSet(false);
      } else if (part === 1) {
        if (!signaled.current.has("side")) beepOnce("side", "seite");
        else if (remain <= 3) beepOnce(`c${remain}`, "tick");
      } else if (part === 2 && !signaled.current.has("side2")) beepOnce("side2", "start");
      // Ticken nur beim Zeit-Countdown – bei Wiederholungen zählt die Anzeige mit dem Trainer
      else if (timed && remain <= 10 && remain < total - 2 && !nearSwitch && !(part === 2 && workMs - switchMs! - leftMs < 900)) beepOnce(`w${remain}`, "tick");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remain, leftMs <= 0, phase, phaseKey, part, placing]);

  const pause = () => {
    const t = Date.now();
    setFrozen(t - startAt);
    setPhase("paused");
  };
  const resume = () => {
    const t = Date.now();
    setNow(t);
    setStartAt(t - frozen);
    setPhase("work");
    beep("start");
  };
  const hold = () => {
    setPlacing(false);
    setPhase("manual");
    setDeadline(0);
    useApp.setState({ restUntil: null });
  };

  /** Vor und nach dem Satz: aufstehen, stehen, in die Ausgangslage gehen */
  const way = () => {
    const since = Math.max(0, now - armedAt.current);
    // Training zu Ende: Er bleibt dort stehen, wo er aufgestanden ist
    const l = last.current;
    if (phase === "done" && l) return { ex: l.ex, ms: Math.round(Math.min(since, l.up)), moving: since < l.up, part: "auf" as const, ...(l.mirror && { mirror: true }), ...(l.cut && { cut: true }) };
    // im Countdown, in der Pause und beim Warten auf „Satz starten“ steht er
    const left = placing ? Math.max(0, deadline - now) : null;
    const w = trainerWay(e!.id, down ?? 0, since, left, l);
    return { ...w, ms: Math.round(w.ms) };
  };

  // Anzeige
  const view: GuidedView | null =
    step && e
      ? (() => {
          // Trainer: macht die Übung vor (Zeit im Satz), zeigt vorher die Ausgangshaltung, steht in der Pause
          const base = {
            name: e.name, set: blockLabel(run!) ?? tr("Satz {x} von {sets}", { x: step.setsDone + 1, sets: step.sets }), phase, cues: e.cues.slice(0, 3),
            ex: phase === "rest" || phase === "done" ? "" : e.id, moveMs: Math.round(elapsed), moving: phase === "work",
            ...(side ? { side } : timed && { even: { total: workMs, cycle: repMs } }),
            ...(phase !== "work" && phase !== "paused" && { way: way() }),
          };
          const pace = tr("Wiederholungen – im Takt mit {name}", { name: avatarById(trainer).name });
          if (changeMs > 0) return { ...base, changing: true, big: String(Math.ceil(changeMs / 1000)), unit: "s", caption: phase === "paused" ? tr("Pausiert") : tr("Seitenwechsel") };
          const secondsLeft = String(Math.max(0, Math.ceil((workMs - worked) / 1000)));
          switch (phase) {
            case "ready":
              return {
                ...base,
                big: deadline > 0 && !placing ? String(remain) : "",
                unit: deadline > 0 && !placing ? "s" : "",
                caption: deadline > 0 ? tr("Gleich geht’s los – {doseText}", { doseText: doseText(step) }) : tr("Gleich geht’s los"),
              };
            case "rest":
              return {
                ...base,
                big: String(remain),
                unit: "s",
                caption: step.setsDone > 0 ? tr("Pause – gleich Satz {x}", { x: step.setsDone + 1 }) : tr("Pause – als Nächstes: {name}", { name: e.name }),
              };
            case "work":
              return timed
                ? { ...base, big: secondsLeft, unit: "s", caption: tr("Durchhalten – sauber bleiben") }
                : { ...base, big: repsDone(worked), unit: `/${reps}`, caption: pace };
            case "paused":
              return timed
                ? { ...base, big: secondsLeft, unit: "s", caption: tr("Pausiert") }
                : { ...base, big: repsDone(worked), unit: `/${reps}`, caption: tr("Pausiert") };
            case "done":
              return { ...base, big: "", unit: "", caption: tr("Geschafft!") };
            default:
              return { ...base, big: "", unit: "", caption: tr("Bereit, wenn du es bist – {doseText}", { doseText: doseText(step) }) };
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
          <button className="btn btn-primary" onClick={startSoon} disabled={!engineReady}>{tr("Jetzt starten")}</button>
          <button className="btn btn-ghost" onClick={hold}>{tr("Anhalten")}</button>
        </>
      )}
      {phase === "work" && (
        <>
          <button className="btn" onClick={pause}>{tr("❚❚ Pause")}</button>
          <button className="btn btn-primary" onClick={() => finishSet(true)}>{tr("Satz erledigt")}</button>
        </>
      )}
      {phase === "paused" && (
        <>
          <button className="btn btn-primary" onClick={resume}>{tr("▶ Weiter")}</button>
          <button className="btn" onClick={() => finishSet(true)}>{tr("Satz erledigt")}</button>
        </>
      )}
      {phase === "manual" && (
        <button className="btn btn-primary" onClick={startSoon}>{tr("▶ Satz starten")}</button>
      )}
      {phase !== "done" && <button className="link-btn" onClick={skip}>{tr("Übung überspringen")}</button>}
    </div>
  );
}
