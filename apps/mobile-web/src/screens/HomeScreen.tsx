import { ICONS, Icon, MainLayout, trainerPhoto } from "../components/common";
import { actions, useApp } from "../store";
import { InstallCard } from "./InstallCard";
import { TvLinkCard, TvVideoConsent } from "../components/TvLink";
import { checkDue, evaluate } from "../program/check";
import { avatarById } from "../render/avatars";
import { roomById } from "../render/rooms";
import { roomBackdrop } from "../render/concept-art";
import { VERSION_LABEL } from "../version";
import { programView } from "../program/view";
import { CardDeck, type DeckOption } from "../components/CardDeck";

const base = import.meta.env.BASE_URL;

function greeting(h: number): string {
  if (h < 11) return "Guten Morgen";
  if (h < 17) return "Hallo";
  return "Guten Abend";
}

/** Bühnenbild der gewählten Arena (Startseite, Programm-Seiten). */
export function useStage() {
  const settings = useApp((s) => s.settings);
  const trainer = avatarById(settings.trainer);
  const lebombo = settings.arenaRoom === "lebombo";
  const room = roomById(settings.room);
  return {
    trainer,
    roomName: lebombo ? "Lebombo" : room.name,
    backdrop: lebombo ? `${base}arena/lebombo.jpg` : roomBackdrop(room.nr),
  };
}

/**
 * Startseite: Begrüßung in der eigenen Arena mit dem eigenen Trainer, ein klarer nächster Schritt (Training fortsetzen,
 * nächste Programm-Einheit oder Training wählen) und darunter das Hauptmenü mit allen Bereichen. Alle Zahlen stammen
 * aus Programm und gespeichertem Verlauf.
 */
