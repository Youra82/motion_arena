import { afterEach, describe, expect, it } from "vitest";
import { pickLang, setLang, tr, trn, type Dictionary, type Lang } from "./i18n";
import en from "./lang/en";
import es from "./lang/es";
import fr from "./lang/fr";
import ru from "./lang/ru";
import { EXERCISES } from "./program/catalog";

const DICTS: [Lang, Dictionary][] = [["en", en], ["ru", ru], ["es", es], ["fr", fr]];
const sources = import.meta.glob(["./**/*.{ts,tsx}", "!./**/*.test.*", "!./lang/**", "!./dev/**"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/** Alle Texte, die im Quelltext wörtlich an tr()/trn() gehen, dazu Übungsnamen und Hinweise. */
function usedKeys(): Set<string> {
  const lit = String.raw`"((?:[^"\\]|\\.)*)"`;
  const keys = new Set<string>();
  const text = (s: string) => JSON.parse(`"${s}"`) as string;
  for (const src of Object.values(sources)) {
    for (const m of src.matchAll(new RegExp(String.raw`\btr\(\s*${lit}`, "g"))) keys.add(text(m[1]!));
    for (const m of src.matchAll(new RegExp(String.raw`\btrn\([^"]*?${lit},\s*${lit}`, "g"))) keys.add(`${text(m[1]!)}|${text(m[2]!)}`);
  }
  return keys;
}

const names = (s: string) => [...new Set([...s.matchAll(/\{(\w+)(?:\|[^}]*)?\}/g)].map((m) => m[1]))].sort().join();

afterEach(() => setLang("de", {}));

describe("Wörterbücher", () => {
  const keys = usedKeys();
  it("findet die Texte im Quelltext", () => expect(keys.size).toBeGreaterThan(400));

  it.each(DICTS)("%s: jeder Text ist übersetzt, Platzhalter und Wortformen passen", (lang, dict) => {
    expect([...keys].filter((k) => k && !dict[k])).toEqual([]);
    expect(Object.keys(dict).sort()).toEqual(Object.keys(en).sort());
    const forms = lang === "ru" ? 3 : 2;
    for (const [k, v] of Object.entries(dict)) {
      if (k.includes("|")) expect(v.split("|"), k).toHaveLength(forms);
      else {
        expect(names(v), k).toBe(names(k));
        for (const m of v.matchAll(/\{\w+\|([^}]*)\}/g)) expect(m[1]!.split("|"), k).toHaveLength(forms);
      }
    }
  });

  it.each(DICTS)("%s: Übungsnamen sind übersetzt und eindeutig", (lang, dict) => {
    setLang(lang, dict);
    // EXERCISES ist beim Laden (deutsch) entstanden – die Namen sind hier also die Schlüssel
    const missing = EXERCISES.flatMap((e) => [e.name, ...e.cues]).filter((t) => !dict[t]);
    expect(missing).toEqual([]);
    const all = EXERCISES.map((e) => tr(e.name));
    expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
  });
});

describe("Sprache", () => {
  it("nimmt die gespeicherte Wahl, dann das Handy, sonst Englisch", () => {
    expect(pickLang("ru", ["de-DE"])).toBe("ru");
    expect(pickLang(null, ["es-MX", "en"])).toBe("es");
    expect(pickLang("xx", ["pl-PL", "fr-CA"])).toBe("fr");
    expect(pickLang(null, ["ja-JP"])).toBe("en");
    expect(pickLang(null, [])).toBe("de");
  });

  it("wählt die Wortform zur Zahl", () => {
    const f = (n: number) => trn(n, "Tag", "Tage");
    expect([1, 2].map(f)).toEqual(["Tag", "Tage"]);
    setLang("ru", { "Tag|Tage": "день|дня|дней" });
    expect([1, 3, 5, 11, 21].map(f)).toEqual(["день", "дня", "дней", "дней", "день"]);
    setLang("fr", { "Tag|Tage": "jour|jours", "{n} Tage": "{n} {n|jour|jours}" });
    expect([0, 1, 2].map(f)).toEqual(["jour", "jour", "jours"]);
    expect(tr("{n} Tage", { n: 2 })).toBe("2 jours");
  });

  it("lässt Unbekanntes unverändert", () => {
    setLang("en", en);
    expect(tr("Omas Morgenrunde")).toBe("Omas Morgenrunde");
    expect(tr("toString")).toBe("toString");
  });
});
