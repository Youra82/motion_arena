import { EXERCISES, type Area, type Exercise } from "./catalog";

/** Körperbereiche als Menügruppen – gleich in „Training“ und beim Selbstbauen. */
export const EXERCISE_GROUPS: Array<{ title: string; areas: Area[]; icon: Area }> = [
  { title: "Beine & Po", areas: ["Beine", "Po"], icon: "Beine" },
  { title: "Rumpf", areas: ["Rumpf"], icon: "Rumpf" },
  { title: "Oberkörper & Schultern", areas: ["Oberkörper", "Schultern"], icon: "Oberkörper" },
  { title: "Ausdauer", areas: ["Ausdauer"], icon: "Ausdauer" },
  { title: "Mobilität", areas: ["Mobilität"], icon: "Mobilität" },
];

/** Symbol je Körperbereich (SVG-Pfad). */
export const AREA_ICON: Record<Area, string> = {
  Beine: "M9 3v7l-3 11M15 3v7l3 11M9 10h6",
  Po: "M5 12a7 7 0 0 0 14 0M12 5v7",
  Rumpf: "M8 3h8l1 9-1 9H8l-1-9z",
  Oberkörper: "M4 8l8-4 8 4M6 8v6M18 8v6M9 21h6",
  Schultern: "M3 10c3-5 15-5 18 0M7 10v9M17 10v9",
  Ausdauer: "M3 12h4l2-6 4 12 2-6h6",
  Mobilität: "M12 3a9 9 0 1 0 9 9M21 3v6h-6",
};

export function exercisesIn(title: string): Exercise[] {
  const g = EXERCISE_GROUPS.find((x) => x.title === title);
  return g ? EXERCISES.filter((e) => g.areas.includes(e.area)) : [];
}
