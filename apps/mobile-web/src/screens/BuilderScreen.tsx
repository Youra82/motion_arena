import { useState } from "react";
import { ICONS, Icon, MainLayout } from "../components/common";
import { actions, useApp } from "../store";
import { CUSTOM_MAX_STEPS, exerciseById, type Exercise } from "../program/catalog";
import { EXERCISE_GROUPS, exercisePicture, exercisesIn } from "../program/groups";
import { Sheet } from "../components/Sheet";
import { sessionMinutes, type Step } from "../program/planner";
import type { CustomWorkout } from "../persist";
import { StageCard } from "../components/StagePicker";
import { RepsDial, RestDial, TimeDial, fmtTime } from "../components/RestDial";
import { hyphenate } from "../program/hyphen";
import { tr, trn } from "../i18n";

/** Dauer je Satz im Zeit-Regler: ab 10 s (eine Umdrehung = 2 min). */
const STEP_SECONDS_MIN = 10;
/** Wiederholungen je Satz im Regler: ab 1 (eine Umdrehung = 40). */
const STEP_REPS_MIN = 1;

const DEFAULT: CustomWorkout = {
  name: "Mein Training",
  steps: [
    { exerciseId: "squat", sets: 3, reps: 10 },
    { exerciseId: "glute-bridge", sets: 3, reps: 12 },
    { exerciseId: "plank", sets: 2, seconds: 30 },
  ],
};

const UPPER = new Set(["Oberkörper", "Schultern"]);

