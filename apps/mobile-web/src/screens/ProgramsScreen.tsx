import { MainLayout, trainerPhoto } from "../components/common";
import { SwipeToDelete } from "../components/SwipeToDelete";
import { actions, useApp } from "../store";
import { roomBackdrop } from "../render/concept-art";
import { programView } from "../program/view";
import { useStage } from "./HomeScreen";
import { tr } from "../i18n";

/** Zweiter Raum für „Selbst bauen“, damit sich die beiden Kacheln unterscheiden: City Gym, sonst Core Studio. */
const BUILDER_ROOM = 11;
const BUILDER_ROOM_ALT = 1;

/** Training als Menü mit zwei Wegen – für mich planen oder selbst bauen – plus das aktive Programm. */
export function ProgramsScreen() {
  const program = useApp((s) => s.program);
  const { trainer, backdrop } = useStage();
  const builderRoom = roomBackdrop(BUILDER_ROOM);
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

      <button className="nx-plan-hero" onClick={() => actions.navigate("builder")}>
        <img className="nx-plan-hero-bg" src={builderRoom === backdrop ? roomBackdrop(BUILDER_ROOM_ALT) : builderRoom} alt="" />
        <img className="nx-plan-hero-trainer" src={`${import.meta.env.BASE_URL}menu/figures/${trainer.id}-bauen.webp`} alt="" />
        <span className="nx-plan-hero-text">
          <b>{tr("Selbst bauen")}</b>
          <span>{tr("Such dir deine Übungen aus und stell dein eigenes Training zusammen – die Zeit wird mitgerechnet.")}</span>
          <span className="nx-plan-hero-go">{tr("Übungen wählen ›")}</span>
        </span>
      </button>
    </MainLayout>
  );
}
