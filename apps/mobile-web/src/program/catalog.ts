/**
 * Übungskatalog für Programme und den Baukasten.
 *
 * Alle Übungen laufen als geführter Schritt: Der Trainer macht vor, Satz- bzw. Zeitvorgabe mit Countdown – abgehakt
 * wird von Hand. Gezählt wird nicht (auch die Kniebeuge nicht mehr): `tracked: true` würde die Kamera-Zählung wieder
 * einschalten, die der Nutzer nicht braucht.
 */

import { tr } from "../i18n";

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
  /**
   * Einseitig: nach der Hälfte jedes Satzes Seite wechseln (Trainer gespiegelt, Doppelton zum Seitenwechsel);
   * "each" = nach jeder Wiederholung (Übungen, deren Wiederholung einmal durch den ganzen Ablauf geht).
   */
  sides?: boolean | "each";
}

const ex = (e: Exercise): Exercise => ({ ...e, name: tr(e.name), cues: [tr(e.cues[0]), tr(e.cues[1]), tr(e.cues[2])] });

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
  ex({ id: "sumo-squat", name: "Sumo-Kniebeuge", area: "Beine", measure: "reps", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Füße weit auseinander, Zehen nach außen", "Senkrecht nach unten, Knie zeigen zu den Zehen", "Über die Fersen hoch und oben den Po anspannen"] }),
  ex({ id: "lunge", name: "Ausfallschritt", area: "Beine", measure: "reps", tracked: false, quiet: true, sides: true, strain: { knee: true },
    cues: ["Großer Schritt nach vorn, vorderes Knie bleibt über dem Fuß", "Hinteres Knie fast bis zum Boden", "Nach der Hälfte das Bein wechseln"] }),
  ex({ id: "reverse-lunge", name: "Ausfallschritt nach hinten", area: "Beine", measure: "reps", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Aufrecht stehen, einen großen Schritt nach hinten setzen", "Beide Knie beugen, das hintere fast bis zum Boden", "Kräftig zurück in den Stand – beide Beine im Wechsel"] }),
  ex({ id: "lateral-lunge", name: "Ausfallschritt zur Seite", area: "Beine", measure: "reps", tracked: false, quiet: true, sides: true, strain: { knee: true },
    cues: ["Weiten Schritt zur Seite, Füße zeigen nach vorn", "Ein Knie beugen, das andere Bein bleibt gestreckt", "Hüfte nach hinten, dann kräftig zurück – nach der Hälfte die Seite wechseln"] }),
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
  ex({ id: "single-leg-bridge", name: "Einbeinige Glute-Brücke", area: "Po", measure: "reps", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Rückenlage, ein Fuß aufgestellt, das andere Bein gestreckt", "Becken über die Ferse anheben, Hüfte bleibt gerade", "Langsam senken, nach der Hälfte das Bein wechseln"] }),
  ex({ id: "table-bridge", name: "Tischbrücke", area: "Po", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true },
    cues: ["Hinsetzen, Knie gebeugt, Hände hinter dem Po auf den Boden", "Hüfte anheben, bis Knie, Hüfte und Schultern eine Linie bilden", "Langsam wieder absenken, Arme bleiben gestreckt"] }),
  ex({ id: "donkey-kick", name: "Beinheben im Vierfüßlerstand", area: "Po", measure: "reps", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Hände unter den Schultern, Knie unter der Hüfte", "Ein gebeugtes Bein nach hinten oben drücken, Fußsohle zur Decke", "Rücken bleibt gerade, nach der Hälfte das Bein wechseln"] }),
  ex({ id: "fire-hydrant", name: "Seitheben im Vierfüßlerstand", area: "Po", measure: "reps", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Vierfüßlerstand, Rücken gerade, Bauch fest", "Ein gebeugtes Bein zur Seite heben, Becken bleibt ruhig", "Langsam senken, nach der Hälfte das Bein wechseln"] }),
  ex({ id: "standing-scale", name: "Standwaage", area: "Po", measure: "reps", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Auf einem Bein stehen, Knie leicht gebeugt", "Oberkörper nach vorn neigen, das andere Bein gestreckt nach hinten", "Waagrecht kurz halten, zurück – nach der Hälfte das Bein wechseln"] }),
  ex({ id: "plank", name: "Unterarmstütz", area: "Rumpf", measure: "time", tracked: false, quiet: true, strain: { back: true, shoulder: true },
    cues: ["Ellbogen unter den Schultern", "Körper bildet eine gerade Linie", "Bauch fest, ruhig weiteratmen"] }),
  ex({ id: "shoulder-tap", name: "Stütz mit Schulterantippen", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true, back: true },
    cues: ["Hoher Stütz, Füße etwas breiter als die Hüfte", "Mit einer Hand die gegenüberliegende Schulter antippen", "Becken bleibt ruhig – links und rechts sind eine Wiederholung"] }),
  ex({ id: "dead-bug", name: "Toter Käfer", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: {},
    cues: ["Rückenlage, Arme und Knie nach oben", "Gegenüberliegenden Arm und Bein langsam strecken", "Unterer Rücken bleibt am Boden"] }),
  ex({ id: "side-plank", name: "Seitstütz", area: "Rumpf", measure: "time", tracked: false, quiet: true, sides: true, strain: { shoulder: true, back: true },
    cues: ["Auf einen Unterarm stützen, Ellbogen unter der Schulter", "Becken anheben, Körper gerade", "Halbe Zeit je Seite"] }),
  ex({ id: "side-plank-arm", name: "Seitstütz mit Armstrecken", area: "Rumpf", measure: "reps", tracked: false, quiet: true, sides: true, strain: { shoulder: true, back: true },
    cues: ["Seitstütz auf dem gestreckten Arm, Hand unter der Schulter", "Den freien Arm vor der Brust senkrecht nach oben strecken", "Hüfte hoch halten, nach der Hälfte die Seite wechseln"] }),
  ex({ id: "bird-dog", name: "Vierfüßlerstand diagonal", area: "Rumpf", measure: "reps", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Hände unter den Schultern, Knie unter der Hüfte", "Arm und Gegenbein lang strecken, Becken bleibt waagrecht", "Nach der Hälfte die Seite wechseln"] }),
  ex({ id: "superman", name: "Superman", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Bauchlage, Arme nach vorn gestreckt", "Arme, Brust und Beine gleichzeitig leicht anheben", "Blick zum Boden, oben kurz halten und langsam senken"] }),
  ex({ id: "sit-up", name: "Sit-up", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Füße aufgestellt, Hände an den Schläfen", "Oberkörper mit der Kraft des Bauchs aufrollen", "Langsam abrollen, nicht am Kopf ziehen"] }),
  ex({ id: "crunch", name: "Crunch", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Füße aufgestellt, Hände am Hinterkopf", "Nur Kopf und Schultern vom Boden lösen", "Langsam senken, nicht am Kopf ziehen"] }),
  ex({ id: "heel-touch", name: "Fersen antippen", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Füße aufgestellt, Schultern leicht angehoben", "Seitlich beugen und mit der Hand zur Ferse", "Links und rechts zusammen sind eine Wiederholung"] }),
  ex({ id: "standing-crunch", name: "Knie zum Ellbogen", area: "Rumpf", measure: "reps", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Aufrecht stehen, eine Hand an den Kopf", "Knie heben und den gegenüberliegenden Ellbogen dorthin führen", "Nach der Hälfte die Seite wechseln"] }),
  ex({ id: "bicycle-crunch", name: "Fahrrad-Crunch", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Schultern angehoben, Hände am Kopf", "Ellbogen zum gegenüberliegenden Knie, anderes Bein strecken", "Links und rechts zusammen sind eine Wiederholung"] }),
  ex({ id: "air-bike", name: "Radfahren im Liegen", area: "Rumpf", measure: "time", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Kopf und Schultern liegen entspannt am Boden", "Beine anheben und ruhig in die Luft Rad fahren", "Unterer Rücken bleibt fest am Boden"] }),
  ex({ id: "reverse-crunch", name: "Umgekehrter Crunch", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Arme neben dem Körper, Knie gebeugt", "Knie zur Brust ziehen und das Becken leicht abheben", "Beine langsam senken, ohne Schwung"] }),
  ex({ id: "flutter-kicks", name: "Flatterbeine", area: "Rumpf", measure: "time", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, gestreckte Beine knapp über den Boden heben", "Beine im Wechsel kurz auf und ab bewegen", "Unterer Rücken bleibt am Boden – sonst Beine höher nehmen"] }),
  ex({ id: "scissor-legs", name: "Beinschere", area: "Rumpf", measure: "time", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, gestreckte Beine etwas anheben", "Beine öffnen und abwechselnd übereinander kreuzen", "Langsam und gleichmäßig, Bauch bleibt fest"] }),
  ex({ id: "v-up", name: "Klappmesser", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Lang gestreckt auf den Rücken legen, Arme über dem Kopf", "Oberkörper und Beine gleichzeitig heben, Hände zu den Füßen", "Langsam wieder lang machen, ohne Schwung"] }),
  ex({ id: "russian-twist", name: "Russian Twist", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Hinsetzen, Knie gebeugt, Oberkörper leicht zurücklehnen", "Hände im Bogen von einer Seite zur anderen, Oberkörper dreht mit", "Beide Seiten zusammen sind eine Wiederholung"] }),
  ex({ id: "leg-raise", name: "Beinheben liegend", area: "Rumpf", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, Arme neben dem Körper", "Gestreckte Beine bis zur Senkrechten heben", "Langsam senken, unterer Rücken bleibt am Boden"] }),
  ex({ id: "hollow-hold", name: "Schiffchen halten", area: "Rumpf", measure: "time", tracked: false, quiet: true, strain: { back: true },
    cues: ["Rückenlage, unteren Rücken fest in den Boden drücken", "Schultern und gestreckte Beine etwas anheben", "Spannung halten und ruhig weiteratmen"] }),
  ex({ id: "knee-pushup", name: "Liegestütz auf den Knien", area: "Oberkörper", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true, knee: true },
    cues: ["Hände etwas breiter als die Schultern", "Körper von Knie bis Kopf gerade", "Brust kontrolliert Richtung Boden"] }),
  ex({ id: "pushup", name: "Liegestütz", area: "Oberkörper", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true, back: true },
    cues: ["Hände etwas breiter als die Schultern, Beine gestreckt", "Körper von Kopf bis Ferse in einer Linie, Bauch fest", "Brust fast bis zum Boden senken, dann hochdrücken"] }),
  ex({ id: "close-pushup", name: "Enger Liegestütz", area: "Oberkörper", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true, back: true },
    cues: ["Hoher Stütz, Hände eng unter der Brust", "Ellbogen dicht am Körper beugen, Brust zu den Händen", "Körper bleibt gerade, kräftig hochdrücken"] }),
  ex({ id: "wide-pushup", name: "Breiter Liegestütz", area: "Oberkörper", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true, back: true },
    cues: ["Hände deutlich breiter als die Schultern aufsetzen", "Brust langsam Richtung Boden senken, Bauch fest", "Hochdrücken, ohne ins Hohlkreuz zu fallen"] }),
  ex({ id: "pike-pushup", name: "Pike-Liegestütz", area: "Oberkörper", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true },
    cues: ["Hüfte hoch, Körper wie ein umgedrehtes V", "Ellbogen beugen, Kopf Richtung Boden senken", "Über die Schultern wieder hochdrücken"] }),
  ex({ id: "inchworm", name: "Raupengang", area: "Oberkörper", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true, back: true },
    cues: ["Aus dem Stand nach vorn beugen, Hände auf den Boden", "Mit den Händen nach vorn in den Stütz laufen", "Mit den Händen zurücklaufen und wieder aufrichten"] }),
  ex({ id: "jumping-jack", name: "Hampelmann", area: "Kondition", measure: "time", tracked: false, quiet: false, strain: { knee: true, jump: true },
    cues: ["Beine auseinander springen, Arme über den Kopf", "Zurück in die Ausgangsstellung", "Locker auf den Fußballen landen"] }),
  ex({ id: "step-jack", name: "Hampelmann ohne Sprung", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Abwechselnd ein Bein zur Seite setzen", "Arme dabei über den Kopf führen", "Zügiges Tempo, kein Sprung"] }),
  ex({ id: "high-knees", name: "Knieheben im Stand", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Aufrecht stehen", "Knie abwechselnd bis Hüfthöhe", "Arme schwingen mit"] }),
  ex({ id: "butt-kicks", name: "Anfersen", area: "Kondition", measure: "time", tracked: false, quiet: false, strain: { jump: true },
    cues: ["Locker auf der Stelle laufen", "Fersen abwechselnd Richtung Po ziehen", "Weich auf dem Vorfuß landen, Oberkörper aufrecht"] }),
  ex({ id: "burpee-light", name: "Burpee ohne Sprung", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: { knee: true, back: true, shoulder: true },
    cues: ["In die Hocke, Hände auf den Boden", "Beine nach hinten in den Stütz setzen", "Zurück und aufrichten"] }),
  ex({ id: "burpee", name: "Burpee mit Sprung", area: "Kondition", measure: "reps", tracked: false, quiet: false, strain: { knee: true, back: true, shoulder: true, jump: true },
    cues: ["In die Hocke, Hände auf den Boden, Füße nach hinten springen", "Im Stütz kurz fest bleiben, dann Füße wieder nach vorn", "Aufrichten und mit den Armen über dem Kopf hochspringen"] }),
  ex({ id: "mountain-climber", name: "Bergsteiger", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: { shoulder: true },
    cues: ["Hoher Stütz, Hände unter den Schultern", "Knie abwechselnd zügig zur Brust ziehen", "Hüfte bleibt tief, Rücken gerade"] }),
  ex({ id: "plank-jack", name: "Stütz-Hampelmann", area: "Kondition", measure: "time", tracked: false, quiet: false, strain: { shoulder: true, back: true, jump: true },
    cues: ["Hoher Stütz, Hände unter den Schultern", "Beine auseinander und wieder zusammen springen", "Hüfte bleibt auf einer Höhe, Bauch fest"] }),
  ex({ id: "skater-step", name: "Eisschnellläufer-Schritt", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Großer Seitschritt nach rechts, linkes Bein kreuzt hinten", "Dann zur anderen Seite", "Ohne Sprung, Oberkörper leicht nach vorn"] }),
  ex({ id: "shadow-boxing", name: "Schattenboxen", area: "Kondition", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Schrittstellung, Fäuste vor dem Kinn", "Abwechselnd gerade nach vorn schlagen, Hüfte dreht mit", "Nach jedem Schlag die Faust sofort zurück zum Kinn"] }),
  ex({ id: "cat-cow", name: "Katze-Kuh", area: "Mobilität", measure: "reps", tracked: false, quiet: true, strain: {},
    cues: ["Vierfüßlerstand", "Rücken rund machen, Kinn zur Brust", "Rücken sanft durchhängen lassen, Blick nach vorn"] }),
  ex({ id: "down-dog", name: "Herabschauender Hund", area: "Mobilität", measure: "reps", tracked: false, quiet: true, strain: { shoulder: true },
    cues: ["Hoher Stütz, Hände unter den Schultern", "Hüfte weit nach oben und hinten schieben, Arme und Rücken lang", "Fersen Richtung Boden, dann zurück in den Stütz"] }),
  ex({ id: "cobra", name: "Kobra", area: "Mobilität", measure: "reps", tracked: false, quiet: true, strain: {},
    cues: ["Bauchlage, Hände neben der Brust", "Brust langsam anheben, Becken bleibt am Boden", "Schultern tief, kurz halten und wieder ablegen"] }),
  ex({ id: "child-pose", name: "Kindhaltung", area: "Mobilität", measure: "time", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Aus dem Kniestand nach vorn beugen", "Po zu den Fersen, Arme weit nach vorn strecken", "Stirn zum Boden, ruhig atmen und loslassen"] }),
  ex({ id: "hip-flexor", name: "Tiefer Hüftbeuger-Dehner", area: "Mobilität", measure: "time", tracked: false, quiet: true, sides: true, strain: { knee: true },
    cues: ["Halber Kniestand, ein Fuß vorn", "Hüfte langsam nach vorn schieben, Oberkörper aufrecht", "Dehnung vorn an der Hüfte spüren, nach der Hälfte wechseln"] }),
  ex({ id: "greatest-stretch", name: "Weltbeste Dehnung", area: "Mobilität", measure: "reps", tracked: false, quiet: true, sides: "each", strain: { knee: true, shoulder: true },
    cues: ["Weiter Ausfallschritt, eine Hand neben dem vorderen Fuß", "Ellbogen zum Boden, dann den Arm zur Decke aufdrehen", "Blick folgt der Hand, nach jeder Wiederholung die Seite wechseln"] }),
  ex({ id: "forward-fold", name: "Vorbeuge im Stand", area: "Mobilität", measure: "reps", tracked: false, quiet: true, strain: { back: true },
    cues: ["Aufrecht stehen, Füße hüftbreit", "Langsam aus der Hüfte nach vorn beugen, Arme hängen lassen", "Kopf locker, dann Wirbel für Wirbel wieder aufrollen"] }),
  ex({ id: "hip-circles", name: "Hüftkreisen", area: "Mobilität", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Hände in die Hüfte", "Große, langsame Kreise", "Nach der Hälfte die Richtung wechseln"] }),
  ex({ id: "shoulder-circles", name: "Schulterkreisen", area: "Mobilität", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Arme locker hängen lassen", "Schultern groß nach hinten kreisen", "Nach der Hälfte nach vorn"] }),
  // Yoga-Haltungen: der Trainer geht hinein und hält sie (meta.hold), Auswahl zusätzlich unter „Yoga“ (groups.ts)
  ex({ id: "warrior-one", name: "Krieger I", area: "Beine", measure: "time", tracked: false, quiet: true, sides: true, strain: { knee: true },
    cues: ["Weiter Ausfallschritt, vorderes Knie über dem Fuß", "Beide Arme lang nach oben strecken, Schultern tief", "Haltung ruhig halten, nach der Hälfte die Seite wechseln"] }),
  ex({ id: "warrior-two", name: "Krieger II", area: "Beine", measure: "time", tracked: false, quiet: true, sides: true, strain: { knee: true },
    cues: ["Füße weit auseinander, ein Knie über dem Fuß beugen", "Arme waagerecht zu beiden Seiten strecken", "Blick über die vordere Hand, nach der Hälfte die Seite wechseln"] }),
  ex({ id: "goddess", name: "Göttin", area: "Beine", measure: "time", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Sehr breiter Stand, Fußspitzen zeigen nach außen", "Hände über dem Kopf zusammen, Knie beugen", "Knie über den Füßen, Rücken aufrecht, tief atmen"] }),
  ex({ id: "chair-pose", name: "Stuhlhaltung", area: "Beine", measure: "time", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Füße eng, Handflächen vor der Brust zusammen", "Po nach hinten senken wie auf einen Stuhl", "Gewicht auf den Fersen, Brust angehoben, halten"] }),
  ex({ id: "tree-pose", name: "Baum", area: "Beine", measure: "time", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Auf einem Bein stehen, anderen Fuß an die Innenseite des Beins", "Fuß nicht ans Knie drücken – höher oder tiefer ansetzen", "Arme nach oben, Punkt anschauen, nach der Hälfte die Seite wechseln"] }),
  ex({ id: "boat-pose", name: "Boot", area: "Rumpf", measure: "time", tracked: false, quiet: true, strain: { back: true },
    cues: ["Sitzen, Füße fassen und leicht zurücklehnen", "Beine langsam nach oben strecken, Rücken lang", "Auf den Sitzknochen balancieren und ruhig atmen"] }),
  ex({ id: "mountain-pose", name: "Berghaltung", area: "Mobilität", measure: "time", tracked: false, quiet: true, strain: {},
    cues: ["Aufrecht stehen, Füße zusammen, Gewicht gleichmäßig verteilt", "Beim Einatmen die Arme über die Seiten nach oben führen", "Lang werden, Schultern tief, ruhig weiteratmen"] }),
  ex({ id: "triangle-pose", name: "Dreieck", area: "Mobilität", measure: "time", tracked: false, quiet: true, sides: true, strain: {},
    cues: ["Weiter Stand, Beine gestreckt, Arme zur Seite", "Oberkörper zur Seite neigen, Hand zum Schienbein oder Knöchel", "Oberer Arm zur Decke, nach der Hälfte die Seite wechseln"] }),
  ex({ id: "side-angle", name: "Seitlicher Winkel", area: "Mobilität", measure: "time", tracked: false, quiet: true, sides: true, strain: { knee: true, shoulder: true },
    cues: ["Aus dem weiten Stand ein Knie beugen", "Hand neben den vorderen Fuß, oder Unterarm auf den Oberschenkel", "Oberen Arm lang über den Kopf, nach der Hälfte die Seite wechseln"] }),
  ex({ id: "dancer-pose", name: "Tänzer", area: "Mobilität", measure: "time", tracked: false, quiet: true, sides: true, strain: { knee: true, back: true },
    cues: ["Auf einem Bein stehen, den anderen Fuß hinten fassen", "Freien Arm nach oben strecken und langsam nach vorn neigen", "Blick auf einen festen Punkt, nach der Hälfte die Seite wechseln"] }),
  ex({ id: "camel-pose", name: "Kamel", area: "Mobilität", measure: "time", tracked: false, quiet: true, strain: { knee: true, back: true },
    cues: ["Im Kniestand, Knie hüftbreit, Hände an die Hüfte", "Brust heben und langsam nach hinten beugen", "Nur so weit es angenehm ist, Blick zur Decke"] }),
  ex({ id: "pigeon-pose", name: "Taube", area: "Mobilität", measure: "time", tracked: false, quiet: true, sides: true, strain: { knee: true },
    cues: ["Ein Bein angewinkelt vor dir ablegen, das andere lang nach hinten", "Hüfte sinken lassen, Oberkörper aufrichten", "Dehnung am Po spüren, nach der Hälfte die Seite wechseln"] }),
  ex({ id: "seated-twist", name: "Drehsitz", area: "Mobilität", measure: "time", tracked: false, quiet: true, sides: true, strain: { back: true },
    cues: ["Sitzen, einen Fuß über das andere Bein stellen", "Hand hinter dir aufstützen, Oberkörper zum Knie drehen", "Beim Einatmen aufrichten, beim Ausatmen etwas weiter drehen"] }),
  ex({ id: "seated-fold", name: "Sitzende Vorbeuge", area: "Mobilität", measure: "time", tracked: false, quiet: true, strain: { back: true },
    cues: ["Sitzen, Beine lang nach vorn", "Aus der Hüfte nach vorn beugen, Hände zu den Füßen", "Rücken lang, Knie dürfen leicht gebeugt sein"] }),
  ex({ id: "garland-pose", name: "Girlande", area: "Mobilität", measure: "time", tracked: false, quiet: true, strain: { knee: true },
    cues: ["Füße breiter als die Hüfte, Zehen zeigen nach außen", "Tief in die Hocke sinken, Handflächen vor der Brust zusammen", "Ellbogen drücken die Knie sanft nach außen, Rücken lang"] }),
];

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

/**
 * Entfernte Übungen (Vorlage mit Gerät: Wand, Band, Hanteln; Bärengang: man krabbelt aus dem Kamerabild). Gespeicherte Trainings
 * laden ohne sie weiter, statt ganz verworfen zu werden.
 */
export const REMOVED_IDS: ReadonlySet<string> = new Set(["wall-pushup", "chest-press", "lateral-raise", "scap-squeeze", "bear-crawl"]);

/** Eigenes Training: jede Übung höchstens einmal – also so viele Schritte, wie es Übungen gibt. */
export const CUSTOM_MAX_STEPS = EXERCISES.length;

export function exerciseById(id: string): Exercise | undefined {
  return BY_ID.get(id);
}

export function isExerciseId(id: unknown): id is string {
  return typeof id === "string" && BY_ID.has(id);
}
