import { EXERCISES, type Area, type Exercise } from "./catalog";

/** Yoga-Haltungen: bleiben in ihrem Körperbereich und stehen zusätzlich in der Gruppe „Yoga“. */
const YOGA_IDS = [
  "mountain-pose", "warrior-one", "warrior-two", "triangle-pose", "side-angle", "tree-pose", "chair-pose", "goddess", "forward-fold",
  "down-dog", "cat-cow", "cobra", "child-pose", "dancer-pose", "camel-pose", "pigeon-pose", "boat-pose", "seated-twist", "seated-fold", "garland-pose",
];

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
  return g.ids ? g.ids.flatMap((id) => EXERCISES.filter((e) => e.id === id)) : EXERCISES.filter((e) => g.areas.includes(e.area));
}

/** Kleines Bild der Übung für die Auswahl, vorgemacht vom gewählten Trainer (tools/figuren/uebungsbilder.py). */
export const exercisePicture = (id: string, trainer: string) => `${import.meta.env.BASE_URL}menu/uebungen/${trainer}/${id}.webp`;
