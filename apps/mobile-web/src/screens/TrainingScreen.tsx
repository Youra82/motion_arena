import { useState } from "react";
import { ICONS, Icon, MainLayout, trainerPhoto } from "../components/common";
import { actions, useApp } from "../store";
import { EXERCISES, exerciseById, type Exercise } from "../program/catalog";
import { avatarById } from "../render/avatars";
import { SHOW_DEMO } from "../demo-mode";
import { PickerDialog } from "../components/StagePicker";
import { MenuList, MenuRow, SubHead } from "../components/Menu";
import { AREA_ICON, EXERCISE_GROUPS, exercisesIn } from "../program/groups";

const TARGETS = [5, 10, 15, 20];

/** Eigenschafts-Filter im Untermenü einer Gruppe. */
const FILTERS: Array<{ id: string; label: string; keep: (e: Exercise) => boolean }> = [
  { id: "alle", label: "Alle", keep: () => true },
  { id: "knie", label: "Knieschonend", keep: (e) => !e.strain.knee && !e.strain.jump },
  { id: "leise", label: "Leise (Wohnung)", keep: (e) => e.quiet },
];

/**
 * Kein eigener Reiter mehr: „Einzelne Übungen“ wird von Programme aus geöffnet (Hauptübung Kniebeugen mit Kamera,
 * darunter die Körperbereiche als Untermenüs), die Körperanalyse von Heute aus.
 */
export function TrainingScreen() {
  const tab = useApp((s) => s.trainingTab);
  const [group, setGroup] = useState<string | null>(null);

  if (tab === "analyse") {
    return (
      <MainLayout className="nx-library">
        <SubHead title="Körperanalyse" onBack={() => actions.navigate("home")} backLabel="Zurück zu Heute" />
        <Analysis />
        <Tips />
      </MainLayout>
    );
  }
  if (group) {
    return (
      <MainLayout className="nx-library">
        <SubHead title={group} onBack={() => setGroup(null)} backLabel="Zurück zu Übungen" />
        <GroupPage title={group} />
      </MainLayout>
    );
  }
  return (
    <MainLayout className="nx-library">
      <SubHead title="Übungen" onBack={() => actions.navigate("programs")} backLabel="Zurück zu Programme" />
      <ExerciseMenu onGroup={setGroup} />
      <Tips />
    </MainLayout>
  );
}

function Tips() {
  return (
    <details className="card tips-card">
      <summary>So klappt die Erkennung</summary>
      <ul className="tips">
        <li>Handy etwa auf Hüfthöhe aufstellen, 2–3 m Abstand.</li>
        <li>Ganzer Körper im Bild – Kopf bis Füße.</li>
        <li>Gutes Licht von vorne, ruhiger Hintergrund hilft.</li>
        <li>Leicht schräg oder seitlich zur Kamera ist am genauesten.</li>
      </ul>
    </details>
  );
}

/** Menü „Übungen“: Suche, Hauptübung mit Kamera, Trainer, Körperbereiche als Untermenüs. */
function ExerciseMenu({ onGroup }: { onGroup: (title: string) => void }) {
  const trainer = avatarById(useApp((s) => s.settings.trainer));
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [pickTrainer, setPickTrainer] = useState(false);
  const query = q.trim().toLowerCase();
  const results = query ? EXERCISES.filter((e) => e.name.toLowerCase().includes(query) || e.area.toLowerCase().includes(query)) : [];
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));

  return (
    <>
      <div className="nx-search">
        <Icon d={ICONS.search} size={18} />
        <label className="sr-only" htmlFor="ex-search">
          Übung suchen
        </label>
        <input id="ex-search" type="search" placeholder="Suchen, z. B. „Po“ oder „Rumpf“" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {query ? (
        <section className="ex-group" aria-label="Suchergebnis">
          {results.length === 0 && <p className="muted">Keine Übung gefunden.</p>}
          <div className="nx-ex-grid">
            {results.map((e) => (
              <ExerciseCard key={e.id} e={e} open={open === e.id} onToggle={() => toggle(e.id)} />
            ))}
          </div>
        </section>
      ) : (
        <>
          <div className="lib-bar">
            <h2 className="nx-section-title">Mit Kamera-Zählung</h2>
            <button className="trainer-chip" onClick={() => setPickTrainer(true)} aria-label={`Trainer: ${trainer.name} – ändern`}>
              <img src={trainerPhoto(trainer.id)} alt="" />
              <span>
                <small>Trainer</small>
                {trainer.name}
              </span>
              <Icon d={ICONS.next} size={16} />
            </button>
          </div>
          <FeaturedSquat />

          <h2 className="nx-section-title ex-menu-title">Übungen nach Körperbereich</h2>
          <MenuList label="Körperbereiche">
            {EXERCISE_GROUPS.map((g) => {
              const list = exercisesIn(g.title);
              return (
                <MenuRow
                  key={g.title}
                  icon={AREA_ICON[g.icon]}
                  title={g.title}
                  value={`${list.length} Übungen · ${list
                    .slice(0, 2)
                    .map((e) => e.name)
                    .join(", ")} …`}
                  onClick={() => onGroup(g.title)}
                />
              );
            })}
          </MenuList>
        </>
      )}
      {pickTrainer && <PickerDialog kind="trainer" onClose={() => setPickTrainer(false)} />}
    </>
  );
}

