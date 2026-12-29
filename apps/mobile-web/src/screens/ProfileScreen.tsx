import { useEffect, useRef, useState, type ReactNode } from "react";
import { RoomCards } from "../components/StagePicker";
import { TRAINERS, avatarById } from "../render/avatars";
import { ICONS, Icon, MainLayout, trainerPhoto } from "../components/common";
import { actions, useApp, useTrainings } from "../store";
import { LOOKS, ROOM_TONES, roomNumber, type Look } from "../render/theme";
import { roomById } from "../render/rooms";
import { VERSION_LABEL } from "../version";
import { FlowSwitches } from "../components/TrainingSettings";
import { soft } from "../soft";
import { LANGS, changeLang, currentLang, tr, trn } from "../i18n";

type Section = "language" | "look" | "training" | "progress" | "camera" | "data";

const TITLES: Record<Section, string> = {
  language: tr("Sprache"),
  look: tr("Optik"),
  training: tr("Training"),
  progress: tr("Fortschritt zurücksetzen"),
  camera: tr("Kamera & Erkennung"),
  data: tr("Daten & Datenschutz"),
};

/**
 * Profil & Einstellungen als Gruppen-Liste: oben die Übersicht mit dem aktuellen Wert je Gruppe, ein Tippen öffnet die
 * Unterseite. So steht nie alles gleichzeitig auf dem Bildschirm. Alles bleibt auf dem Gerät.
 */
export function ProfileScreen() {
  const [section, show] = useState<Section | null>(null);
  const setSection = (s: Section | null) => soft(() => show(s));
  const settings = useApp((s) => s.settings);
  const trainings = useTrainings();
  const count = trainings.length;
  const historySaveFailed = useApp((s) => s.historySaveFailed);
  const settingsSaveFailed = useApp((s) => s.settingsSaveFailed);
  const headRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // Beim Wechsel zwischen Übersicht und Unterseite: nach oben und Überschrift fokussieren (Tastatur/Screenreader)
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    headRef.current?.focus({ preventScroll: true });
  }, [section]);

  if (section) {
    return (
      <MainLayout className="profile">
        <div className="sub-head">
          <button className="nx-icon-btn" aria-label={tr("Zurück zum Profil")} onClick={() => setSection(null)}>
            <Icon d={ICONS.back} />
          </button>
          <h1 className="page-title" ref={headRef} tabIndex={-1}>
            {TITLES[section]}
          </h1>
        </div>
        {section === "language" && <LanguageSection />}
        {section === "training" && (
          <section className="card training-settings">
            <FlowSwitches />
          </section>
        )}
        {section === "progress" && <ProgressReset />}
        {section === "camera" && <CameraSection />}
        {section === "look" && <LookSection />}
        {section === "data" && <DataSection />}
      </MainLayout>
    );
  }

  return (
    <MainLayout className="profile">
      <h1 className="page-title" ref={headRef} tabIndex={-1}>{tr("Profil")}</h1>
      {(historySaveFailed || settingsSaveFailed) && (
        <p className="error-text" role="alert">{tr("Speichern auf diesem Gerät hat nicht geklappt – Details unter „Daten & Datenschutz“.")}</p>
      )}
      <ul className="group-list" aria-label={tr("Einstellungen")}>
        <GroupRow icon={ICONS.globe} title={tr("Sprache")} value={LANGS.find((l) => l.id === currentLang())!.label} onClick={() => setSection("language")} />
        <GroupRow icon={ICONS.palette} title={tr("Optik")} value={settings.look === "room" ? tr("Passend zum Raum") : LOOKS.find((l) => l.id === settings.look)!.label} onClick={() => setSection("look")} />
        <GroupRow
          icon={ICONS.settings}
          title={tr("Training")}
          value={`${settings.autoFlow ? tr("Automatisch weiter") : tr("Von Hand weiter")} · ${settings.beeps ? tr("Signaltöne an") : tr("Signaltöne aus")}`}
          onClick={() => setSection("training")}
        />
        <GroupRow
          icon={ICONS.restart}
          title={tr("Fortschritt zurücksetzen")}
          value={count ? tr("{count} {x} · {points} Punkte", { count, x: trn(count, "Training", "Trainings"), points: trainings.reduce((t, e) => t + e.points, 0) }) : tr("Noch kein Training gespeichert")}
          onClick={() => setSection("progress")}
        />
        <GroupRow
          icon={ICONS.lens}
          title={tr("Kamera & Erkennung")}
          value={settings.modelVariant === "lite" ? tr("Schnell (lite)") : tr("Genauer (full)")}
          onClick={() => setSection("camera")}
        />
        <GroupRow icon={ICONS.lock} title={tr("Daten & Datenschutz")} value={tr("Alles bleibt auf diesem Gerät")} onClick={() => setSection("data")} />
      </ul>
      <p className="muted small profile-version">Motion Arena {VERSION_LABEL}</p>
    </MainLayout>
  );
}

