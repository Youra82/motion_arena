import { useEffect, useRef, useState } from "react";
import { LiveEngine } from "../engine/LiveEngine";
import { VIEW_MODES, actions, useApp } from "../store";
import { Sheet } from "../components/Sheet";
import { ViewGroups } from "../components/ViewGroups";
import { viewLabel } from "../view-modes";
import { LiveHud, QualityChip } from "../components/LiveHud";
import { hudViewFrom } from "../components/hud-view";
import { StagePicker } from "../components/StagePicker";
import { arenaDpr } from "../arena/arena-renderer";
import { SHOW_DEMO } from "../demo-mode";
import { hasLiveStage } from "../view-modes";
import { GuidedRunner } from "../components/GuidedRunner";
import { exerciseById } from "../program/catalog";
import { tr } from "../i18n";

export function LiveScreen() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const engineRef = useRef<LiveEngine | null>(null);

  const source = useApp((s) => s.source);
  const runId = useApp((s) => s.runId);
  const engineStatus = useApp((s) => s.engineStatus);
  const stageReady = useApp((s) => s.stageReady);
  const error = useApp((s) => s.error);
  const stage = useApp((s) => s.stage);
  const countdown = useApp((s) => s.countdown);
  const calib = useApp((s) => s.calibrationProgress);
  const calibration = useApp((s) => s.calibration);
  const hud = useApp((s) => s.hud);
  const session = useApp((s) => s.session);
  const viewMode = useApp((s) => s.viewMode);
  const feedback = useApp((s) => s.feedback);
  const recording = useApp((s) => s.recording);
  const recordedFrames = useApp((s) => s.recordedFrames);
  const liveMode = useApp((s) => s.liveMode);
  const arena = viewMode === "arena";
  const guidedName = useApp((s) => (s.workout && s.workout.index < s.workout.steps.length ? exerciseById(s.workout.steps[s.workout.index]!.exerciseId)?.name : undefined));
  const [viewOpen, setViewOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const resize = () => {
      const { clientWidth, clientHeight } = canvas;
      const pixelRatio = window.devicePixelRatio || 1;
      const current = useApp.getState();
      const dpr = hasLiveStage(current.viewMode, current.settings.avatar)
        ? arenaDpr(clientWidth, clientHeight, pixelRatio)
        : Math.min(2, pixelRatio);
      const w = Math.round(clientWidth * dpr);
      const h = Math.round(clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const unsubscribe = useApp.subscribe((s, prev) => {
      if (s.viewMode !== prev.viewMode) resize();
    });
    const engine = new LiveEngine(canvas, videoRef.current!, source);
    engineRef.current = engine;
    void engine.start();
    return () => {
      ro.disconnect();
      unsubscribe();
      engine.stop();
      engineRef.current = null;
    };
  }, [source, runId]);

  const now = () => performance.now();
  const running = session.status === "running";
  const paused = session.status === "paused";
  const appState = useApp();
  const view = hudViewFrom(appState);

  const toggleRecording = () => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.recorder.active) {
      eng.exportRecording();
    } else {
      eng.recorder.start();
      useApp.setState({ recording: true, recordedFrames: 0 });
    }
  };

  return (
    <div className={`live${arena ? " arena-live" : ""}`}>
      <video ref={videoRef} playsInline muted />
      <canvas ref={canvasRef} aria-label={tr("Live-Ansicht mit Körpererkennung")} />

      <h1 className="sr-only">
        {liveMode === "guided" ? tr("Live-Training {x}", { x: guidedName ?? "" }).trim() : tr("Live-Training Kniebeugen")}
      </h1>
      <div className="topbar">
        <button className="icon-btn" aria-label={tr("Training beenden")} onClick={() => actions.finish(now())}>
          ✕
        </button>
        {source === "demo" && <span className="chip chip-demo" title={tr("Synthetische Bewegungsdaten, keine Kamera")}>DEMO</span>}
        <div className="spacer" />
        {engineStatus === "running" && <QualityChip view={view} />}
        {engineStatus === "running" && <span className="chip muted" title={tr("Bilder pro Sekunde der Körpererkennung")}>{tr("{fps} fps", { fps: hud.fps })}</span>}
      </div>

      <StagePicker />

      <LiveHud
        view={view}
        arena={arena}
        collapsible
        bannerAction={
          <button className="btn btn-ghost" style={{ marginTop: 8, minHeight: 40 }} onClick={() => actions.recalibrate(now())}>{tr("Neu kalibrieren")}</button>
        }
      />

      {(engineStatus === "requesting-camera" || engineStatus === "loading-model" || (engineStatus === "running" && !stageReady)) && (
        <div className="overlay">
          <div className="panel" role="status">
            <div className="spinner" />
            <h2>{engineStatus === "requesting-camera" ? tr("Kamera wird gestartet") : engineStatus === "loading-model" ? tr("Körpererkennung wird geladen") : tr("Raum wird vorbereitet")}</h2>
            <p>{engineStatus === "requesting-camera" ? tr("Bitte den Kamerazugriff erlauben.") : tr("Einmalig einige Sekunden.")}</p>
            <button className="btn btn-ghost" onClick={() => actions.home()}>{tr("Abbrechen")}</button>
          </div>
        </div>
      )}

      {engineStatus === "error" && error && (
        <div className="overlay">
          <div className="panel" role="alert">
            <h2>{error.kind === "camera-denied" ? tr("Kein Kamerazugriff") : tr("Start nicht möglich")}</h2>
            <p>{error.message}</p>
            {error.kind === "camera-denied" && (
              <p>{tr("In den Browser-Einstellungen die Kamera für diese Seite erlauben und neu laden.")}</p>
            )}
            <button className="btn btn-primary" onClick={() => actions.openLive(source, session.targetReps, liveMode)}>{tr("Erneut versuchen")}</button>
            {SHOW_DEMO && (
              <button className="btn" onClick={() => actions.openLive("demo", session.targetReps, liveMode)}>{tr("Demo ohne Kamera")}</button>
            )}
            <button className="btn btn-ghost" onClick={() => actions.home()}>{tr("Zurück")}</button>
          </div>
        </div>
      )}

      {paused && stage === "training" && (
        <div className="overlay">
          <div className="panel">
            <h2>{tr("Pausiert")}</h2>
            <p>{tr("{n} von {targetReps} Wiederholungen · {points} Punkte", { n: session.reps.length, targetReps: session.targetReps, points: session.points })}</p>
            <button className="btn btn-primary" onClick={() => actions.resume(now())}>{tr("Fortsetzen")}</button>
            <button className="btn" onClick={() => actions.recalibrate(now())}>{tr("Neu kalibrieren")}</button>
            <button className="btn btn-ghost" onClick={() => actions.finish(now())}>{tr("Training beenden")}</button>
          </div>
        </div>
      )}

      {viewOpen && (
        <Sheet title={tr("Ansicht wählen")} className="view-sheet" onClose={() => setViewOpen(false)}>
          <ViewGroups
            value={viewMode}
            onPick={(v) => {
              actions.setViewMode(v);
              setViewOpen(false);
            }}
            available={(v) => ({
              disabled: VIEW_MODES.find((m) => m.id === v)!.needsCamera && source === "demo" ? tr("Im Demo-Modus nicht verfügbar") : undefined,
            })}
          />
          <section className="view-group" aria-label={tr("Werkzeuge")}>
            <h3>
              {tr("Werkzeuge")}
              <small>{tr("Nur Körperpunkte mit Zeitstempel, kein Kamerabild – Download als Datei beim Stoppen")}</small>
            </h3>
            <button
              className="btn btn-ghost"
              onClick={() => {
                toggleRecording();
                setViewOpen(false);
              }}
            >{tr("● Posen aufnehmen")}</button>
          </section>
        </Sheet>
      )}

      <div className="bottombar">
        {stage === "guided" && liveMode === "guided" && <GuidedRunner />}
        <div className="controls">
          <button className="btn view-btn" aria-haspopup="dialog" onClick={() => setViewOpen(true)}>
            <small>{tr("Ansicht")}</small> {viewLabel(viewMode)}
          </button>
          {stage === "training" && running && (
            <button className="btn" onClick={() => actions.pause(now())}>{tr("❚❚ Pause")}</button>
          )}
          {(stage === "calibrating" || stage === "countdown") && calibration === null && (
            <span className="muted" style={{ alignSelf: "center", flex: 1, fontSize: 13 }}>{tr("Aufrecht und ruhig stehen – der ganze Körper muss sichtbar sein.")}</span>
          )}
          {recording && (
            <button className="btn btn-ghost" onClick={toggleRecording} aria-pressed={true}>{tr("■ Aufnahme stoppen & speichern ({recordedFrames})", { recordedFrames })}</button>
          )}
        </div>
        {recording && <p className="small muted rec-note">{tr("Nur Körperpunkte, kein Kamerabild – Download als Datei beim Stoppen.")}</p>}
      </div>
    </div>
  );
}

