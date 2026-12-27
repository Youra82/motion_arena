import { useEffect, useRef, useState, type ReactNode } from "react";
import { ICONS, Icon, MainLayout } from "../components/common";
import { actions, useApp } from "../store";
import { VERSION_LABEL } from "../version";
import { FlowSwitches } from "../components/TrainingSettings";
import { LANGS, changeLang, currentLang, tr, trn } from "../i18n";

type Section = "language" | "training" | "progress" | "camera" | "data";

const TITLES: Record<Section, string> = {
  language: tr("Sprache"),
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
  const [section, setSection] = useState<Section | null>(null);
  const settings = useApp((s) => s.settings);
  const history = useApp((s) => s.history);
  const count = history.length;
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
        <GroupRow
          icon={ICONS.settings}
          title={tr("Training")}
          value={`${settings.autoFlow ? tr("Automatisch weiter") : tr("Von Hand weiter")} · ${settings.beeps ? tr("Signaltöne an") : tr("Signaltöne aus")}`}
          onClick={() => setSection("training")}
        />
        <GroupRow
          icon={ICONS.restart}
          title={tr("Fortschritt zurücksetzen")}
          value={count ? tr("{count} {x} · {points} Punkte", { count, x: trn(count, "Training", "Trainings"), points: history.reduce((t, e) => t + e.points, 0) }) : tr("Noch kein Training gespeichert")}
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

function DataSection() {
  const count = useApp((s) => s.history.length);
  const historySaveFailed = useApp((s) => s.historySaveFailed);
  const settingsSaveFailed = useApp((s) => s.settingsSaveFailed);
  return (
    <>
      <section className="card">
        <p className="eyebrow">{tr("Verlauf")}</p>
        <p className="muted">{tr("{count} {x} auf diesem Gerät gespeichert (höchstens die letzten 1000). Der Verlauf wird nicht hochgeladen.", { count, x: trn(count, "Training", "Trainings") })}</p>
        {historySaveFailed && (
          <p className="error-text" role="alert">{tr("Das letzte Training konnte nicht gespeichert werden (Speicher voll oder gesperrt) – es geht beim Schließen der App verloren.")}</p>
        )}
        {settingsSaveFailed && (
          <p className="error-text" role="alert">{tr("Einstellungen konnten nicht dauerhaft gespeichert werden – sie gelten nur bis zum Schließen der App.")}</p>
        )}
      </section>

      <section className="card muted-card">
        <p className="eyebrow">{tr("Über")}</p>
        <p className="muted small">{tr("Motion Arena {VERSION_LABEL}. Kamerabilder werden auf diesem Gerät verarbeitet und nicht gespeichert, nichts wird hochgeladen. Bewertungen sind Schätzungen aus dem Kamerabild und keine medizinische Beurteilung.", { VERSION_LABEL })}</p>
        <a className="small" href="https://github.com/Youra82/motion_arena" target="_blank" rel="noreferrer">{tr("Projekt auf GitHub")}</a>
      </section>
    </>
  );
}

/** Fortschritt auf null: Trainings, Punkte, Serie und Challenge. Programm und eigenes Training bleiben. */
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
