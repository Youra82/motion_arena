import { viewLabel, type ViewMode } from "../view-modes";

/** Kurzer Satz je Darstellung: was man im Training von sich selbst sieht. */
export const LOOK_NOTE: Record<Exclude<ViewMode, "avatar">, string> = {
  arena: "Dein Umriss als Hologramm neben dem Trainer",
  hologramm: "Deine Figur aus blauem Licht",
  muskel: "Trainierte Muskeln leuchten rot und gelb",
  echtbild: "Du selbst, mitten in der Arena",
  hybrid: "Halb Kamerabild, halb Hologramm",
  silhouette: "Dein Umriss in einer Farbe",
  skelett: "Nur Gelenke und Linien",
  gitter: "Leuchtendes Netz über dem Körper",
  zonen: "Farbe zeigt, wie stark du dich bewegst",
  spur: "Hologramm mit Nachleuchten",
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
    <span className={`look look-${view} ${className}`} role="img" aria-label={`Vorschau: ${viewLabel(view)}`}>
      <img src={`${import.meta.env.BASE_URL}menu/ansichten/${bodyOf(avatar)}-${view}.webp`} width={400} height={680} alt="" />
    </span>
  );
}
