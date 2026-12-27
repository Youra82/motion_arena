import { viewLabel, type ViewMode } from "../view-modes";
import { tr } from "../i18n";

/** Kurzer Satz je Darstellung: was man im Training von sich selbst sieht. */
export const LOOK_NOTE: Record<Exclude<ViewMode, "avatar">, string> = {
  arena: tr("Dein Umriss als Hologramm neben dem Trainer"),
  hologramm: tr("Deine Figur aus blauem Licht"),
  muskel: tr("Trainierte Muskeln leuchten rot und gelb"),
  echtbild: tr("Du selbst, mitten in der Arena"),
  hybrid: tr("Halb Kamerabild, halb Hologramm"),
  silhouette: tr("Dein Umriss in einer Farbe"),
  skelett: tr("Nur Gelenke und Linien"),
  gitter: tr("Leuchtendes Netz über dem Körper"),
  zonen: tr("Farbe zeigt, wie stark du dich bewegst"),
  spur: tr("Hologramm mit Nachleuchten"),
};

/** Reihenfolge in der Auswahl: die beliebtesten Figuren zuerst. */
export const LOOKS = Object.keys(LOOK_NOTE) as Array<keyof typeof LOOK_NOTE>;

/** Avatare mit Frauenkörper – im Hologramm zählt nur der Körper, nicht die Person. */
const WOMEN = new Set(["elena", "mia", "aiko", "nova", "raven", "sara", "zara"]);
export type Body = "mann" | "frau";
export const bodyOf = (avatar: string): Body => (WOMEN.has(avatar) ? "frau" : "mann");

/**
 * Vorschau der eigenen Figur in der gewählten Darstellung: fertiges Bild der Lichtfigur aus dem Training
 * (scripts/render-look-figures.cjs). Bewusst ohne CSS-Filter und Masken – Safari auf dem iPhone zeichnet solche
 * Ebenen nicht zuverlässig, wenn sie erst durch Scrollen sichtbar werden.
 */
export function LookFigure({ avatar, view, className = "" }: { avatar: string; view: ViewMode; className?: string }) {
  return (
    <span className={`look look-${view} ${className}`} role="img" aria-label={tr("Vorschau: {viewLabel}", { viewLabel: viewLabel(view) })}>
      <img src={`${import.meta.env.BASE_URL}menu/ansichten/${bodyOf(avatar)}-${view}.webp`} width={400} height={680} alt="" />
    </span>
  );
}
