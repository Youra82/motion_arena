import { MainLayout } from "../components/common";
import { SubHead } from "../components/Menu";
import { actions, useApp } from "../store";
import { SHOW_DEMO } from "../demo-mode";

/** Körperanalyse – Unterseite von „Heute“: freie Bewegung ohne Übungsauswahl. */
export function AnalysisScreen() {
  const target = useApp((s) => s.targetReps);
  return (
    <MainLayout className="nx-library">
      <SubHead title="Körperanalyse" onBack={() => actions.navigate("home")} backLabel="Zurück zu Heute" />
      <section className="card analysis-entry" aria-label="Live-Körperanalyse">
        <div>
          <p className="eyebrow">Live-Körperanalyse</p>
          <p className="muted small">
            Freie Bewegung ohne Übungsauswahl: erkennt Haltung und Bewegung und zeigt grob, welche Körperzonen vermutlich
            beansprucht werden (geschätzt).
          </p>
        </div>
        <div className="actions">
          <button className="btn btn-primary" onClick={() => actions.openLive("camera", target, "analysis")}>
            Analyse starten
          </button>
          {SHOW_DEMO && (
            <button className="link-btn" onClick={() => actions.openLive("demo", target, "analysis")}>
              Analyse-Demo ohne Kamera
            </button>
          )}
        </div>
      </section>
      <details className="card tips-card">
        <summary>So klappt die Erkennung</summary>
        <ul className="tips">
          <li>Handy etwa auf Hüfthöhe aufstellen, 2–3 m Abstand.</li>
          <li>Ganzer Körper im Bild – Kopf bis Füße.</li>
          <li>Gutes Licht von vorne, ruhiger Hintergrund hilft.</li>
          <li>Leicht schräg oder seitlich zur Kamera ist am genauesten.</li>
        </ul>
      </details>
    </MainLayout>
  );
}
