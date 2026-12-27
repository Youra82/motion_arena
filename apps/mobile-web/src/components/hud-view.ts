import type { BodyLoadResult } from "@motion-arena/motion-scoring";
import type { TrackingQuality } from "@motion-arena/shared";
import type { AppState, Feedback, GuidedView } from "../store";
import { activeTimeMs, arenaChecks, estimateKcal, type ArenaChecks } from "../arena/metrics";
import { tr } from "../i18n";

/**
 * Alles, was die Live-Anzeige darstellt.
 */
export interface HudView {
  stage: "calibrating" | "countdown" | "training" | "guided";
  engineRunning: boolean;
  running: boolean;
  demo: boolean;
  quality: TrackingQuality["status"];
  reps: number;
  targetReps: number;
  points: number;
  combo: number;
  lastScore: number | null;
  phaseText: string | null;
  depth: number | null;
  bodyLoad: BodyLoadResult | null;
  feedback: Feedback | null;
  bannerText: string | null;
  /** Banner bietet "Neu kalibrieren" an (nur am Handy bedienbar). */
  bannerRecalibrate: boolean;
  calib: { progress: number; message: string } | null;
  countdown: number;
  countdownHold: boolean;
  arena?: { activeMs: number; kcal: number; checks: ArenaChecks };
  /** Geführte Übung im Raum (Timer/Takt). */
  guided?: GuidedView;
}

const PHASE_LABEL = { standing: tr("Bereit"), descending: tr("Runter"), ascending: tr("Hoch"), uncertain: tr("Unsicher") } as const;

/** Hinweise der Kalibrierung kommen fertig formuliert aus der Pose-Erkennung; die fehlenden Körperteile stehen am Ende. */
function calibText(message: string | undefined): string {
  if (!message) return tr("Stell dich vor die Kamera.");
  const m = /^Ganzer Körper muss sichtbar sein – fehlt: (.+)\.$/.exec(message);
  return m ? tr("Ganzer Körper muss sichtbar sein – fehlt: {parts}.", { parts: m[1]!.split(", ").map((p) => tr(p)).join(", ") }) : tr(message);
}

export function qualityHint(q: TrackingQuality): string {
  if (q.status === "no-person") return tr("Keine Person erkannt – stell dich ins Bild. Es wird nichts gewertet.");
  if (q.status === "partial") return tr("Nicht sichtbar: {x} – keine Wertung, bis alles im Bild ist.", { x: q.missing.map((m) => tr(m)).join(", ") });
  return tr("Erkennung unsicher – mehr Licht oder etwas Abstand. Keine Wertung.");
}

export function hudViewFrom(s: AppState, now = performance.now()): HudView {
  const { hud, session } = s;
  const running = session.status === "running";
  const last = session.reps[session.reps.length - 1];
  const showBanner = s.stage === "training" && running && (hud.quality.status !== "ok" || !!hud.issue);
  return {
    stage: s.stage,
    engineRunning: s.engineStatus === "running",
    running,
    demo: s.source === "demo",
    quality: hud.quality.status,
    reps: session.reps.length,
    targetReps: session.targetReps,
    points: session.points,
    combo: session.combo,
    lastScore: last ? last.score.total : null,
    phaseText: hud.phase ? (hud.phase === "standing" && !hud.armed ? tr("Aufrecht hinstellen") : PHASE_LABEL[hud.phase]) : null,
    depth: hud.depth,
    bodyLoad: hud.bodyLoad,
    feedback: s.feedback,
    bannerText: showBanner
      ? hud.quality.status !== "ok"
        ? qualityHint(hud.quality)
        : tr("Keine Wertung: {x}. Zurück in die Ausgangsposition und aufrecht hinstellen.", { x: hud.issue!.map((m) => tr(m)).join(", ") })
      : null,
    bannerRecalibrate: showBanner && !!hud.issue?.includes(tr("Blickwinkel geändert")),
    calib: s.stage === "calibrating" && s.engineStatus === "running"
      ? { progress: s.calibrationProgress?.progress ?? 0, message: calibText(s.calibrationProgress?.message) }
      : null,
    countdown: s.countdown,
    countdownHold: hud.quality.status !== "ok",
    ...(s.stage === "guided" && s.guidedView && { guided: s.guidedView }),
    ...(s.viewMode === "arena" && s.stage !== "guided" && {
      arena: {
        activeMs: Math.round(activeTimeMs(session, now)),
        kcal: estimateKcal(session.reps),
        checks: arenaChecks(showBanner ? undefined : last?.score),
      },
    }),
  };
}
