import { useEffect, useRef, useState, type ReactNode } from "react";
import { ICONS, Icon, MainLayout } from "../components/common";
import { actions, useApp } from "../store";
import { VERSION_LABEL } from "../version";
import { TvLinkCard } from "../components/TvLink";
import { FlowSwitches } from "../components/TrainingSettings";
import { usePhoneLink } from "../tv/phone-link";

type Section = "training" | "progress" | "tv" | "camera" | "data";

const TITLES: Record<Section, string> = {
  training: "Training",
  progress: "Fortschritt zurücksetzen",
  tv: "Fernseher",
  camera: "Kamera & Erkennung",
  data: "Daten & Datenschutz",
};

/**
 * Profil & Einstellungen als Gruppen-Liste: oben die Übersicht mit dem aktuellen Wert je Gruppe, ein Tippen öffnet die
 * Unterseite. So steht nie alles gleichzeitig auf dem Bildschirm. Alles bleibt auf dem Gerät.
 */
export function ProfileScreen() {
  const [section, setSection] = useState<Section | null>(null);
  const settings = useApp((s) => s.settings);
  const history = useApp((s) => s.history);
  const count = history.length;
  const historySaveFailed = useApp((s) => s.historySaveFailed);
  const settingsSaveFailed = useApp((s) => s.settingsSaveFailed);
  const tvStatus = usePhoneLink((s) => s.status);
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
          <button className="nx-icon-btn" aria-label="Zurück zum Profil" onClick={() => setSection(null)}>
            <Icon d={ICONS.back} />
          </button>
          <h1 className="page-title" ref={headRef} tabIndex={-1}>
            {TITLES[section]}
          </h1>
        </div>
        {section === "training" && (
          <section className="card training-settings">
            <FlowSwitches />
          </section>
        )}
        {section === "progress" && <ProgressReset />}
        {section === "tv" && <TvLinkCard />}
        {section === "camera" && <CameraSection />}
        {section === "data" && <DataSection />}
      </MainLayout>
    );
  }

  return (
    <MainLayout className="profile">
      <h1 className="page-title" ref={headRef} tabIndex={-1}>
        Profil
      </h1>
      {(historySaveFailed || settingsSaveFailed) && (
        <p className="error-text" role="alert">
          Speichern auf diesem Gerät hat nicht geklappt – Details unter „Daten &amp; Datenschutz“.
        </p>
      )}
      <ul className="group-list" aria-label="Einstellungen">
        <GroupRow
          icon={ICONS.settings}
          title="Training"
          value={`${settings.autoFlow ? "Automatisch weiter" : "Von Hand weiter"} · Signaltöne ${settings.beeps ? "an" : "aus"}`}
          onClick={() => setSection("training")}
        />
        <GroupRow
          icon={ICONS.restart}
          title="Fortschritt zurücksetzen"
          value={count ? `${count} ${count === 1 ? "Training" : "Trainings"} · ${history.reduce((t, e) => t + e.points, 0)} Punkte` : "Noch kein Training gespeichert"}
          onClick={() => setSection("progress")}
        />
        <GroupRow icon={ICONS.tv} title="Fernseher" value={tvStatus === "connected" ? "Verbunden" : "Nicht gekoppelt"} onClick={() => setSection("tv")} />
        <GroupRow
          icon={ICONS.lens}
          title="Kamera & Erkennung"
          value={settings.modelVariant === "lite" ? "Schnell (lite)" : "Genauer (full)"}
          onClick={() => setSection("camera")}
        />
        <GroupRow icon={ICONS.lock} title="Daten & Datenschutz" value="Alles bleibt auf diesem Gerät" onClick={() => setSection("data")} />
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

function CameraSection() {
  const settings = useApp((s) => s.settings);
  return (
    <Block title="Erkennungsmodell" note="„Schnell“ läuft flüssig auf jedem Handy, „Genauer“ erkennt Gelenke etwas sicherer, braucht aber mehr Leistung.">
      <div className="segmented" role="group" aria-label="Modell">
        <button aria-pressed={settings.modelVariant === "lite"} onClick={() => actions.updateSettings({ modelVariant: "lite" })}>
          Schnell (lite)
        </button>
        <button aria-pressed={settings.modelVariant === "full"} onClick={() => actions.updateSettings({ modelVariant: "full" })}>
          Genauer (full)
        </button>
      </div>
    </Block>
  );
}

function DataSection() {
  const count = useApp((s) => s.history.length);
  const historySaveFailed = useApp((s) => s.historySaveFailed);
  const settingsSaveFailed = useApp((s) => s.settingsSaveFailed);
  return (
    <>
      <section className="card">
        <p className="eyebrow">Verlauf</p>
        <p className="muted">
          {count} {count === 1 ? "Training" : "Trainings"} auf diesem Gerät gespeichert (höchstens die letzten 1000). Der
          Verlauf wird nicht hochgeladen.
        </p>
        {historySaveFailed && (
          <p className="error-text" role="alert">
            Das letzte Training konnte nicht gespeichert werden (Speicher voll oder gesperrt) – es geht beim Schließen
            der App verloren.
          </p>
        )}
        {settingsSaveFailed && (
          <p className="error-text" role="alert">
            Einstellungen konnten nicht dauerhaft gespeichert werden – sie gelten nur bis zum Schließen der App.
          </p>
        )}
      </section>

      <section className="card muted-card">
        <p className="eyebrow">Über</p>
        <p className="muted small">
          Motion Arena {VERSION_LABEL}. Kamerabilder werden auf diesem Gerät verarbeitet und nicht gespeichert. Nur wenn du
          einen Fernseher koppelst, gehen Live-Anzeige und Körperpunkte – und nur mit deiner Zustimmung auch das Bild – direkt an
          diesen Fernseher; für die Kopplung wird einmal der Vermittlungsdienst 0.peerjs.com kontaktiert. Bewertungen sind
          Schätzungen aus dem Kamerabild und keine medizinische Beurteilung.
        </p>
        <a className="small" href="https://github.com/Youra82/motion_arena" target="_blank" rel="noreferrer">
          Projekt auf GitHub
        </a>
      </section>
    </>
  );
}

/** Fortschritt auf null: Trainings, Punkte, Serie und Challenge. Programm, eigenes Training und Körper-Checks bleiben. */
function ProgressReset() {
  const count = useApp((s) => s.history.length);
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
          ? "Dein Fortschritt steht auf null."
          : `Setzt ${count === 1 ? "dein Training" : `deine ${count} Trainings`} mit Wiederholungen, Punkten, Serie und Challenge auf null.`}
      </p>
      <p className="muted small">Dein Programm, deine Einstellungen und deine Körper-Checks bleiben erhalten.</p>
      {deleteFailed && (
        <p className="error-text" role="alert">
          Das hat nicht geklappt – der Browser verweigert den Zugriff auf den Speicher. Bitte erneut versuchen.
        </p>
      )}
      {!confirm ? (
        <button ref={openRef} className="btn btn-danger" disabled={count === 0} onClick={() => setConfirm(true)}>
          Fortschritt zurücksetzen
        </button>
      ) : (
        <div className="actions" role="group" aria-label="Zurücksetzen bestätigen">
          <button
            className="btn btn-danger"
            onClick={() => {
              setDeleteFailed(!actions.clearHistory());
              setConfirm(false);
            }}
          >
            Ja, endgültig zurücksetzen
          </button>
          <button ref={cancelRef} className="btn btn-ghost" onClick={() => setConfirm(false)}>
            Abbrechen
          </button>
        </div>
      )}
    </section>
  );
}
