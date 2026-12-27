/**
 * Sprache der App. Der deutsche Text ist zugleich der Schlüssel; je Fremdsprache gibt es ein Wörterbuch (lang/*.ts), das
 * main.tsx lädt, bevor die App selbst geladen wird – so sind auch Texte in Modul-Konstanten übersetzt. Beim Umschalten wird
 * die Seite neu geladen. Fehlt ein Eintrag, bleibt der deutsche Text stehen.
 *
 * Schreibweise in den Texten: `{name}` = Platzhalter; in den Wörterbüchern zusätzlich `{n|Form1|Form2|…}` = Wortform passend zur
 * Zahl im Platzhalter n (Russisch: 1 · 2–4 · 5+, sonst Einzahl · Mehrzahl). trn-Schlüssel lauten „Einzahl|Mehrzahl“.
 */
export const LANGS = [
  { id: "de", label: "Deutsch", locale: "de-DE" },
  { id: "en", label: "English", locale: "en-GB" },
  { id: "ru", label: "Русский", locale: "ru-RU" },
  { id: "es", label: "Español", locale: "es-ES" },
  { id: "fr", label: "Français", locale: "fr-FR" },
] as const;
export type Lang = (typeof LANGS)[number]["id"];
export type Dictionary = Record<string, string>;

const KEY = "motion-arena.lang.v1";
const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.id === v);

/** Gespeicherte Wahl, sonst die erste passende Sprache des Handys, sonst Englisch. */
export function pickLang(saved: string | null, device: readonly string[]): Lang {
  if (isLang(saved)) return saved;
  for (const d of device) {
    const id = d.slice(0, 2).toLowerCase();
    if (isLang(id)) return id;
  }
  return device.length ? "en" : "de";
}

let lang: Lang = "de";
let dict: Dictionary = {};
let plural = new Intl.PluralRules("de");

export const currentLang = (): Lang => lang;
export const locale = (): string => LANGS.find((l) => l.id === lang)!.locale;

export function setLang(next: Lang, words: Dictionary): void {
  lang = next;
  dict = words;
  plural = new Intl.PluralRules(next);
}

/** Beim Start: Sprache bestimmen und ihr Wörterbuch laden. Klappt das nicht (offline, Datei fehlt), bleibt die App deutsch. */
export async function initLang(): Promise<void> {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    /* Speicher gesperrt: Sprache des Handys */
  }
  const want = pickLang(saved, navigator.languages ?? [navigator.language]);
  try {
    if (want === "en") setLang(want, (await import("./lang/en")).default);
    else if (want === "ru") setLang(want, (await import("./lang/ru")).default);
    else if (want === "es") setLang(want, (await import("./lang/es")).default);
    else if (want === "fr") setLang(want, (await import("./lang/fr")).default);
  } catch {
    /* deutsch weiter */
  }
  document.documentElement.lang = lang;
}

/** Sprache merken und App neu laden; false, wenn der Speicher gesperrt ist. */
export function changeLang(next: Lang): boolean {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    return false;
  }
  location.reload();
  return true;
}

function form(n: number, forms: string[]): string {
  const c = plural.select(n);
  const i = c === "one" ? 0 : lang === "ru" && c === "few" ? 1 : forms.length - 1;
  return forms[i] ?? forms[forms.length - 1]!;
}

/** Text in der gewählten Sprache; unbekannte Texte (z. B. selbst vergebene Trainingsnamen) kommen unverändert zurück. */
export function tr(text: string, params?: Record<string, string | number>): string {
  const s = Object.hasOwn(dict, text) ? dict[text]! : text;
  if (!params) return s;
  return s.replace(/\{(\w+)((?:\|[^|}]*)*)\}/g, (all, name: string, forms: string) => {
    const v = params[name];
    if (v === undefined) return all;
    return forms ? form(Number(v), forms.slice(1).split("|")) : String(v);
  });
}

/** Wort passend zur Zahl (ohne die Zahl selbst). */
export function trn(n: number, one: string, many: string): string {
  const s = dict[`${one}|${many}`];
  return s ? form(n, s.split("|")) : n === 1 ? one : many;
}
