import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allPhrases, phraseKey, restParts, whatParts } from "./voice-phrases";

const MANIFESTS = ["m", "w"].map((id) => new URL(`../public/voice/${id}/manifest.json`, import.meta.url));

describe("Ansage-Bausteine", () => {
  it("Schlüssel ohne Satzzeichen am Ende, Ausrufe bleiben", () => {
    expect(phraseKey("Ausfallschritt,")).toBe("Ausfallschritt");
    expect(phraseKey("Als Nächstes:")).toBe("Als Nächstes");
    expect(phraseKey("Los!")).toBe("Los!");
  });

  it("Pause und nächste Übung als Bausteine", () => {
    const what = whatParts("Ausfallschritt", { sets: 3, setsDone: 0, reps: 10 });
    expect(restParts(30, what)).toEqual(["Geschafft.", "30 Sekunden Pause.", "Als Nächstes:", "Ausfallschritt,", "10 Wiederholungen."]);
    expect(whatParts("Ausfallschritt", { sets: 3, setsDone: 1, reps: 10 })).toEqual(["Satz 2 von 3,", "Ausfallschritt."]);
    expect(whatParts("Seitstütz", { sets: 2, setsDone: 0, seconds: 30 })).toEqual(["Seitstütz,", "30 Sekunden."]);
  });

  it("alle vorkommenden Bausteine sind dabei", () => {
    const all = allPhrases();
    for (const p of ["1 Wiederholung", "40 Wiederholungen", "10 Sekunden", "120 Sekunden", "1 Sekunde Pause", "4 Sekunden Pause", "5 Sekunden Pause", "Satz 5 von 5", "Ausfallschritt"])
      expect(all).toContain(p);
    // während der Übung wird nicht gesprochen (Signaltöne statt Zählen, „Los!“, „Noch 10 Sekunden“)
    for (const p of ["Los!", "1", "Noch 10 Sekunden", "Seite wechseln", "Pause", "Los in 5 Sekunden"]) expect(all).not.toContain(p);
    if (process.env.DUMP_VOICE) writeFileSync(process.env.DUMP_VOICE, JSON.stringify(all, null, 1));
  });

  it("die Stimmpakete (Trainer und Trainerin) enthalten jeden Baustein", () => {
    for (const m of MANIFESTS) {
      if (!existsSync(m)) continue;
      const clips = (JSON.parse(readFileSync(m, "utf8")) as { clips: Record<string, string> }).clips;
      expect(allPhrases().filter((p) => !clips[p]), m.pathname).toEqual([]);
    }
  });
});
