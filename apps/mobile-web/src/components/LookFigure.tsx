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

/** Avatare mit Frauenkörper – im Hologramm zählt nur der Körper, nicht die Person. */
const WOMEN = new Set(["elena", "mia", "aiko", "nova", "raven", "sara", "zara"]);
export type Body = "mann" | "frau";
export const bodyOf = (avatar: string): Body => (WOMEN.has(avatar) ? "frau" : "mann");

/** Ansichten mit eigenem Bild der Lichtfigur (scripts/render-look-figures.cjs), die übrigen nutzen das Hologramm. */
const RENDERED = new Set<ViewMode>(["hologramm", "muskel", "zonen", "gitter", "skelett"]);

/**
 * Vorschau der eigenen Figur in der gewählten Darstellung: die echte Lichtfigur aus dem Training. Nur die Ansicht
 * „Avatar“ zeigt die gewählte Person.
 */
export function LookFigure({ avatar, view, className = "" }: { avatar: string; view: ViewMode; className?: string }) {
  const light = `${import.meta.env.BASE_URL}menu/looks/${bodyOf(avatar)}-${RENDERED.has(view) ? view : "hologramm"}.webp`;
  const src = view === "avatar" ? trainerPhoto(avatar) : light;
  // Absolute Adresse: relative url() in CSS-Variablen würde sich auf die CSS-Datei beziehen
  const style = { "--figure": `url("${new URL(src, document.baseURI).href}")` } as CSSProperties;
  return (
    <span className={`look look-${view} ${className}`} style={style} role="img" aria-label={`Vorschau: ${viewLabel(view)}`}>
      {view === "spur" && <img className="look-ghost" src={src} alt="" />}
      <img src={src} alt="" />
      <i />
    </span>
  );
}
