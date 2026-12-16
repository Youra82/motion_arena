import { EXERCISES } from "./program/catalog";
import { REPS_MAX, REST_MAX } from "./components/RestDial";

/**
 * Ansagen in Bausteinen: jeder Baustein ist ein vorab aufgenommener Sprach-Schnipsel (public/voice), der Satz entsteht
 * aus mehreren Schnipseln hintereinander. Fehlt ein Schnipsel, spricht die eingebaute Stimme den ganzen Satz.
 * Während der Übung wird nicht gesprochen – den Countdown begleiten Signaltöne (signals.ts).
 * Alle Bausteine, die vorkommen können, liefert `allPhrases()` – daraus wird das Stimmpaket erzeugt.
 */
export type Phrase = string[];

/** Höchste Satzzahl (Planer und „Mein Training“ gehen bis 5) – mit Reserve. */
const SETS_MAX = 6;
/** Satzdauer: Regler und Planer 10 s bis 2 min. */
const DOSE_SECONDS_MIN = 10;
const DOSE_SECONDS_MAX = 120;

export const repsText = (n: number) => `${n} ${n === 1 ? "Wiederholung" : "Wiederholungen"}`;
export const doseText = (st: { reps?: number; seconds?: number }) => (st.reps ? repsText(st.reps) : `${st.seconds} Sekunden`);

/** „Satz 2 von 3, Ausfallschritt“ bzw. „Ausfallschritt, 10 Wiederholungen“. */
export function whatParts(name: string, step: { sets: number; setsDone: number; reps?: number; seconds?: number }): Phrase {
  return step.setsDone > 0 ? [`Satz ${step.setsDone + 1} von ${step.sets},`, `${name}.`] : [`${name},`, `${doseText(step)}.`];
}

export const restText = (seconds: number) => `${seconds} ${seconds === 1 ? "Sekunde" : "Sekunden"} Pause`;
export const restParts = (seconds: number, what: Phrase): Phrase => ["Geschafft.", `${restText(seconds)}.`, "Als Nächstes:", ...what];

/** Feste Ansagen. */
export const FIXED = [
  "Als Nächstes:",
  "Geschafft.",
  "Geschafft! Training beendet. Stark gemacht.",
  "Training beendet.",
  "Stark!",
  "Sprachansage an.",
  "Hallo! So klingt die Sprachansage im Training.",
];

/** Schlüssel eines Bausteins: Satzzeichen am Ende (außer ! und ?) zählen nicht – „Ausfallschritt,“ = „Ausfallschritt.“ */
export function phraseKey(part: string): string {
  return part.trim().replace(/[\s.,:;]+$/, "");
}

/** Alle Bausteine, die in Ansagen vorkommen können (Schlüssel, ohne Doppelte). */
export function allPhrases(): string[] {
  const out = new Set<string>();
  const add = (p: string) => out.add(phraseKey(p));
  FIXED.forEach(add);
  for (let n = 1; n <= REPS_MAX; n++) add(repsText(n));
  for (let s = DOSE_SECONDS_MIN; s <= DOSE_SECONDS_MAX; s++) add(`${s} Sekunden`);
  // Pause: ab 1 s – kehrt man mitten in der Pause zurück, wird die Restzeit angesagt
  for (let s = 1; s <= REST_MAX; s++) add(restText(s));
  for (let m = 2; m <= SETS_MAX; m++) for (let n = 2; n <= m; n++) add(`Satz ${n} von ${m}`);
  EXERCISES.forEach((e) => add(e.name));
  return [...out];
}