function GroupRow({ icon, title, value, onClick }: { icon: string; title: string; value: string; onClick: () => void }) {
  return (
    <li>
      <button className="group-row" onClick={onClick}>
        <span className="group-icon">
          <Icon d={icon} size={20} />
        </span>
        <span className="group-text">
          <b>{title}</b>
          <small>{value}</small>
        </span>
        <Icon d={ICONS.next} size={18} className="group-go" />
      </button>
    </li>
  );
}

function Block({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="card">
      <p className="eyebrow">{title}</p>
      {note && <p className="muted small">{note}</p>}
      {children}
    </section>
  );
}

/** Sprache der App: jede steht in ihrer eigenen Sprache da. Nach dem Antippen lädt die App neu. */
function LanguageSection() {
  const [failed, setFailed] = useState(false);
  return (
    <>
      <ul className="group-list" aria-label={tr("Sprache")}>
        {LANGS.map((l) => (
          <li key={l.id}>
            <button className="group-row lang-row" lang={l.id} aria-pressed={l.id === currentLang()} onClick={() => l.id !== currentLang() && setFailed(!changeLang(l.id))}>
              <span className="group-text">
                <b>{l.label}</b>
              </span>
              {l.id === currentLang() && <Icon d={ICONS.check} size={20} className="lang-check" />}
            </button>
          </li>
        ))}
      </ul>
      {failed && (
        <p className="error-text" role="alert">{tr("Einstellungen konnten nicht dauerhaft gespeichert werden – sie gelten nur bis zum Schließen der App.")}</p>
      )}
    </>
  );
}

/** Optik: Farbe der App (passend zum Raum oder fest), Raum hinter den Seiten, Vibrieren, Trainingsraum und Trainer. */
function LookSection() {
  const settings = useApp((s) => s.settings);
  const room = ROOM_TONES[roomNumber(settings)]!;
  const pick = (look: Look) => actions.updateSettings({ look });
  // Streifen mit den Räumen: der gewählte steht gleich in der Mitte
  const rooms = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = rooms.current;
    const card = strip?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (strip && card) strip.scrollLeft = card.offsetLeft - (strip.clientWidth - card.offsetWidth) / 2;
  }, []);
  return (
    <>
      <Block title={tr("Farbe")}>
        <div role="group" aria-label={tr("Farbe")} className="look-colors">
          <button className="look-room" aria-pressed={settings.look === "room"} onClick={() => pick("room")}>
            <i style={{ background: room.accent }} aria-hidden="true" />
            <span>
              <b>{tr("Passend zum Raum")}</b>
              <small>{settings.arenaRoom === "lebombo" ? "Lebombo" : roomById(settings.room).name}</small>
            </span>
            {settings.look === "room" && <Icon d={ICONS.check} size={20} />}
          </button>
          {LOOKS.map((l) => (
            <button key={l.id} className="look-color" aria-pressed={settings.look === l.id} onClick={() => pick(l.id)}>
              <i style={{ background: l.accent }} aria-hidden="true" />
              {l.label}
            </button>
          ))}
        </div>
      </Block>
      <section className="card training-settings">
        <div className="nx-auto-switches">
          <label className="nx-switch">
            <input type="checkbox" checked={settings.roomBackdrop} onChange={(ev) => actions.updateSettings({ roomBackdrop: ev.target.checked })} />
            <span>{tr("Raum im Hintergrund")}</span>
          </label>
          <label className="nx-switch">
            <input type="checkbox" checked={settings.haptics} onChange={(ev) => actions.updateSettings({ haptics: ev.target.checked })} />
            <span>{tr("Vibrieren")}</span>
          </label>
        </div>
        <p className="muted small">{tr("Knöpfe sind beim Tippen zu spüren, auf Android auch die Signale im Training.")}</p>
      </section>
      <Block title={tr("Trainingsraum")}>
        <div className="room-strip" role="group" aria-label={tr("Trainingsraum")} ref={rooms}>
          <RoomCards />
        </div>
      </Block>
      <Block title={tr("Trainer")}>
        <div className="trainer-choice" role="group" aria-label={tr("Trainer")}>
          {TRAINERS.map((id) => (
            <button key={id} className="look-room" aria-pressed={settings.trainer === id} onClick={() => actions.updateSettings({ trainer: id })}>
              <img src={trainerPhoto(id)} alt="" />
              <span>
                <b>{avatarById(id).name}</b>
                <small>{tr("Macht dir jede Übung vor")}</small>
              </span>
              {settings.trainer === id && <Icon d={ICONS.check} size={20} />}
            </button>
          ))}
        </div>
      </Block>
    </>
  );
}

