import { useState } from "react";
import { ICONS, Icon, MainLayout, trainerPhoto } from "../components/common";
import { actions, useApp } from "../store";
import { EXERCISES, type Exercise } from "../program/catalog";
import { avatarById } from "../render/avatars";
import { SHOW_DEMO } from "../demo-mode";
import { PickerDialog } from "../components/StagePicker";

const TARGETS = [5, 10, 15, 20];

/** Eigenschafts-Filter – die Körperbereiche sind schon die Gruppen der Liste und brauchen keinen eigenen Filter. */
const FILTERS: Array<{ id: string; label: string; keep: (e: Exercise) => boolean }> = [
  { id: "alle", label: "Alle", keep: () => true },
  { id: "kamera", label: "Mit Kamera", keep: (e) => e.tracked },
  { id: "knie", label: "Knieschonend", keep: (e) => !e.strain.knee && !e.strain.jump },
  { id: "leise", label: "Leise (Wohnung)", keep: (e) => e.quiet },
];

/** Gruppen der Übungsliste (Unterbaugruppen) nach Körperbereich. */
const GROUPS: Array<{ title: string; areas: Exercise["area"][] }> = [
  { title: "Beine & Po", areas: ["Beine", "Po"] },
  { title: "Rumpf", areas: ["Rumpf"] },
  { title: "Oberkörper & Schultern", areas: ["Oberkörper", "Schultern"] },
  { title: "Ausdauer", areas: ["Ausdauer"] },
  { title: "Mobilität", areas: ["Mobilität"] },
];

const AREA_ICON: Record<Exercise["area"], string> = {
  Beine: "M9 3v7l-3 11M15 3v7l3 11M9 10h6",
  Po: "M5 12a7 7 0 0 0 14 0M12 5v7",
  Rumpf: "M8 3h8l1 9-1 9H8l-1-9z",
  Oberkörper: "M4 8l8-4 8 4M6 8v6M18 8v6M9 21h6",
  Schultern: "M3 10c3-5 15-5 18 0M7 10v9M17 10v9",
  Ausdauer: "M3 12h4l2-6 4 12 2-6h6",
  Mobilität: "M12 3a9 9 0 1 0 9 9M21 3v6h-6",
};

/**
 * Training: zwei Unterbereiche – „Übungen“ (nach Körperbereich gruppiert, mit Suche und Filter) und „Körperanalyse“
 * (freie Bewegung). Der Trainer wird über einen einzigen Knopf gewechselt statt über eine Reihe aller Gesichter.
 */
