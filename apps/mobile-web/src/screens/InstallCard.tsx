import { useEffect, useRef, useState } from "react";
import { installKind, promptInstall, usePwa } from "../pwa";
import { tr } from "../i18n";

function ShareIcon() {
  // Teilen-Symbol wie in Safari (Kasten mit Pfeil nach oben)
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-label={tr("Teilen-Symbol")} style={{ verticalAlign: "-3px" }}>
      <path d="M12 3v12M7 8l5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" strokeLinecap="round" />
    </svg>
  );
}

/** Text mit **fett** gesetzten Stellen. */
function Bold({ text }: { text: string }) {
  return <>{text.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>;
}

/** Karte „App installieren“ – passend zu Browser und Gerät, verschwindet nach der Installation. */
export function InstallCard() {
  const state = usePwa();
  const kind = installKind(state);
  const [open, setOpen] = useState(state.fromQr);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (state.fromQr) ref.current?.scrollIntoView({ block: "start" });
  }, [state.fromQr]);

  if (kind === "none") return null;
  if (kind === "installed") {
    return state.fromQr ? (
      <section className="card install-card done" ref={ref}>
        <p className="eyebrow">{tr("Installiert")}</p>
        <p style={{ margin: 0 }}>{tr("Motion Arena ist als App installiert und läuft auch ohne Internet.")}</p>
      </section>
    ) : null;
  }

  return (
    <section className={`card install-card${state.fromQr ? " highlight" : ""}`} ref={ref} aria-label={tr("App installieren")}>
      <p className="eyebrow">{tr("Als App installieren")}</p>
      <p className="install-text">{tr("Startet wie eine normale App vom Startbildschirm, ohne Browserleiste – und funktioniert danach auch ohne Internet.")}</p>

      {kind === "prompt" && (
        <button className="btn btn-primary" onClick={() => void promptInstall()}>{tr("📲 Jetzt installieren")}</button>
      )}

      {kind === "ios" && (
        <>
          {!open && (
            <button className="btn btn-primary" onClick={() => setOpen(true)}>{tr("📲 So installierst du die App")}</button>
          )}
          {open && (
            <ol className="install-steps">
              <li>
                <Bold text={tr("In Safari unten auf **Teilen** tippen.")} /> <ShareIcon />
              </li>
              <li>
                <Bold text={tr("Nach unten scrollen und **„Zum Home-Bildschirm“** wählen.")} />
              </li>
              <li>
                <Bold text={tr("Oben rechts auf **„Hinzufügen“** tippen – fertig.")} />
              </li>
            </ol>
          )}
        </>
      )}

      {kind === "manual" && (
        <ol className="install-steps">
          <li>
            <Bold text={tr("Im Browser das **Menü ⋮** öffnen (meist oben rechts).")} />
          </li>
          <li>
            <Bold text={tr("**„App installieren“** oder **„Zum Startbildschirm hinzufügen“** wählen.")} />
          </li>
        </ol>
      )}
    </section>
  );
}
