import { useEffect, useRef, type ReactNode } from "react";
import { ICONS, Icon } from "./common";
import { tr } from "../i18n";

/**
 * Bausteine für Menüs und Untermenüs – überall gleich: ein Menü ist eine Liste von Zeilen (Symbol, Titel, aktueller
 * Wert, Pfeil), ein Tippen öffnet das Untermenü mit Zurück-Pfeil und Überschrift.
 */
export function MenuList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul className="group-list" aria-label={label}>
      {children}
    </ul>
  );
}

export function MenuRow({ icon, title, value, onClick }: { icon: string; title: string; value?: string; onClick: () => void }) {
  return (
    <li>
      <button className="group-row" onClick={onClick}>
        <span className="group-icon">
          <Icon d={icon} size={20} />
        </span>
        <span className="group-text">
          <b>{title}</b>
          {value && <small>{value}</small>}
        </span>
        <Icon d={ICONS.next} size={18} className="group-go" />
      </button>
    </li>
  );
}

/** Kopf eines Untermenüs: Zurück-Pfeil + Überschrift; beim Öffnen nach oben und Fokus auf die Überschrift. */
export function SubHead({ title, onBack, backLabel = tr("Zurück") }: { title: string; onBack: () => void; backLabel?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    ref.current?.focus({ preventScroll: true });
  }, [title]);
  return (
    <div className="sub-head">
      <button className="nx-icon-btn" aria-label={backLabel} onClick={onBack}>
        <Icon d={ICONS.back} />
      </button>
      <h1 className="page-title" ref={ref} tabIndex={-1}>
        {title}
      </h1>
    </div>
  );
}
