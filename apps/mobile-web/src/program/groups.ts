import { EXERCISES, type Area, type Exercise } from "./catalog";

/** Körperbereiche als Gruppen der Übungsauswahl beim Selbstbauen. */
export const EXERCISE_GROUPS: Array<{ title: string; areas: Area[]; icon: Area }> = [
  { title: "Aufwärmen", areas: ["Aufwärmen"], icon: "Aufwärmen" },
  { title: "Beine & Po", areas: ["Beine", "Po"], icon: "Beine" },
  { title: "Rumpf", areas: ["Rumpf"], icon: "Rumpf" },
  { title: "Oberkörper & Schultern", areas: ["Oberkörper", "Schultern"], icon: "Oberkörper" },
  { title: "Kondition", areas: ["Kondition"], icon: "Kondition" },
  { title: "Mobilität", areas: ["Mobilität"], icon: "Mobilität" },
];

export function exercisesIn(title: string): Exercise[] {
  const g = EXERCISE_GROUPS.find((x) => x.title === title);
  return g ? EXERCISES.filter((e) => g.areas.includes(e.area)) : [];
}

/** Kleines Bild der Übung für die Auswahl (tools/figuren/uebungsbilder.py). */
export const exercisePicture = (id: string) => `${import.meta.env.BASE_URL}menu/uebungen/${id}.webp`;
