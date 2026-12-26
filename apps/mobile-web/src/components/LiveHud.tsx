import { useEffect, useRef, useState } from "react";
import { DEFAULT_SQUAT_OPTIONS } from "@motion-arena/motion-scoring";
import { BodyDiagram } from "./BodyDiagram";
import { ArenaHud } from "./ArenaHud";
import type { HudView } from "./hud-view";

const QUALITY_LABEL: Record<HudView["quality"], [string, string]> = {
  ok: ["Erkennung gut", "var(--success)"],
  "low-confidence": ["Erkennung unsicher", "var(--warning)"],
  partial: ["Teilkörper", "var(--warning)"],
  "no-person": ["Keine Person", "var(--error)"],
};

/**
 * Für Screenreader nur ansagen, was sich mindestens `holdMs` lang nicht geändert hat –
 * das HUD aktualisiert sich bis zu zehnmal pro Sekunde, die Ansage soll das nicht.
 */
function useStableText(text: string, holdMs = 2000): string {
  const [stable, setStable] = useState(text);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStable(text), holdMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [text, holdMs]);
  return stable;
}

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
 * Live-Anzeige über dem Kamerabild (Zähler, Tiefe, Analyse, Rückmeldungen, Kalibrierung, Countdown).
 * Wird am Handy UND am Fernseher mit denselben Daten gerendert – deshalb sieht beides gleich aus.
 * Bedienelemente (Knöpfe) liegen außerhalb, nur am Handy.
 */
export function LiveHud({ view, bannerAction, arena = false, collapsible = false, check = false }: { view: HudView; bannerAction?: React.ReactNode; arena?: boolean; collapsible?: boolean; check?: boolean }) {
  const depthPct = view.depth === null ? 0 : Math.min(100, Math.max(0, (view.depth / 1.2) * 100));
  const goodPct = (DEFAULT_SQUAT_OPTIONS.goodDepth / 1.2) * 100;
  const countPct = (DEFAULT_SQUAT_OPTIONS.minCountDepth / 1.2) * 100;
  const bl = view.bodyLoad;
  return (
    <>
      {arena && view.stage !== "guided" && <ArenaHud view={view} />}
      {view.stage === "guided" && view.guided && check && <CheckPanel g={view.guided} />}
      {view.stage === "guided" && view.guided && !check && <GuidedPanel g={view.guided} collapsible={collapsible} />}
      {!arena && view.stage === "training" && (
        <>
          <div className="hud" aria-live="polite">
            <span className="hud-label">Wiederholungen</span>
            <span className="hud-reps">
              {view.reps}
              <small> / {view.targetReps}</small>
            </span>
            <span className="hud-points">{view.points} Punkte</span>
            {view.combo > 1 && <span className="hud-combo">Combo ×{view.combo}</span>}
            {view.lastScore !== null && <span className="muted">Letzte: {view.lastScore}/100 (geschätzt)</span>}
            {view.phaseText && <span className="muted">{view.phaseText}</span>}
          </div>
          <div className="depth" aria-label="Beugetiefe">
            <div className="depth-fill" style={{ height: `${depthPct}%` }} />
            <div className="depth-line" style={{ top: `${goodPct}%` }} title="gute Tiefe" />
            <div className="depth-line" style={{ top: `${countPct}%`, background: "var(--muted)" }} title="zählt ab hier" />
          </div>
          <div className="depth-caption">Tiefe</div>
        </>
      )}

      {view.stage === "analysis" && (
        <>
          <div className="hud analysis-hud">
            <span className="hud-label">Vermutete Bewegung</span>
            <span className="analysis-movement">{bl?.movement.label ?? "…"}</span>
            {bl && bl.movement.id !== "keine-person" && (
              <span className="muted small">{bl.movement.confidence >= 0.6 ? "sicher erkannt" : "unsicher – Haltung kurz halten"}</span>
            )}
            <span className="analysis-intensity">
              Bewegungsintensität: <b>{bl?.intensity.level ?? "unsicher"}</b>
            </span>
          </div>
          <AnalysisAnnouncer text={bl ? `${bl.movement.label}, Intensität ${bl.intensity.level}` : ""} />
          <aside className="analysis-panel" aria-label="Geschätzte Beanspruchung">
            <p className="eyebrow">Geschätzte Beanspruchung</p>
            <BodyDiagram load={bl} />
          </aside>
          <p className="analysis-disclaimer">
            Grobe Schätzung aus Haltung und Bewegung – keine Messung von Muskelkraft, Belastung oder Verletzungsrisiko.
          </p>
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
            <div className="calib-title">Kalibrierung</div>
            <div className="muted">{view.calib.message}</div>
          </div>
        </div>
      )}

      {view.stage === "countdown" && (
        <div className="overlay" style={{ background: "transparent" }}>
          <div style={{ textAlign: "center" }}>
            <div className="countdown" aria-live="assertive">
              {view.countdown > 0 ? view.countdown : "Los!"}
            </div>
            {view.countdownHold && <div className="chip">Im Bild bleiben – Countdown wartet</div>}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Geführte Übung im Raum: Name, Satz, große Zahl (Sekunden bzw. Wiederholung im Takt) und die drei Hinweise.
 * Am Handy (`collapsible`) in jeder Phase nur der Countdown oben – was zu tun ist, zeigt der Trainer; die Karte würde
 * ihn verdecken. Ohne laufenden Countdown (Warten auf „Jetzt starten“) nichts. Der Fernseher zeigt die volle Karte.
 */
function GuidedPanel({ g, collapsible }: { g: NonNullable<HudView["guided"]>; collapsible: boolean }) {
  if (collapsible) {
    if (g.big === "") return null;
    return (
      <div className={`guided-hud ${g.phase} compact`} aria-label={`${g.name}, ${g.set}`}>
        <div className="guided-big" role="timer" aria-live="off">
          <b>{g.big}</b>
          {g.unit && <small>{g.unit}</small>}
        </div>
      </div>
    );
  }
  return (
    <div className={`guided-hud ${g.phase}`}>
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

/** Körper-Check am Handy: große Anweisung oben (aus 2–3 m lesbar), Fortschritt und Zahl. */
function CheckPanel({ g }: { g: NonNullable<HudView["guided"]> }) {
  const [n, of] = (g.set.match(/\d+/g) ?? ["1", "6"]).map(Number) as [number, number];
  return (
    <div className={`check-hud ${g.phase}`}>
      <div className="check-dots" aria-hidden="true">
        {Array.from({ length: of }, (_, i) => (
          <span key={i} className={i + 1 < n ? "done" : i + 1 === n ? "now" : ""} />
        ))}
      </div>
      <div className="check-main">
        <div>
          <span className="guided-set">{g.set}</span>
          <b className="check-title">{g.name}</b>
          <p aria-live="polite">{g.caption}</p>
        </div>
        {g.big !== "" && (
          <div className="guided-big" role="timer" aria-live="off">
            <b>{g.big}</b>
            {g.unit && <small>{g.unit}</small>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Unsichtbare, ruhige Ansage der Analyse (nur stabile Wechsel). */
function AnalysisAnnouncer({ text }: { text: string }) {
  const stable = useStableText(text);
  return (
    <p className="sr-only" aria-live="polite">
      {stable}
    </p>
  );
}
