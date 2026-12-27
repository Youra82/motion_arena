import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tr } from "../i18n";

/**
 * Auswahlfenster für eine Untergruppe (z. B. Ansicht, Trainingseinstellungen): Fokus geht hinein, Escape oder ein
 * Tippen daneben schließt, danach springt der Fokus zurück. Der Inhalt darf den Zustand ändern, ohne dass der Fokus
 * springt (onClose wird nur über eine Referenz gelesen).
 */
export function Sheet({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("[aria-pressed='true'], .sheet-body button, .sheet-body input, button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
      prev?.focus();
    };
  }, []);
  // Direkt an <body> hängen: Karten mit Animation/Filter würden ein „fixed“-Fenster sonst auf ihre eigene Breite einengen
  return createPortal(
    <div className="picker-backdrop sheet-backdrop" onClick={() => close.current()}>
      <div className={`picker-dialog sheet ${className}`} role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="picker-head">
          <h2>{title}</h2>
          <button className="btn btn-ghost" onClick={() => close.current()}>{tr("Schließen")}</button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