export function HomeScreen() {
  const program = useApp((s) => s.program);
  const workout = useApp((s) => s.workout);
  const history = useApp((s) => s.history);
  const checks = useApp((s) => s.checks);
  const { trainer, backdrop, roomName } = useStage();
  const view = program ? programView(program) : null;
  const running = workout && workout.index < workout.steps.length ? workout : null;
  const totalReps = history.reduce((t, e) => t + e.reps, 0);
  // „Neu starten“: zuletzt gestartetes Training – sonst die letzte Kniebeugen-Einheit aus dem Verlauf
  const lastSquat = history.at(-1);
  const restart = workout
    ? { label: `Neu starten: ${workout.title}`, run: () => actions.restartWorkout() }
    : lastSquat
      ? { label: `Neu starten: Kniebeugen ${lastSquat.targetReps}×`, run: () => actions.openLive("camera", lastSquat.targetReps) }
      : null;

  const lastCheck = checks.at(-1);
  const checkText = !lastCheck
    ? "Welche Schwierigkeit passt zu dir?"
    : checkDue(checks)
      ? "Zeit für einen neuen Check"
      : `Check vom ${new Date(lastCheck.date).toLocaleDateString("de-DE", { day: "numeric", month: "numeric" })} · ${evaluate(lastCheck).total ?? "–"} von 100`;

  const coach = running
    ? `Wir waren bei ${running.title} – machen wir weiter?`
    : view && !view.finished
      ? `Heute steht ${view.next.title} an. Ich bin bereit!`
      : history.length
        ? "Schön, dass du wieder da bist!"
        : `Hi, ich bin ${trainer.name}. Such dir aus, womit wir starten.`;

  return (
    <MainLayout className="nx-home">
      <section className="nx-stage" aria-label="Willkommen">
        <img className="nx-stage-bg" src={backdrop} alt="" />
        <img className="nx-stage-trainer" src={trainerPhoto(trainer.id)} alt={`Trainer ${trainer.name}`} />
        <header className="nx-top">
          <div className="nx-brand">
            MOTION <span>ARENA</span>
          </div>
          <span className="app-version" title="Installierte Version">
            {VERSION_LABEL}
          </span>
        </header>
        <p className="nx-coach">{coach}</p>

        <div className="nx-today">
          <span className="nx-hello">{greeting(new Date().getHours())}</span>
          <h1>Bereit fürs Training?</h1>
          <p className="nx-meta">
            Mit {trainer.name} · {roomName}
          </p>
          {(() => {
            // Kartenstapel wie bei Apple: vorn die nächste sinnvolle Möglichkeit, dahinter die anderen – wischen dreht
            const options: DeckOption[] = [];
            if (running) options.push({ title: "Training fortsetzen", sub: running.steps.length === 1 ? `${running.title} · Satz ${running.steps[0]!.setsDone + 1} von ${running.steps[0]!.sets}` : `${running.title} · Übung ${running.index + 1} von ${running.steps.length}`, icon: ICONS.play, run: () => actions.openWorkout() });
            else if (view && !view.finished) options.push({ title: `Weiter: ${view.next.title}`, sub: `${view.name} · Woche ${view.week} · Tag ${view.dayInWeek} · ${view.next.minutes} Min`, icon: ICONS.play, run: () => actions.startProgramSession() });
            if (restart) options.push({ title: restart.label, icon: ICONS.restart, run: restart.run });
            options.push({ title: running || (view && !view.finished) ? "Anderes Training" : "Training wählen", sub: "Programm, fertig oder selbst gebaut", icon: ICONS.next, run: () => actions.navigate("programs") });
            return <CardDeck options={options} />;
          })()}
        </div>
      </section>

      {view && (
        <button className="nx-program-card" onClick={() => actions.navigate("program")}>
          <span className="nx-program-head">
            <b>Dein Programm: {view.name}</b>
            <span>{view.plan.weeks} Wochen</span>
          </span>
          <span className="nx-weeks" aria-hidden="true">
            {Array.from({ length: view.plan.weeks }, (_, i) => {
              const w = i + 1;
              const fill = w < view.week || view.finished ? 1 : w === view.week ? view.doneThisWeek / view.plan.weekdays.length : 0;
              return (
                <span key={w} className="nx-week">
                  <span style={{ width: `${Math.round(fill * 100)}%` }} />
                </span>
              );
            })}
          </span>
          <span className="nx-program-foot">
            {view.finished
              ? `Alle ${view.total} Einheiten geschafft`
              : `Diese Woche ${view.doneThisWeek} von ${view.plan.weekdays.length} Einheiten · insgesamt ${view.done}/${view.total}`}
          </span>
        </button>
      )}

      {/* Programme, Fortschritt und Profil stehen in der unteren Leiste – hier nur, was es dort nicht gibt */}
      <h2 className="nx-section-title nx-hub-title">Mehr entdecken</h2>
      <nav aria-label="Hauptmenü">
        <ul className="group-list">
          <HubRow icon={ICONS.analysis} title="Körperanalyse" text={checkText} onClick={() => actions.navigate("analysis")} />
        </ul>
      </nav>
      {history.length > 0 && (
        <p className="nx-hub-stats muted small">
          Bisher {history.length} {history.length === 1 ? "Training" : "Trainings"} · {totalReps} Wiederholungen
        </p>
      )}

      <InstallCard />
      <TvVideoConsent />
      <TvLinkCard compact />

      <p className="privacy">
        <span aria-hidden="true">🔒</span>
        <span>
          Kamerabild, Programm und Trainingsverlauf bleiben auf diesem Gerät – außer du koppelst einen Fernseher.
          Bewertungen sind Schätzungen aus dem Kamerabild – keine medizinische Beurteilung.
        </span>
      </p>
    </MainLayout>
  );
}

/** Zeile im Menü „Mehr entdecken“ – gleiche Bauart wie die Gruppen im Profil. */
function HubRow({ icon, title, text, onClick }: { icon: string; title: string; text: string; onClick: () => void }) {
  return (
    <li>
      <button className="group-row" onClick={onClick}>
        <span className="group-icon">
          <Icon d={icon} size={20} />
        </span>
        <span className="group-text">
          <b>{title}</b>
          <small>{text}</small>
        </span>
        <Icon d={ICONS.next} size={18} className="group-go" />
      </button>
    </li>
  );
}
