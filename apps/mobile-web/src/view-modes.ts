import { tr } from "./i18n";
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
  { id: "arena", label: tr("Arena"), needsCamera: false, note: tr("Training mit Hologramm und Trainer") },
  { id: "hybrid", label: tr("Hybrid"), needsCamera: true },
  { id: "echtbild", label: tr("Echtbild"), needsCamera: true },
  { id: "silhouette", label: tr("Silhouette"), needsCamera: true, note: tr("lokal freigestellt") },
  { id: "skelett", label: tr("Skelett"), needsCamera: false },
  { id: "gitter", label: tr("Gittermodell"), needsCamera: false },
  { id: "hologramm", label: tr("Hologramm"), needsCamera: false },
  { id: "muskel", label: tr("Muskelansicht"), needsCamera: false, note: tr("geschätzte Beanspruchung") },
  { id: "zonen", label: tr("Bewegungszonen"), needsCamera: false, note: tr("Bewegungsintensität") },
  { id: "spur", label: tr("Bewegungsspur"), needsCamera: false },
];

/**
 * Die Ansichten in vier Gruppen – statt elf Knöpfen nebeneinander eine Auswahl mit Überschriften (Live-Training und
 * Profil verwenden dieselbe Einteilung). Jede Ansicht steht in genau einer Gruppe.
 */
export const VIEW_GROUPS: Array<{ title: string; note: string; ids: ViewMode[] }> = [
  { title: tr("Mit Trainer"), note: tr("Trainer und Hologramm in der Arena"), ids: ["arena"] },
  { title: tr("Kamerabild"), note: tr("Du selbst, wie die Kamera dich sieht"), ids: ["echtbild", "hybrid", "silhouette"] },
  { title: tr("Figur"), note: tr("Deine Bewegung als Figur"), ids: ["skelett", "gitter", "hologramm"] },
  { title: tr("Muskeln & Bewegung"), note: tr("Welche Muskeln arbeiten, Tempo und Spur (geschätzt)"), ids: ["muskel", "zonen", "spur"] },
];

export const isViewMode = (v: string): v is ViewMode => VIEW_MODES.some((m) => m.id === v);

export const viewLabel = (v: ViewMode): string => VIEW_MODES.find((m) => m.id === v)?.label ?? v;

export function hasLiveStage(mode: ViewMode, avatar: string): boolean {
  return mode === "arena" || mode === "muskel" || mode === "zonen" || mode === "gitter" || mode === "skelett" ||
    mode === "hologramm" || mode === "spur" || (mode === "avatar" && avatar !== "");
}
