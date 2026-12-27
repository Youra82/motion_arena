import { ICONS, MainLayout, trainerPhoto } from "../components/common";
import { actions, useApp } from "../store";
import { InstallCard } from "./InstallCard";
import { avatarById } from "../render/avatars";
import { roomById } from "../render/rooms";
import { roomBackdrop } from "../render/concept-art";
import { VERSION_LABEL } from "../version";
import { programView } from "../program/view";
import { CardDeck, type DeckOption } from "../components/CardDeck";
import { tr, trn } from "../i18n";

const base = import.meta.env.BASE_URL;

function greeting(h: number): string {
  if (h < 11) return tr("Guten Morgen");
  if (h < 17) return tr("Hallo");
  return tr("Guten Abend");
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
 * nächste Programm-Einheit oder Training wählen) als Kartenstapel. Alle Zahlen stammen
 * aus Programm und gespeichertem Verlauf.
 */
export function HomeScreen() {
  const program = useApp((s) => s.program);
  const workout = useApp((s) => s.workout);
  const history = useApp((s) => s.history);
  const { trainer, backdrop, roomName } = useStage();
  const view = program ? programView(program) : null;
  const running = workout && workout.index < workout.steps.length ? workout : null;
  const totalReps = history.reduce((t, e) => t + e.reps, 0);
  // „Neu starten“: zuletzt gestartetes Training – sonst die letzte Kniebeugen-Einheit aus dem Verlauf
  const lastSquat = history.at(-1);
  const restart = workout
    ? { label: tr("Neu starten: {title}", { title: tr(workout.title) }), run: () => actions.restartWorkout() }
    : lastSquat
      ? { label: tr("Neu starten: Kniebeugen {targetReps}×", { targetReps: lastSquat.targetReps }), run: () => actions.openLive("camera", lastSquat.targetReps) }
      : null;

  const coach = running
    ? tr("Wir waren bei {title} – machen wir weiter?", { title: tr(running.title) })
    : view && !view.finished
      ? tr("Heute steht {title} an. Ich bin bereit!", { title: view.next.title })
      : history.length
        ? tr("Schön, dass du wieder da bist!")
        : tr("Hi, ich bin {name}. Such dir aus, womit wir starten.", { name: trainer.name });

  return (
    <MainLayout className="nx-home">
      <section className="nx-stage" aria-label={tr("Willkommen")}>
        <img className="nx-stage-bg" src={backdrop} alt="" />
        <img className="nx-stage-trainer" src={trainerPhoto(trainer.id)} alt={tr("Trainer {name}", { name: trainer.name })} />
        <header className="nx-top">
          <div className="nx-brand">
            MOTION <span>ARENA</span>
          </div>
          <span className="app-version" title={tr("Installierte Version")}>
            {VERSION_LABEL}
          </span>
        </header>
        <p className="nx-coach">{coach}</p>

        <div className="nx-today">
          <span className="nx-hello">{greeting(new Date().getHours())}</span>
          <h1>{tr("Bereit fürs Training?")}</h1>
          <p className="nx-meta">{tr("Mit {name} · {roomName}", { name: trainer.name, roomName })}</p>
          {(() => {
            // Kartenstapel wie bei Apple: vorn die nächste sinnvolle Möglichkeit, dahinter die anderen – wischen dreht
            const options: DeckOption[] = [];
            if (running) options.push({ title: tr("Training fortsetzen"), sub: running.steps.length === 1 ? tr("{title} · Satz {x} von {sets}", { title: tr(running.title), x: running.steps[0]!.setsDone + 1, sets: running.steps[0]!.sets }) : tr("{title} · Übung {x} von {n}", { title: tr(running.title), x: running.index + 1, n: running.steps.length }), icon: ICONS.play, run: () => actions.openWorkout() });
            else if (view && !view.finished) options.push({ title: tr("Weiter: {title}", { title: view.next.title }), sub: tr("{name} · Woche {week} · Tag {dayInWeek} · {minutes} Min", { name: view.name, week: view.week, dayInWeek: view.dayInWeek, minutes: view.next.minutes }), icon: ICONS.play, run: () => actions.startProgramSession() });
            if (restart) options.push({ title: restart.label, icon: ICONS.restart, run: restart.run });
            options.push({ title: running || (view && !view.finished) ? tr("Anderes Training") : tr("Training wählen"), sub: tr("Programm, fertig oder selbst gebaut"), icon: ICONS.next, run: () => actions.navigate("programs") });
            return <CardDeck options={options} />;
          })()}
        </div>
      </section>

      {view && (
        <button className="nx-program-card" onClick={() => actions.navigate("program")}>
          <span className="nx-program-head">
            <b>{tr("Dein Programm: {name}", { name: view.name })}</b>
            <span>{tr("{weeks} Wochen", { weeks: view.plan.weeks })}</span>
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
              ? tr("Alle {total} Einheiten geschafft", { total: view.total })
              : tr("Diese Woche {doneThisWeek} von {n} Einheiten · insgesamt {done}/{total}", { doneThisWeek: view.doneThisWeek, n: view.plan.weekdays.length, done: view.done, total: view.total })}
          </span>
        </button>
      )}

      {history.length > 0 && (
        <p className="nx-hub-stats muted small">{tr("Bisher {n} {x} · {totalReps} Wiederholungen", { n: history.length, x: trn(history.length, "Training", "Trainings"), totalReps })}</p>
      )}

      <InstallCard />

      <p className="privacy">
        <span aria-hidden="true">🔒</span>
        <span>{tr("Kamerabild, Programm und Trainingsverlauf bleiben auf diesem Gerät. Bewertungen sind Schätzungen aus dem Kamerabild – keine medizinische Beurteilung.")}</span>
      </p>
    </MainLayout>
  );
}