function CameraSection() {
  const settings = useApp((s) => s.settings);
  return (
    <Block title={tr("Erkennungsmodell")} note={tr("„Schnell“ läuft flüssig auf jedem Handy, „Genauer“ erkennt Gelenke etwas sicherer, braucht aber mehr Leistung.")}>
      <div className="segmented" role="group" aria-label={tr("Modell")}>
        <button aria-pressed={settings.modelVariant === "lite"} onClick={() => actions.updateSettings({ modelVariant: "lite" })}>{tr("Schnell (lite)")}</button>
        <button aria-pressed={settings.modelVariant === "full"} onClick={() => actions.updateSettings({ modelVariant: "full" })}>{tr("Genauer (full)")}</button>
      </div>
    </Block>
  );
}

/** Datum der letzten inhaltlichen Änderung an den Datenschutz-Angaben. */
const PRIVACY_DATE = new Date(2026, 11, 28);

/** Datenschutz: was die Kamera sieht, was auf dem Gerät liegt, was übertragen wird und wie man löscht. */
function DataSection() {
  const count = useTrainings().length;
  const historySaveFailed = useApp((s) => s.historySaveFailed);
  const settingsSaveFailed = useApp((s) => s.settingsSaveFailed);
  return (
    <>
      <Block title={tr("Deine Kamera")}>
        <p>{tr("Das Kamerabild wird nur auf diesem Gerät ausgewertet, um deine Haltung zu erkennen. Es wird nicht gespeichert und nicht übertragen. Das Mikrofon wird nie benutzt.")}</p>
        <p className="muted small">{tr("Die Kamera läuft nur im Training. Die Erlaubnis kannst du jederzeit in den Einstellungen deines Geräts oder Browsers zurücknehmen.")}</p>
      </Block>

      <Block title={tr("Was gespeichert wird")}>
        <p>{tr("Nur auf diesem Gerät, nichts davon wird hochgeladen:")}</p>
        <ul className="privacy-list">
          <li>{tr("Trainingsverlauf: Name, Datum, Dauer, Sätze, Wiederholungen, Punkte und Bewertung – {count} {x}, höchstens die letzten 1000", { count, x: trn(count, "Training", "Trainings") })}</li>
          <li>{tr("Dein Programm mit deinen Antworten, zum Beispiel Ziel und Beschwerden")}</li>
          <li>{tr("Selbst gebaute und angefangene Trainings")}</li>
          <li>{tr("Sprache und Einstellungen")}</li>
          <li>{tr("Körperpunkte nur dann, wenn du sie im Training selbst als Datei aufnimmst")}</li>
        </ul>
        {historySaveFailed && (
          <p className="error-text" role="alert">{tr("Das letzte Training konnte nicht gespeichert werden (Speicher voll oder gesperrt) – es geht beim Schließen der App verloren.")}</p>
        )}
        {settingsSaveFailed && (
          <p className="error-text" role="alert">{tr("Einstellungen konnten nicht dauerhaft gespeichert werden – sie gelten nur bis zum Schließen der App.")}</p>
        )}
      </Block>

      <Block title={tr("Was übertragen wird")}>
        <p>{tr("Kein Konto, keine Werbung, keine Cookies, keine Auswertung deiner Nutzung. Wenn die App geladen oder aktualisiert wird, kommen ihre Dateien von GitHub. Dabei erhält GitHub technische Daten wie deine IP-Adresse, aber nichts aus deinem Training.")}</p>
        <a className="small" href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noreferrer">{tr("Datenschutz bei GitHub")}</a>
      </Block>

      <Block title={tr("Daten löschen")}>
        <p>{tr("Den Trainingsverlauf löschst du im Profil unter „Fortschritt zurücksetzen“, dein Programm durch Wischen nach links. Alles auf einmal löschst du, indem du im Browser die Website-Daten von Motion Arena entfernst.")}</p>
      </Block>

      <section className="card muted-card">
        <p className="eyebrow">{tr("Über")}</p>
        <p className="muted small">{tr("Motion Arena {VERSION_LABEL}. Bewertungen sind Schätzungen aus dem Kamerabild und keine medizinische Beurteilung. Stand der Datenschutz-Angaben: {date}.", { VERSION_LABEL, date: PRIVACY_DATE.toLocaleDateString(currentLang(), { day: "numeric", month: "long", year: "numeric" }) })}</p>
        <a className="small" href="https://github.com/Youra82/motion_arena" target="_blank" rel="noreferrer">{tr("Projekt auf GitHub")}</a>
      </section>
    </>
  );
}

