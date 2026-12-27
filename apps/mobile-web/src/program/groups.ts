import { EXERCISES, type Area, type Exercise } from "./catalog";

/** Yoga-Haltungen: bleiben in ihrem Körperbereich und stehen zusätzlich in der Gruppe „Yoga“. */
const YOGA_IDS = ["cat-cow", "down-dog", "cobra", "child-pose", "forward-fold"];

/** Gruppen der Übungsauswahl beim Selbstbauen: Körperbereiche, dazu Sammlungen (`ids`), die Übungen ein zweites Mal zeigen. */
export const EXERCISE_GROUPS: Array<{ title: string; areas: Area[]; icon: Area; ids?: string[] }> = [
  { title: "Aufwärmen", areas: ["Aufwärmen"], icon: "Aufwärmen" },
  { title: "Beine & Po", areas: ["Beine", "Po"], icon: "Beine" },
  { title: "Rumpf", areas: ["Rumpf"], icon: "Rumpf" },
  { title: "Oberkörper & Schultern", areas: ["Oberkörper", "Schultern"], icon: "Oberkörper" },
  { title: "Kondition", areas: ["Kondition"], icon: "Kondition" },
  { title: "Mobilität", areas: ["Mobilität"], icon: "Mobilität" },
  { title: "Yoga", areas: [], icon: "Mobilität", ids: YOGA_IDS },
];

export function exercisesIn(title: string): Exercise[] {
  const g = EXERCISE_GROUPS.find((x) => x.title === title);
  if (!g) return [];
  return g.ids ? EXERCISES.filter((e) => g.ids!.includes(e.id)) : EXERCISES.filter((e) => g.areas.includes(e.area));
}

/** Kleines Bild der Übung für die Auswahl (tools/figuren/uebungsbilder.py). */
export const exercisePicture = (id: string) => `${import.meta.env.BASE_URL}menu/uebungen/${id}.webp`;
