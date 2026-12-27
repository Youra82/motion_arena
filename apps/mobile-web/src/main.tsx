import { initLang } from "./i18n";
import { initPwa } from "./pwa";

initPwa();

// Erst die Sprache, dann die App: Texte in Modul-Konstanten werden beim Laden der App übersetzt.
void initLang().then(() => import("./start"));