/** Fortschritt auf null: Trainings, Punkte, Serie und Challenge. Programm und eigenes Training bleiben. */
function ProgressReset() {
  const count = useTrainings().length;
  const [confirm, setConfirm] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const dataRef = useRef<HTMLParagraphElement>(null);
  // Fokus folgt dem Dialog: beim Öffnen auf "Abbrechen", beim Schließen zurück auf "Fortschritt zurücksetzen".
  const cancelRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (confirm) cancelRef.current?.focus();
    else if (wasOpen.current) (openRef.current?.disabled ? dataRef.current : openRef.current)?.focus(); // nach dem Löschen ist der Knopf deaktiviert
    wasOpen.current = confirm;
  }, [confirm]);

  return (
    <section className="card">
      <p ref={dataRef} tabIndex={-1} role="status">
        {count === 0
          ? tr("Dein Fortschritt steht auf null.")
          : count === 1
              ? tr("Setzt dein Training mit Wiederholungen, Punkten, Serie und Challenge auf null.")
              : tr("Setzt deine {count} Trainings mit Wiederholungen, Punkten, Serie und Challenge auf null.", { count })}
      </p>
      <p className="muted small">{tr("Dein Programm, dein eigenes Training und deine Einstellungen bleiben erhalten.")}</p>
      {deleteFailed && (
        <p className="error-text" role="alert">{tr("Das hat nicht geklappt – der Browser verweigert den Zugriff auf den Speicher. Bitte erneut versuchen.")}</p>
      )}
      {!confirm ? (
        <button ref={openRef} className="btn btn-danger" disabled={count === 0} onClick={() => setConfirm(true)}>{tr("Fortschritt zurücksetzen")}</button>
      ) : (
        <div className="actions" role="group" aria-label={tr("Zurücksetzen bestätigen")}>
          <button
            className="btn btn-danger"
            onClick={() => {
              setDeleteFailed(!actions.clearHistory());
              setConfirm(false);
            }}
          >{tr("Ja, endgültig zurücksetzen")}</button>
          <button ref={cancelRef} className="btn btn-ghost" onClick={() => setConfirm(false)}>{tr("Abbrechen")}</button>
        </div>
      )}
    </section>
  );
}