/** Schnell selbst bauen: Übungen hinzufügen (Auswahl nach Körperbereich), Sätze einstellen – Dauer und Körperbereiche rechnen mit. */
export function BuilderScreen() {
  const saved = useApp((s) => s.custom);
  const [w, setW] = useState<CustomWorkout>(saved ?? DEFAULT);
  const [savedNote, setSavedNote] = useState(false);
  const [adding, setAdding] = useState(false);
  // Übung, deren Dauer bzw. Wiederholungen gerade im Regler eingestellt werden
  const [timing, setTiming] = useState<string | null>(null);
  // Pause zwischen den Sätzen: dieselbe Einstellung wie unter Profil → Training
  const rest = useApp((s) => s.settings.restSeconds);
  const trainer = useApp((s) => s.settings.trainer);
  const [restOpen, setRestOpen] = useState(false);
  const set = (steps: Step[]) => {
    setSavedNote(false);
    setW((x) => ({ ...x, steps }));
  };
  const used = new Set(w.steps.map((s) => s.exerciseId));
  const full = w.steps.length >= CUSTOM_MAX_STEPS;
  const isWarmup = (id: string) => exerciseById(id)?.area === "Aufwärmen";
  // Aufwärm-Übungen kommen an den Anfang (hinter die schon gewählten), alles andere ans Ende
  const add = (e: Exercise) => {
    const step: Step =
      e.area === "Aufwärmen" ? { exerciseId: e.id, sets: 1, seconds: 45 } : e.measure === "reps" ? { exerciseId: e.id, sets: 3, reps: 10 } : { exerciseId: e.id, sets: 2, seconds: 30 };
    if (e.area !== "Aufwärmen") return set([...w.steps, step]);
    const at = w.steps.filter((x) => isWarmup(x.exerciseId)).length;
    set([...w.steps.slice(0, at), step, ...w.steps.slice(at)]);
  };
  const toggle = (e: Exercise) => (used.has(e.id) ? set(w.steps.filter((x) => x.exerciseId !== e.id)) : add(e));
  const warm = w.steps.some((x) => isWarmup(x.exerciseId));
  // Körperbereiche ohne „Aufwärmen“ – das ist kein Bereich, der trainiert wird
  const areas = new Set(w.steps.map((s) => exerciseById(s.exerciseId)!.area).filter((a) => a !== "Aufwärmen"));
  const minutes = w.steps.length ? sessionMinutes(w.steps, rest) : 0;
  const tip = !w.steps.length
    ? { text: tr("Füge unten Übungen hinzu – ich rechne die Zeit mit."), tone: "" }
    : w.steps.length >= 3 && ![...areas].some((a) => UPPER.has(a))
      ? { text: tr("Tipp: noch nichts für den Oberkörper – z. B. Liegestütz ergänzen?"), tone: "warn" }
      : warm
        ? { text: tr("Gute Mischung – mit Aufwärmen zum Start."), tone: "good" }
        : { text: tr("Gute Mischung. Tipp: unter „Aufwärmen“ etwas für den Start wählen."), tone: "good" };

  return (
    <MainLayout className="nx-builder">
      <div className="nx-builder-top">
        <button className="nx-icon-btn" aria-label={tr("Zurück zu Training")} onClick={() => actions.navigate("programs")}>
          <Icon d={ICONS.back} />
        </button>
        <h1 className="sr-only">{tr("Selbst bauen")}</h1>
        <label className="sr-only" htmlFor="builder-name">{tr("Name des Trainings")}</label>
        <input id="builder-name" className="nx-name-input" value={tr(w.name)} maxLength={40} onChange={(e) => setW({ ...w, name: e.target.value })} />
      </div>

      <div className="nx-stats" aria-live="polite">
        <div>
          <b className="hot">{minutes}</b>
          <small>{tr("Minuten")}</small>
        </div>
        <div>
          <b>{w.steps.length}</b>
          <small>{tr("Übungen")}</small>
        </div>
        <div>
          <b className="cool">{areas.size}</b>
          <small>{tr("Körperbereiche")}</small>
        </div>
      </div>
      <p className={`nx-note ${tip.tone}`} role="status">
        {tip.text}
      </p>

      <ol className="nx-build-list">
        {w.steps.map((s, i) => {
          const e = exerciseById(s.exerciseId)!;
          const upd = (patch: Partial<Step>) => set(w.steps.map((x, k) => (k === i ? { ...x, ...patch } : x)));
          return (
            <li key={s.exerciseId}>
              <span className="nx-build-pos">{String(i + 1).padStart(2, "0")}</span>
              <span className="nx-build-name">
                <b>
                  {hyphenate(e.name)}
                  {e.tracked && <em className="nx-cam">{tr("Kamera")}</em>}
                </b>
                <small>
                  <span>{tr(e.area)}</span>
                  <button
                    className="nx-time-btn"
                    aria-label={s.reps ? tr("{name}: {reps} Wiederholungen je Satz – ändern", { name: e.name, reps: s.reps }) : tr("{name}: Dauer {seconds} Sekunden je Satz – ändern", { name: e.name, seconds: s.seconds ?? 0 })}
                    onClick={() => setTiming(s.exerciseId)}
                  >
                    {s.sets} × {s.reps ? s.reps : tr("{n} s", { n: s.seconds! })}
                  </button>
                </small>
              </span>
              <button className="nx-step-btn" aria-label={tr("{name}: ein Satz weniger", { name: e.name })} onClick={() => upd({ sets: Math.max(1, s.sets - 1) })}>
                −
              </button>
              <span className="nx-build-sets" aria-label={tr("{sets} Sätze", { sets: s.sets })}>
                {s.sets}
              </span>
              <button className="nx-step-btn" aria-label={tr("{name}: ein Satz mehr", { name: e.name })} onClick={() => upd({ sets: Math.min(5, s.sets + 1) })}>
                +
              </button>
              <button className="nx-icon-btn small" aria-label={tr("{name} entfernen", { name: e.name })} onClick={() => set(w.steps.filter((_, k) => k !== i))}>
                <Icon d={ICONS.close} size={16} />
              </button>
            </li>
          );
        })}
      </ol>

      {w.steps.length > 0 && (
        <div className="nx-rest-row">
          <span>{tr("Pause zwischen den Sätzen")}</span>
          <button className="nx-time-btn" aria-label={tr("Pause zwischen den Sätzen: {fmtTime} – ändern", { fmtTime: fmtTime(rest) })} onClick={() => setRestOpen(true)}>
            {fmtTime(rest)}
          </button>
        </div>
      )}

      <button className="btn add-ex-btn" disabled={full} onClick={() => setAdding(true)}>
        <span aria-hidden="true">+</span>{" "}{tr("Übung hinzufügen")}
      </button>
      {full && <p className="muted small">{tr("Alle Übungen sind schon im Training.")}</p>}

      <StageCard />

      {(() => {
        const i = w.steps.findIndex((x) => x.exerciseId === timing);
        const s = w.steps[i];
        if (!s || !(s.reps || s.seconds)) return null;
        const e = exerciseById(s.exerciseId)!;
        const upd = (patch: Partial<Step>) => set(w.steps.map((x, k) => (k === i ? { ...x, ...patch } : x)));
        return (
          <Sheet title={e.name} onClose={() => setTiming(null)}>
            {s.reps ? (
              <RepsDial value={s.reps} min={STEP_REPS_MIN} label={tr("Wiederholungen pro Satz")} what={tr("Wiederholungen")} onChange={(reps) => upd({ reps })} />
            ) : (
              <TimeDial value={s.seconds!} min={STEP_SECONDS_MIN} label={tr("Dauer pro Satz")} what={tr("Dauer")} onChange={(seconds) => upd({ seconds })} />
            )}
            <button className="btn btn-primary nx-wide nx-dial-done" onClick={() => setTiming(null)}>{tr("Fertig · {sets} × {x}", { sets: s.sets, x: s.reps ? s.reps : tr("{n} s", { n: s.seconds! }) })}</button>
          </Sheet>
        );
      })()}

      {restOpen && (
        <Sheet title={tr("Pause")} onClose={() => setRestOpen(false)}>
          <RestDial value={rest} onChange={(r) => actions.updateSettings({ restSeconds: r })} />
          <button className="btn btn-primary nx-wide nx-dial-done" onClick={() => setRestOpen(false)}>{tr("Fertig · {fmtTime} Pause", { fmtTime: fmtTime(rest) })}</button>
        </Sheet>
      )}

      {adding && (
        <Sheet title={tr("Übung hinzufügen")} onClose={() => setAdding(false)}>
          <p className="muted small">{tr("Antippen wählt eine Übung, nochmal antippen nimmt sie wieder heraus.")}</p>
          {EXERCISE_GROUPS.map((g) => (
            <section key={g.title} className="add-group">
              <h3>{tr(g.title)}</h3>
              <div className="ex-tiles" role="group" aria-label={tr("Übungen: {title}", { title: tr(g.title) })}>
                {exercisesIn(g.title).map((e) => {
                  const on = used.has(e.id);
                  return (
                    <button key={e.id} aria-label={e.name} aria-pressed={on} disabled={full && !on} onClick={() => toggle(e)}>
                      <img src={exercisePicture(e.id, trainer)} alt="" width={360} height={300} decoding="async" />
                      <b>{hyphenate(e.name)}</b>
                      {on && <i aria-hidden="true">✓</i>}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <button className="btn btn-primary nx-wide ex-tiles-done" onClick={() => setAdding(false)}>{tr("Fertig · {n} {x}", { n: w.steps.length, x: trn(w.steps.length, "Übung", "Übungen") })}</button>
        </Sheet>
      )}

      <div className="nx-sticky-actions">
        <button className="btn btn-primary nx-wide" disabled={!w.steps.length} onClick={() => actions.startCustom({ ...w, name: w.name.trim() || "Mein Training" })}>{tr("Jetzt trainieren")}</button>
        <button
          className="btn btn-ghost"
          disabled={!w.steps.length}
          onClick={() => {
            actions.saveCustom({ ...w, name: w.name.trim() || "Mein Training" });
            setSavedNote(true);
          }}
        >
          {savedNote ? tr("Gespeichert ✓") : tr("Speichern")}
        </button>
      </div>
    </MainLayout>
  );
}
