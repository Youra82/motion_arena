import { DEFAULT_SQUAT_OPTIONS } from "@motion-arena/motion-scoring";
import { ArenaHud } from "./ArenaHud";
import type { HudView } from "./hud-view";
import { tr } from "../i18n";

const QUALITY_LABEL: Record<HudView["quality"], [string, string]> = {
  ok: [tr("Erkennung gut"), "var(--success)"],
  "low-confidence": [tr("Erkennung unsicher"), "var(--warning)"],
  partial: [tr("Teilkörper"), "var(--warning)"],
  "no-person": [tr("Keine Person"), "var(--error)"],
};

export function QualityChip({ view }: { view: HudView }) {
  const q = QUALITY_LABEL[view.quality];
  return (
    <span className="chip" role="status">
      <span className="dot" style={{ background: q[1] }} />
      {q[0]}
    </span>
  );
}

function ProgressRing({ value }: { value: number }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <svg width="52" height="52" viewBox="0 0 52 52" aria-label={`${Math.round(value * 100)} %`}>
      <circle cx="26" cy="26" r={r} fill="none" stroke="var(--surface-raised)" strokeWidth="5" />
      <circle
        cx="26"
        cy="26"
        r={r}
        fill="none"
        stroke="var(--motion)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value)}
        transform="rotate(-90 26 26)"
      />
    </svg>
  );
}

/**
 * Live-Anzeige über dem Kamerabild (Zähler, Tiefe, Rückmeldungen, Kalibrierung, Countdown).
 * Bedienelemente (Knöpfe) liegen außerhalb, nur am Handy.
 */
export function LiveHud({ view, bannerAction, arena = false, collapsible = false }: { view: HudView; bannerAction?: React.ReactNode; arena?: boolean; collapsible?: boolean }) {
  const depthPct = view.depth === null ? 0 : Math.min(100, Math.max(0, (view.depth / 1.2) * 100));
  const goodPct = (DEFAULT_SQUAT_OPTIONS.goodDepth / 1.2) * 100;
  const countPct = (DEFAULT_SQUAT_OPTIONS.minCountDepth / 1.2) * 100;
  return (
    <>
      {arena && view.stage !== "guided" && <ArenaHud view={view} />}
      {view.stage === "guided" && view.guided && <GuidedPanel g={view.guided} collapsible={collapsible} />}
      {!arena && view.stage === "training" && (
        <>
          <div className="hud" aria-live="polite">
            <span className="hud-label">{tr("Wiederholungen")}</span>
            <span className="hud-reps">
              {view.reps}
              <small> / {view.targetReps}</small>
            </span>
            <span className="hud-points">{tr("{points} Punkte", { points: view.points })}</span>
            {view.combo > 1 && <span className="hud-combo">{tr("Combo ×{combo}", { combo: view.combo })}</span>}
            {view.lastScore !== null && <span className="muted">{tr("Letzte: {lastScore}/100 (geschätzt)", { lastScore: view.lastScore })}</span>}
            {view.phaseText && <span className="muted">{view.phaseText}</span>}
          </div>
          <div className="depth" aria-label={tr("Beugetiefe")}>
            <div className="depth-fill" style={{ height: `${depthPct}%` }} />
            <div className="depth-line" style={{ top: `${goodPct}%` }} title={tr("gute Tiefe")} />
            <div className="depth-line" style={{ top: `${countPct}%`, background: "var(--muted)" }} title={tr("zählt ab hier")} />
          </div>
          <div className="depth-caption">{tr("Tiefe")}</div>
        </>
      )}

      {view.feedback && !(arena && view.feedback.tone === "good") && (
        <div key={view.feedback.id} className={`toast ${view.feedback.tone}`} role="status">
          {view.feedback.text}
        </div>
      )}

      {view.bannerText && (
        <div className="banner" role="alert">
          {view.bannerText}
          {view.bannerRecalibrate && bannerAction}
        </div>
      )}

      {view.calib && (
        <div className="calib" role="status">
          <ProgressRing value={view.calib.progress} />
          <div>
            <div className="calib-title">{tr("Kalibrierung")}</div>
            <div className="muted">{view.calib.message}</div>
          </div>
        </div>
      )}

      {view.stage === "countdown" && (
        <div className="overlay" style={{ background: "transparent" }}>
          <div style={{ textAlign: "center" }}>
            <div className="countdown" aria-live="assertive">
              {view.countdown > 0 ? view.countdown : tr("Los!")}
            </div>
            {view.countdownHold && <div className="chip">{tr("Im Bild bleiben – Countdown wartet")}</div>}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Geführte Übung im Raum: Name, Satz, große Zahl (Sekunden bzw. Wiederholung im Takt) und die drei Hinweise.
 * Am Handy (`collapsible`) in jeder Phase nur der Countdown oben – was zu tun ist, zeigt der Trainer; die Karte würde
 * ihn verdecken. Ohne laufenden Countdown (Warten auf „Jetzt starten“) nichts.
 */
function GuidedPanel({ g, collapsible }: { g: NonNullable<HudView["guided"]>; collapsible: boolean }) {
  if (collapsible) {
    if (g.big === "") return null;
    return (
      <div className={`guided-hud ${g.phase}${g.changing ? " changing" : ""} compact`} aria-label={`${g.name}, ${g.set}`}>
        <div className="guided-big" role="timer" aria-live="off">
          <b>{g.big}</b>
          {g.unit && <small>{g.unit}</small>}
        </div>
        {g.changing && <p className="guided-change" aria-live="polite">{g.caption}</p>}
      </div>
    );
  }
  return (
    <div className={`guided-hud ${g.phase}${g.changing ? " changing" : ""}`}>
      <div className="guided-head">
        <span className="guided-set">{g.set}</span>
        <span className="guided-name">{g.name}</span>
      </div>
      {g.big !== "" && (
        <div className="guided-big" role="timer" aria-live="off">
          <b>{g.big}</b>
          {g.unit && <small>{g.unit}</small>}
        </div>
      )}
      <p className="guided-caption" aria-live="polite">
        {g.caption}
      </p>
      {g.phase !== "rest" && g.cues.length > 0 && (
        <ol className="guided-cues">
          {g.cues.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
