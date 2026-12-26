/**
 * Übungskatalog für Programme und den Baukasten.
 *
 * Alle Übungen laufen als geführter Schritt: Der Trainer macht vor, Satz- bzw. Zeitvorgabe mit Countdown – abgehakt
 * wird von Hand. Gezählt wird nicht (auch die Kniebeuge nicht mehr): `tracked: true` würde die Kamera-Zählung wieder
 * einschalten, die der Nutzer nicht braucht.
 */

export type Area = "Aufwärmen" | "Beine" | "Po" | "Rumpf" | "Oberkörper" | "Schultern" | "Kondition" | "Mobilität";

/** Was eine Übung belastet – danach tauscht der Planer bei Beschwerden aus. */
export interface Strain {
  knee?: boolean;
  back?: boolean;
  shoulder?: boolean;
  /** Sprünge (laut, Knie). */
  jump?: boolean;
}

export interface Exercise {
  id: string;
  name: string;
  area: Area;
  /** Wiederholungen oder Haltezeit. */
  measure: "reps" | "time";
  /** Kamera zählt und bewertet (nur Kniebeuge). */
  tracked: boolean;
  /** Drei kurze Hinweise „So geht's“. */
  cues: [string, string, string];
  strain: Strain;
  /** Ohne Geräte und ohne Lärm in der Wohnung machbar. */
  quiet: boolean;
  /** Einseitig: nach der Hälfte jedes Satzes Seite wechseln (Trainer gespiegelt, Doppelton zum Seitenwechsel). */
  sides?: boolean;
}

const ex = (e: Exercise) => e;

