import { useState } from "react";
import { ICONS, Icon, MainLayout, trainerPhoto } from "../components/common";
import { SwipeToDelete } from "../components/SwipeToDelete";
import { SubHead } from "../components/Menu";
import { actions, useApp } from "../store";
import { createPlan, sessionAt, type Answers } from "../program/planner";
import { programView } from "../program/view";
import { useStage } from "./HomeScreen";
import { tr } from "../i18n";

/** Fertige Programme – gleiche Planer-Logik, nur mit vorgegebenen Antworten. Bild: Max bei einer Übung des Programms. */
export const PRESETS: Array<{ id: string; name: string; text: string; answers: Answers }> = [
  { id: "kraft-start", name: "Kraft-Start", text: tr("Ganzkörper für Einsteiger"),
    answers: { goal: "kraft", level: "neu", days: 3, minutes: 20, focus: ["ganzkoerper"], pain: "keine" } },
  { id: "ruecken", name: "Rücken entlasten", text: tr("Rumpf stärken, Rücken schonen"),
    answers: { goal: "beweglich", level: "neu", days: 4, minutes: 10, focus: ["rumpf"], pain: "ruecken" } },
  { id: "beine-po", name: "Beine & Po", text: tr("Kniebeugen und Ausfallschritte"),
    answers: { goal: "kraft", level: "manchmal", days: 3, minutes: 30, focus: ["beine"], pain: "keine" } },
  { id: "puls", name: "Puls & Power", text: tr("Kurz, schweißtreibend"),
    answers: { goal: "ausdauer", level: "manchmal", days: 4, minutes: 20, focus: ["ganzkoerper"], pain: "keine" } },
];

/**
 * Programme als Menü mit drei Wegen zu einem Plan – für mich planen, selbst bauen, fertig wählen – plus das aktive
 * Programm. „Fertig wählen“ ist ein eigenes Untermenü mit den fertigen Programmen.
 */
export function ProgramsScreen() {
  const [sub, setSub] = useState<"fertig" | null>(null);
  if (sub === "fertig") return <PresetsPage onBack={() => setSub(null)} />;
  return <ProgramsMenu onPresets={() => setSub("fertig")} />;
}

function ProgramsMenu({ onPresets }: { onPresets: () => void }) {
  const program = useApp((s) => s.program);
  const { trainer, backdrop } = useStage();
  const view = program ? programView(program) : null;
  return (
    <MainLayout className="nx-programs">
      <header>
        <h1 className="page-title">{tr("Training")}</h1>
        <p className="muted">{tr("Ein Programm plant deine Wochen – du trainierst nur noch.")}</p>
      </header>

      {view && (
        <div>
          <SwipeToDelete label={tr("Programm {name} löschen", { name: view.name })} onDelete={() => actions.removeProgram()}>
            <button className="nx-active" onClick={() => actions.navigate("program")}>
              <span className="nx-active-ring" style={{ ["--p" as string]: `${Math.round((view.done / view.total) * 100)}` }} aria-hidden="true" />
              <span>
                <small>{tr("Aktiv")}</small>
                <b>
                  {view.name} · {view.finished ? tr("geschafft") : tr("Woche {week} von {weeks}", { week: view.week, weeks: view.plan.weeks })}
                </b>
              </span>
              <span className="nx-resume-go">{tr("Öffnen")}</span>
            </button>
          </SwipeToDelete>
          <p className="swipe-hint">{tr("Zum Löschen nach links wischen")}</p>
        </div>
      )}

      <button className="nx-plan-hero" onClick={() => actions.navigate("planner")}>
        <img className="nx-plan-hero-bg" src={backdrop} alt="" />
        <img className="nx-plan-hero-trainer" src={trainerPhoto(trainer.id)} alt="" />
        <span className="nx-plan-hero-text">
          <span className="nx-badge">{tr("Empfohlen")}</span>
          <b>{tr("Für mich planen")}</b>
          <span>{tr("6 kurze Fragen – {name} baut dir ein Programm passend zu Ziel, Zeit und Körper.", { name: trainer.name })}</span>
          <span className="nx-plan-hero-go">{tr("Los, 1 Minute ›")}</span>
        </span>
      </button>

      <div className="nx-actions">
        <button className="nx-action" onClick={() => actions.navigate("builder")}>
          <Icon d={ICONS.blocks} />
          <b>{tr("Selbst bauen")}</b>
          <span>{tr("Übungen wählen, Zeit wird mitgerechnet")}</span>
        </button>
        <button className="nx-action" onClick={onPresets}>
          <Icon d={ICONS.list} />
          <b>{tr("Fertig wählen")}</b>
          <span>{tr("{n} bewährte Programme für typische Ziele", { n: PRESETS.length })}</span>
        </button>
      </div>
    </MainLayout>
  );
}

/** Untermenü „Fertige Programme“: alle Vorlagen untereinander, ein Tippen übernimmt das Programm. */
function PresetsPage({ onBack }: { onBack: () => void }) {
  return (
    <MainLayout className="nx-programs">
      <SubHead title={tr("Fertige Programme")} onBack={onBack} backLabel={tr("Zurück zu Training")} />
      <p className="muted">{tr("Bewährte Programme für typische Ziele – antippen, und es geht los.")}</p>
      <div className="preset-list">
        {PRESETS.map((p) => {
          const plan = createPlan(p.answers);
          const first = sessionAt(plan, 0);
          return (
            <button
              key={p.id}
              className="nx-preset preset-row"
              onClick={() => {
                actions.createProgram(p.answers, p.name);
                actions.navigate("program");
              }}
              aria-label={tr("{name}: {weeks} Wochen, {n} Mal pro Woche, {minutes} Minuten – auswählen", { name: tr(p.name), weeks: plan.weeks, n: plan.weekdays.length, minutes: first.minutes })}
            >
              <span className="nx-preset-img">
                <img src={`${import.meta.env.BASE_URL}menu/programme/${p.id}.webp`} alt="" />
              </span>
              <span className="preset-text">
                <b>{tr(p.name)}</b>
                <span>{p.text}</span>
                <span className="nx-preset-meta">{tr("{weeks} Wo · {n}× · {minutes} Min", { weeks: plan.weeks, n: plan.weekdays.length, minutes: first.minutes })}</span>
              </span>
              <Icon d={ICONS.next} size={18} className="group-go" />
            </button>
          );
        })}
      </div>
    </MainLayout>
  );
}