export function TrainingScreen() {
  const tab = useApp((s) => s.trainingTab);
  return (
    <MainLayout className="nx-library">
      <h1 className="page-title">Training</h1>
      <div className="segmented sub-tabs" role="group" aria-label="Bereich">
        <button aria-pressed={tab === "uebungen"} onClick={() => useApp.setState({ trainingTab: "uebungen" })}>
          Übungen
        </button>
        <button aria-pressed={tab === "analyse"} onClick={() => useApp.setState({ trainingTab: "analyse" })}>
          Körperanalyse
        </button>
      </div>
      {tab === "uebungen" ? <Exercises /> : <Analysis />}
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

function Exercises() {
  const target = useApp((s) => s.targetReps);
  const trainer = avatarById(useApp((s) => s.settings.trainer));
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("alle");
  const [open, setOpen] = useState<string | null>("squat");
  const [pickTrainer, setPickTrainer] = useState(false);
  const f = FILTERS.find((x) => x.id === filter)!;
  const query = q.trim().toLowerCase();
  const items = EXERCISES.filter((e) => f.keep(e) && (!query || e.name.toLowerCase().includes(query) || e.area.toLowerCase().includes(query)));

  const card = (e: Exercise) => {
    const isOpen = open === e.id;
    return (
      <article key={e.id} id={`ex-${e.id}`} className={`nx-ex ${isOpen ? "open" : ""}`}>
        <button
          className="nx-ex-head"
          aria-expanded={isOpen}
          onClick={() => {
            setOpen(isOpen ? null : e.id);
            // Aufgeklappte Karte samt Startknopf ganz ins Bild holen
            if (!isOpen) requestAnimationFrame(() => document.getElementById(`ex-${e.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
          }}
        >
          <span className="nx-ex-img">
            {e.tracked ? <img src={trainerPhoto(trainer.id)} alt="" /> : <Icon d={AREA_ICON[e.area]} size={34} />}
            <span className="nx-ex-area">{e.area}</span>
            {e.tracked && <span className="nx-ex-tag">KAMERA ZÄHLT</span>}
          </span>
          <span className="nx-ex-title">
            <b>{e.name}</b>
            <small>
              {e.measure === "reps" ? "Wiederholungen" : "auf Zeit"}
              {e.quiet ? " · leise" : " · mit Sprung"}
            </small>
          </span>
        </button>
        {isOpen && (
          <div className="nx-ex-body">
            {e.tracked ? (
              <>
                <div className="nx-ex-reps">
                  <span className="muted small">Wiederholungen</span>
                  <div className="segmented compact" role="group" aria-label="Anzahl Wiederholungen">
                    {TARGETS.map((t) => (
                      <button key={t} aria-pressed={t === target} onClick={() => actions.setTarget(t)}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <button className="btn btn-primary nx-wide" onClick={() => actions.startSquat(target)}>
                  ▶ Training starten
                </button>
                {SHOW_DEMO && (
                  <button className="btn btn-ghost" onClick={() => actions.openLive("demo", target)}>
                    Demo ohne Kamera ansehen
                  </button>
                )}
                <p className="muted small">3 Sätze à {target} – die Kamera zählt Wiederholungen und bewertet Tiefe, Tempo, Gleichmäßigkeit und Haltung (geschätzt).</p>
              </>
            ) : (
              <>
                <button className="btn btn-primary nx-wide" onClick={() => actions.startSingle(e.id)}>
                  ▶ Übung starten · {e.measure === "reps" ? "3 × 10" : "2 × 30 s"}
                </button>
                <button className="link-btn" onClick={() => actions.addToCustom(e.id)}>
                  + Zum eigenen Training
                </button>
                <p className="muted small">Geführt mit Anleitung und Timer – du hakst jeden Satz ab. Kamera-Zählung gibt es bisher für Kniebeugen.</p>
              </>
            )}
            <ol className="nx-cues">
              {e.cues.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ol>
          </div>
        )}
      </article>
    );
  };

  return (
    <>
      <div className="nx-search">
        <Icon d={ICONS.search} size={18} />
        <label className="sr-only" htmlFor="ex-search">
          Übung suchen
        </label>
        <input id="ex-search" type="search" placeholder="Suchen, z. B. „Po“ oder „Rumpf“" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="lib-bar">
        <button className="trainer-chip" onClick={() => setPickTrainer(true)} aria-label={`Trainer: ${trainer.name} – ändern`}>
          <img src={trainerPhoto(trainer.id)} alt="" />
          <span>
            <small>Trainer</small>
            {trainer.name}
          </span>
          <Icon d={ICONS.next} size={16} />
        </button>
      </div>

      <div className="nx-filter" role="group" aria-label="Filter">
        {FILTERS.map((x) => (
          <button key={x.id} aria-pressed={x.id === filter} onClick={() => setFilter(x.id)}>
            {x.label}
          </button>
        ))}
      </div>

      {items.length === 0 && <p className="muted">Keine Übung gefunden.</p>}
      {GROUPS.map((g) => {
        const list = items.filter((e) => g.areas.includes(e.area));
        if (!list.length) return null;
        const id = `gruppe-${g.title.replace(/\W+/g, "-")}`;
        return (
          <section key={g.title} className="ex-group" aria-labelledby={id}>
            <h2 id={id} className="nx-section-title">
              {g.title} <span className="ex-count">{list.length}</span>
            </h2>
            <div className="nx-ex-grid">{list.map(card)}</div>
          </section>
        );
      })}
      {pickTrainer && <PickerDialog kind="trainer" onClose={() => setPickTrainer(false)} />}
    </>
  );
}

function Analysis() {
  const target = useApp((s) => s.targetReps);
  return (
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
  );
}