export const EXERCISES: Exercise[] = [
  ex({ id: "march", name: "Marschieren auf der Stelle", area: "Aufwärmen", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Aufrecht stehen, locker auf der Stelle gehen", "Knie etwas anheben, Arme schwingen mit", "Langsam beginnen, dann etwas schneller"] }),
  ex({ id: "arm-circles", name: "Armkreisen", area: "Aufwärmen", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Arme seitlich auf Schulterhöhe ausstrecken", "Erst kleine, dann große Kreise", "Nach der Hälfte die Richtung wechseln"] }),
  ex({ id: "torso-twist", name: "Rumpfdrehen im Stand", area: "Aufwärmen", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Füße hüftbreit, Knie leicht gebeugt", "Oberkörper locker nach links und rechts drehen", "Arme schwingen entspannt mit"] }),
  ex({ id: "leg-swings", name: "Beinpendeln", area: "Aufwärmen", measure: "time", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Aufrecht stehen, Hände in die Hüfte", "Ein Bein locker seitlich vor dem Körper hin und her schwingen", "Nach der Hälfte das Bein wechseln"] }),
  ex({ id: "squat", name: "Kniebeugen", area: "Beine", measure: "reps", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Füße schulterbreit, Zehen leicht nach außen", "Hüfte nach hinten, Brust bleibt oben", "Bis die Oberschenkel waagrecht sind, über die Fersen hoch"] }),
  ex({ id: "half-squat", name: "Halbe Kniebeuge", area: "Beine", measure: "reps", tracked: false, quiet: true, strain: {},
    cues: ["Wie eine Kniebeuge, aber nur halb so tief", "Knie zeigen in Richtung der Zehen", "Langsam runter, zügig hoch"] }),
  ex({ id: "prisoner-squat", name: "Kniebeuge, Hände am Kopf", area: "Beine", measure: "reps", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Füße schulterbreit, Hände an den Hinterkopf, Ellbogen nach außen", "Hüfte nach hinten und tief in die Kniebeuge, Brust bleibt oben", "Über die Fersen hoch, nicht am Kopf ziehen"] }),
  ex({ id: "lunge", name: "Ausfallschritt", area: "Beine", measure: "reps", tracked: false, quiet: true, sides: true, strain: { knee: true },
    cues: ["Großer Schritt nach vorn, vorderes Knie bleibt über dem Fuß", "Hinteres Knie fast bis zum Boden", "Nach der Hälfte das Bein wechseln"] }),
  ex({ id: "jump-squat", name: "Sprungkniebeuge", area: "Beine", measure: "reps", tracked: false, quiet: false, strain: { knee: true, jump: true },
    cues: ["In die Kniebeuge gehen, Arme nach vorn", "Kräftig senkrecht nach oben abspringen", "Weich auf dem ganzen Fuß landen und direkt wieder tief"] }),
  ex({ id: "jump-lunge", name: "Sprungausfallschritt", area: "Beine", measure: "reps", tracked: false, quiet: false, strain: { knee: true, jump: true },
    cues: ["Tief in den Ausfallschritt, Oberkörper aufrecht", "Abspringen und die Beine in der Luft wechseln", "Weich landen – beide Beine zusammen sind eine Wiederholung"] }),
  ex({ id: "calf-raise", name: "Wadenheben", area: "Beine", measure: "reps", tracked: false, quiet: true, strain: {},
    cues: ["Aufrecht stehen, Füße hüftbreit", "Langsam auf die Zehenspitzen hoch, oben kurz halten", "Fersen kontrolliert wieder absenken"] }),
  ex({ id: "side-leg-raise", name: "Beinheben seitlich", area: "Po", measure: "reps", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Aufrecht stehen, Hände in die Hüfte", "Gestrecktes Bein langsam zur Seite heben, Oberkörper bleibt aufrecht", "Nach der Hälfte das Bein wechseln"] }),
  ex({ id: "glute-bridge", name: "Glute-Brücke", area: "Po", measure: "reps", tracked: false, quiet: true, strain: {},
    cues: ["Rücken auf dem Boden, Füße aufgestellt", "Becken anheben, bis Knie, Hüfte und Schultern eine Linie bilden", "Oben kurz den Po anspannen"] }),
  ex({ id: "table-bridge", name: "Tischbrücke", area: "Po", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true },
    cues: ["Hinsetzen, Knie gebeugt, Hände hinter dem Po auf den Boden", "Hüfte anheben, bis Knie, Hüfte und Schultern eine Linie bilden", "Langsam wieder absenken, Arme bleiben gestreckt"] }),
  ex({ id: "plank", name: "Unterarmstütz", area: "Rumpf", measure: "time", tracked: false, quiet: true, strain: { back: true, shoulder: true },
    cues: ["Ellbogen unter den Schultern", "Körper bildet eine gerade Linie", "Bauch fest, ruhig weiteratmen"] }),
  ex({ id: "dead-bug", name: "Toter Käfer", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: {},
    cues: ["Rückenlage, Arme und Knie nach oben", "Gegenüberliegenden Arm und Bein langsam strecken", "Unterer Rücken bleibt am Boden"] }),
  ex({ id: "side-plank", name: "Seitstütz", area: "Rumpf", measure: "time", tracked: false, quiet: true, sides: true, strain: { shoulder: true, back: true },
    cues: ["Auf einen Unterarm stützen, Ellbogen unter der Schulter", "Becken anheben, Körper gerade", "Halbe Zeit je Seite"] }),
  ex({ id: "side-plank-arm", name: "Seitstütz mit Armstrecken", area: "Rumpf", measure: "reps", tracked: false, quiet: true, sides: true, strain: { shoulder: true, back: true },
    cues: ["Seitstütz auf dem gestreckten Arm, Hand unter der Schulter", "Den freien Arm vor der Brust senkrecht nach oben strecken", "Hüfte hoch halten, nach der Hälfte die Seite wechseln"] }),
  ex({ id: "bird-dog", name: "Vierfüßlerstand diagonal", area: "Rumpf", measure: "reps", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Hände unter den Schultern, Knie unter der Hüfte", "Arm und Gegenbein lang strecken, Becken bleibt waagrecht", "Nach der Hälfte die Seite wechseln"] }),
  ex({ id: "sit-up", name: "Sit-up", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Füße aufgestellt, Hände an den Schläfen", "Oberkörper mit der Kraft des Bauchs aufrollen", "Langsam abrollen, nicht am Kopf ziehen"] }),
  ex({ id: "bicycle-crunch", name: "Fahrrad-Crunch", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Schultern angehoben, Hände am Kopf", "Ellbogen zum gegenüberliegenden Knie, anderes Bein strecken", "Links und rechts zusammen sind eine Wiederholung"] }),
  ex({ id: "russian-twist", name: "Russian Twist", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Hinsetzen, Knie gebeugt, Oberkörper leicht zurücklehnen", "Hände im Bogen von einer Seite zur anderen, Oberkörper dreht mit", "Beide Seiten zusammen sind eine Wiederholung"] }),
  ex({ id: "leg-raise", name: "Beinheben liegend", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Arme neben dem Körper", "Gestreckte Beine bis zur Senkrechten heben", "Langsam senken, unterer Rücken bleibt am Boden"] }),
  ex({ id: "knee-pushup", name: "Liegestütz auf den Knien", area: "Oberkörper", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true, knee: true },
    cues: ["Hände etwas breiter als die Schultern", "Körper von Knie bis Kopf gerade", "Brust kontrolliert Richtung Boden"] }),
  ex({ id: "pushup", name: "Liegestütz", area: "Oberkörper", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true, back: true },
    cues: ["Hände etwas breiter als die Schultern, Beine gestreckt", "Körper von Kopf bis Ferse in einer Linie, Bauch fest", "Brust fast bis zum Boden senken, dann hochdrücken"] }),
  ex({ id: "jumping-jack", name: "Hampelmann", area: "Kondition", measure: "time", tracked: false, quiet: false, strain: { knee: true, jump: true },
    cues: ["Beine auseinander springen, Arme über den Kopf", "Zurück in die Ausgangsstellung", "Locker auf den Fußballen landen"] }),
  ex({ id: "step-jack", name: "Hampelmann ohne Sprung", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Abwechselnd ein Bein zur Seite setzen", "Arme dabei über den Kopf führen", "Zügiges Tempo, kein Sprung"] }),
  ex({ id: "high-knees", name: "Knieheben im Stand", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Aufrecht stehen", "Knie abwechselnd bis Hüfthöhe", "Arme schwingen mit"] }),
  ex({ id: "burpee-light", name: "Burpee ohne Sprung", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: { knee: true, back: true, shoulder: true },
    cues: ["In die Hocke, Hände auf den Boden", "Beine nach hinten in den Stütz setzen", "Zurück und aufrichten"] }),
  ex({ id: "burpee", name: "Burpee mit Sprung", area: "Kondition", measure: "reps", tracked: false, quiet: false, strain: { knee: true, back: true, shoulder: true, jump: true },
    cues: ["In die Hocke, Hände auf den Boden, Füße nach hinten springen", "Im Stütz kurz fest bleiben, dann Füße wieder nach vorn", "Aufrichten und mit den Armen über dem Kopf hochspringen"] }),
  ex({ id: "mountain-climber", name: "Bergsteiger", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: { shoulder: true },
    cues: ["Hoher Stütz, Hände unter den Schultern", "Knie abwechselnd zügig zur Brust ziehen", "Hüfte bleibt tief, Rücken gerade"] }),
  ex({ id: "skater-step", name: "Eisschnellläufer-Schritt", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Großer Seitschritt nach rechts, linkes Bein kreuzt hinten", "Dann zur anderen Seite", "Ohne Sprung, Oberkörper leicht nach vorn"] }),
  ex({ id: "cat-cow", name: "Katze-Kuh", area: "Mobilität", measure: "reps", tracked: false, quiet: true, strain: {},
    cues: ["Vierfüßlerstand", "Rücken rund machen, Kinn zur Brust", "Rücken sanft durchhängen lassen, Blick nach vorn"] }),
  ex({ id: "down-dog", name: "Herabschauender Hund", area: "Mobilität", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true },
    cues: ["Hoher Stütz, Hände unter den Schultern", "Hüfte weit nach oben und hinten schieben, Arme und Rücken lang", "Fersen Richtung Boden, dann zurück in den Stütz"] }),
  ex({ id: "hip-circles", name: "Hüftkreisen", area: "Mobilität", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Hände in die Hüfte", "Große, langsame Kreise", "Nach der Hälfte die Richtung wechseln"] }),
  ex({ id: "shoulder-circles", name: "Schulterkreisen", area: "Mobilität", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Arme locker hängen lassen", "Schultern groß nach hinten kreisen", "Nach der Hälfte nach vorn"] }),
];

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

/**
 * Entfernte Übungen (ihre Vorlage arbeitete mit Gerät: Wand, Band, Hanteln, Boxhandschuhe). Gespeicherte Trainings
 * laden ohne sie weiter, statt ganz verworfen zu werden.
 */
export const REMOVED_IDS: ReadonlySet<string> = new Set(["wall-pushup", "chest-press", "lateral-raise", "scap-squeeze", "shadow-boxing"]);

/** Eigenes Training: jede Übung höchstens einmal – also so viele Schritte, wie es Übungen gibt. */
export const CUSTOM_MAX_STEPS = EXERCISES.length;

export function exerciseById(id: string): Exercise | undefined {
  return BY_ID.get(id);
}

export function isExerciseId(id: unknown): id is string {
  return typeof id === "string" && BY_ID.has(id);
}
