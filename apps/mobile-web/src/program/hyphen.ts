/**
 * Feste Trennstellen (weiches Trennzeichen) für die langen Wörter der Übungsnamen: Auf schmalen Handys bricht
 * „Vierfüßlerstand“ dann als „Vierfüßler-stand“ um statt mitten im Wort – unabhängig davon, ob der Browser ein
 * deutsches Trennwörterbuch hat. Nur für die Anzeige; Suche und Vergleiche nutzen weiter den Namen ohne Trennzeichen.
 */
const SPLITS = [
  "Aus|fall|schritt",
  "An|fersen",
  "Bären|gang",
  "Berg|haltung",
  "Bein|heben",
  "Bein|pendeln",
  "Bein|schere",
  "Ein|beinige",
  "Flatter|beine",
  "Berg|steiger",
  "Brust|presse",
  "Drei|eck",
  "Dreh|sitz",
  "Eis|schnell|läufer",
  "Herab|schauender",
  "Glück|liches",
  "Hampel|mann",
  "Hüft|beuger",
  "Hüft|kreisen",
  "Kind|haltung",
  "Klapp|messer",
  "Knie|beuge",
  "Liege|stütz",
  "Mar|schie|ren",
  "Rad|fahren",
  "Raupen|gang",
  "Rumpf|drehen",
  "Schatten|boxen",
  "Schulter|antippen",
  "Schulter|blätter",
  "Seit|heben",
  "Schulter|kreisen",
  "Sprung|aus|fall|schritt",
  "Sprung|knie|beuge",
  "Stand|waage",
  "Stuhl|haltung",
  "Tor|haltung",
  "Um|gekehrter",
  "Unter|arm|stütz",
  "Vier|füßler|stand",
  "Vor|beuge",
  "Waden|heben",
  "zusammen|ziehen",
];
const SHY = "­";
const BY_WORD = new Map(SPLITS.map((s) => [s.replace(/\|/g, ""), s.replace(/\|/g, SHY)]));

export function hyphenate(text: string): string {
  return text.replace(/[\p{L}]+/gu, (w) => BY_WORD.get(w) ?? w);
}
