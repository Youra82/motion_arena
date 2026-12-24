import type { CSSProperties } from "react";
import { viewLabel, type ViewMode } from "../view-modes";
import { trainerPhoto } from "./common";

/** Kurzer Satz je Darstellung: was man im Training von sich selbst sieht. */
export const LOOK_NOTE: Record<ViewMode, string> = {
  arena: "Dein Umriss als Hologramm neben dem Trainer",
  hologramm: "Deine Figur aus blauem Licht",
  muskel: "Trainierte Muskeln leuchten rot und gelb",
  avatar: "Deine gewählte Figur in Echt",
  echtbild: "Du selbst im Kamerabild",
  hybrid: "Halb Kamerabild, halb Hologramm",
  silhouette: "Dein Umriss in einer Farbe",
  skelett: "Nur Gelenke und Linien",
  gitter: "Leuchtendes Netz über dem Körper",
  zonen: "Farbe zeigt, wie stark du dich bewegst",
  spur: "Hologramm mit Nachleuchten",
};

/** Reihenfolge in der Auswahl: die beliebtesten Figuren zuerst. */
export const LOOKS = Object.keys(LOOK_NOTE) as ViewMode[];

/** Die eigene Figur als Vorschau in der gewählten Darstellung (Standfoto des Avatars, eingefärbt per CSS). */
export function LookFigure({ avatar, view, className = "" }: { avatar: string; view: ViewMode; className?: string }) {
  const src = trainerPhoto(avatar);
  // Absolute Adresse: relative url() in CSS-Variablen würde sich auf die CSS-Datei beziehen
  const style = { "--figure": `url("${new URL(src, document.baseURI).href}")` } as CSSProperties;
  return (
    <span className={`look look-${view} ${className}`} style={style} role="img" aria-label={`Vorschau: ${viewLabel(view)}`}>
      {view === "spur" && <img className="look-ghost" src={src} alt="" />}
      <img src={src} alt="" />
      <i />
      {view === "skelett" && (
        <svg viewBox="0 0 100 200" aria-hidden="true">
          <circle cx="50" cy="16" r="10" />
          <path d="M50 26V40M32 42H68M32 42L25 72L22 100M68 42L75 72L78 100M32 42L39 98M68 42L61 98M39 98H61M39 98L36 142L34 186M61 98L64 142L66 186" />
          {[[32, 42], [68, 42], [25, 72], [75, 72], [22, 100], [78, 100], [39, 98], [61, 98], [36, 142], [64, 142], [34, 186], [66, 186]].map(([x, y]) => (
            <circle key={`${x}-${y}`} className="joint" cx={x} cy={y} r="3.2" />
          ))}
        </svg>
      )}
    </span>
  );
}
