/** Spiegelungsmodi – gemeinsam für Store, Speicherung und Anzeigen. */
/** Spiegelungsmodi aus FEATURES.md. */
export type ViewMode =
  | "arena"
  | "echtbild"
  | "silhouette"
  | "skelett"
  | "gitter"
  | "hologramm"
  | "avatar"
  | "muskel"
  | "zonen"
  | "spur"
  | "hybrid";

export const VIEW_MODES: Array<{ id: ViewMode; label: string; needsCamera: boolean; note?: string }> = [
  { id: "arena", label: "Arena", needsCamera: false, note: "Training mit Hologramm und Trainer" },
  { id: "hybrid", label: "Hybrid", needsCamera: true },
  { id: "echtbild", label: "Echtbild", needsCamera: true },
  { id: "silhouette", label: "Silhouette", needsCamera: true, note: "lokal freigestellt" },
  { id: "skelett", label: "Skelett", needsCamera: false },
  { id: "gitter", label: "Gittermodell", needsCamera: false },
  { id: "hologramm", label: "Hologramm", needsCamera: false },
  { id: "avatar", label: "Avatar", needsCamera: false, note: "Ausgewählte Live-Figur" },
  { id: "muskel", label: "Muskelansicht", needsCamera: false, note: "geschätzte Beanspruchung" },
  { id: "zonen", label: "Bewegungszonen", needsCamera: false, note: "Bewegungsintensität" },
  { id: "spur", label: "Bewegungsspur", needsCamera: false },
];

/**
 * Die Ansichten in vier Gruppen – statt elf Knöpfen nebeneinander eine Auswahl mit Überschriften (Live-Training und
 * Profil verwenden dieselbe Einteilung). Jede Ansicht steht in genau einer Gruppe.
 */
export const VIEW_GROUPS: Array<{ title: string; note: string; ids: ViewMode[] }> = [
  { title: "Mit Trainer", note: "Trainer und Hologramm in der Arena", ids: ["arena"] },
  { title: "Kamerabild", note: "Du selbst, wie die Kamera dich sieht", ids: ["echtbild", "hybrid", "silhouette"] },
  { title: "Figur", note: "Deine Bewegung als Figur", ids: ["skelett", "gitter", "hologramm", "avatar"] },
  { title: "Analyse", note: "Was dein Körper gerade leistet (geschätzt)", ids: ["muskel", "zonen", "spur"] },
];

export const isViewMode = (v: string): v is ViewMode => VIEW_MODES.some((m) => m.id === v);

export const viewLabel = (v: ViewMode): string => VIEW_MODES.find((m) => m.id === v)?.label ?? v;

export function hasLiveStage(mode: ViewMode, avatar: string): boolean {
  return mode === "arena" || mode === "muskel" || mode === "zonen" || mode === "gitter" || mode === "skelett" ||
    mode === "hologramm" || mode === "spur" || (mode === "avatar" && avatar !== "");
}