/** Hauptübung kompakt: Kniebeugen, die Kamera zählt – Anzahl wählen und los. */
function FeaturedSquat() {
  const target = useApp((s) => s.targetReps);
  const trainer = avatarById(useApp((s) => s.settings.trainer));
  const squat = exerciseById("squat")!;
  return (
    <section className="featured-ex" aria-label="Kniebeugen mit Kamera-Zählung">
      <div className="featured-ex-top">
        <img src={trainerPhoto(trainer.id)} alt="" />
        <div>
          <span className="nx-ex-tag">KAMERA ZÄHLT</span>
          <h3>{squat.name}</h3>
          <p className="muted small">3 Sätze à {target} – bewertet Tiefe, Tempo, Gleichmäßigkeit und Haltung (geschätzt).</p>
        </div>
      </div>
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
    </section>
  );
}

/** Untermenü einer Gruppe: Filter und die Übungskarten. */
function GroupPage({ title }: { title: string }) {
  const [filter, setFilter] = useState("alle");
  const [open, setOpen] = useState<string | null>(null);
  const f = FILTERS.find((x) => x.id === filter)!;
  const items = exercisesIn(title).filter(f.keep);
  return (
    <>
      <div className="nx-filter" role="group" aria-label="Filter">
        {FILTERS.map((x) => (
          <button key={x.id} aria-pressed={x.id === filter} onClick={() => setFilter(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
      {items.length === 0 && <p className="muted">Keine Übung mit diesem Filter.</p>}
      <div className="nx-ex-grid ex-group">
        {items.map((e) => (
          <ExerciseCard key={e.id} e={e} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)} />
        ))}
      </div>
    </>
  );
}

function ExerciseCard({ e, open, onToggle }: { e: Exercise; open: boolean; onToggle: () => void }) {
  const target = useApp((s) => s.targetReps);
  const trainer = avatarById(useApp((s) => s.settings.trainer));
  return (
    <article id={`ex-${e.id}`} className={`nx-ex ${open ? "open" : ""}`}>
      <button
        className="nx-ex-head"
        aria-expanded={open}
        onClick={() => {
          onToggle();
          // Aufgeklappte Karte samt Startknopf ganz ins Bild holen
          if (!open) requestAnimationFrame(() => document.getElementById(`ex-${e.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
        }}
      >
        <span className="nx-ex-img">
          {e.tracked ? <img src={trainerPhoto(trainer.id)} alt="" /> : <Icon d={AREA_ICON[e.area]} size={34} />}
          <span className="nx-ex-area">{e.area}</span>
          {e.tracked && !open && <span className="nx-ex-tag">KAMERA ZÄHLT</span>}
        </span>
        <span className="nx-ex-title">
          {e.tracked && open && <span className="nx-ex-tag in-title">KAMERA ZÄHLT</span>}
          <b>{e.name}</b>
          <small>
            {e.measure === "reps" ? "Wiederholungen" : "auf Zeit"}
            {e.quiet ? " · leise" : " · mit Sprung"}
          </small>
        </span>
      </button>
      {open && (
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
