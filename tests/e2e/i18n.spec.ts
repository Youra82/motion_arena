import { expect, test, type Page } from "@playwright/test";
import en from "../../apps/mobile-web/src/lang/en";
import es from "../../apps/mobile-web/src/lang/es";
import fr from "../../apps/mobile-web/src/lang/fr";
import ru from "../../apps/mobile-web/src/lang/ru";

type Words = Record<string, string>;
const LANGS: { id: string; label: string; device: string; words: Words }[] = [
  { id: "en", label: "English", device: "en-US", words: en },
  { id: "ru", label: "Русский", device: "ru-RU", words: ru },
  { id: "es", label: "Español", device: "es-MX", words: es },
  { id: "fr", label: "Français", device: "fr-FR", words: fr },
];

/** Sichtbare Texte prüfen: abgeschnitten, aus dem Bild gelaufen oder deutsch geblieben. */
async function problems(page: Page, words: Words): Promise<string[]> {
  return page.evaluate((dict) => {
    const out = new Set<string>();
    if (document.documentElement.scrollWidth > innerWidth) out.add(`Seite ${document.documentElement.scrollWidth} px breit`);
    const foreign = new Set(Object.values(dict)); // „Di“ ist auf Französisch der Sonntag
    const german = (s: string) => Object.hasOwn(dict, s) && dict[s] !== s && !foreign.has(s);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent!.trim();
      const el = n.parentElement!;
      if (!text || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest("script,style,.sr-only,[aria-hidden=true]")) continue;
      if (german(text)) out.add(`deutsch: ${text}`);
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      let clip = true;
      for (let a: HTMLElement | null = el; a && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (/auto|scroll/.test(s.overflowX) && a.scrollWidth > a.clientWidth) {
          clip = false;
          break;
        }
        const b = a.getBoundingClientRect();
        if (/hidden|clip/.test(s.overflowX) && (r.right > b.right + 1.5 || r.left < b.left - 1.5)) out.add(`abgeschnitten: ${text}`);
        if (a === el && s.display !== "inline" && s.whiteSpace !== "nowrap" && a.scrollWidth > a.clientWidth + 1.5 && a.clientWidth) out.add(`Wort zu lang: ${text}`);
      }
      if (clip && (r.right > innerWidth + 1.5 || r.left < -1.5)) out.add(`aus dem Bild: ${text}`);
    }
    for (const el of document.querySelectorAll("[aria-label],[title],[alt]")) {
      for (const a of ["aria-label", "title", "alt"]) if (german(el.getAttribute(a)?.trim() ?? "")) out.add(`deutsch (${a}): ${el.getAttribute(a)}`);
    }
    return [...out];
  }, words);
}

for (const L of LANGS) {
  test.describe(L.label, () => {
    test.setTimeout(60_000);
    test.use({ locale: L.device, actionTimeout: 8_000 });

    test(`${L.id}: Sprache des Handys, alle Hauptseiten übersetzt und nichts abgeschnitten`, async ({ page }) => {
      const t = (k: string) => {
        expect(L.words[k], k).toBeTruthy();
        return L.words[k]!;
      };
      let nr = 0;
      const look = async (where: string) => {
        await page.waitForTimeout(250);
        const now = (await problems(page, L.words)).map((p) => `${where} – ${p}`);
        expect.soft(now, where).toEqual([]);
        if (process.env.I18N_SHOTS) await page.screenshot({ path: `${process.env.I18N_SHOTS}/${L.id}-${String(++nr).padStart(2, "0")}.png`, fullPage: !(await page.getByRole("dialog").count()) });
      };
      const nav = (k: string) => page.locator("nav").getByRole("button", { name: t(k), exact: true }).click();
      const press = (k: string) => page.getByRole("button", { name: t(k) }).first().click();

      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("lang", L.id);
      await look("Heute");

      await nav("Training");
      await look("Training");
      await press("Fertig wählen");
      await look("Fertige Programme");
      await press("Kraft-Start");
      await look("Programm");

      await page.goto("/");
      await nav("Training");
      await press("Für mich planen");
      await look("Frage 1");
      for (const k of ["Kraft & Muskeln", "Neu dabei", "3 Tage", "20 Minuten"]) {
        await press(k);
        await page.waitForTimeout(350);
        await look(`nach ${k}`);
      }
      await press("Beine & Po");
      await press("Weiter");
      await look("Beschwerden");
      await press("Knie");
      await expect(page.getByRole("button", { name: t("Programm starten") })).toBeVisible({ timeout: 6_000 });
      await look("Neues Programm");
      await press("Programm starten");
      await look("Mein Programm");

      await page.goto("/");
      await look("Heute mit Programm");
      await nav("Training");
      await press("Selbst bauen");
      await look("Selbst bauen");
      await press("Übung hinzufügen");
      await look("Übungen");
      await page.keyboard.press("Escape");
      await press("Jetzt trainieren");
      await press("Anhalten");
      await look("Im Training");
      await page.getByRole("button", { name: t("Trainingseinstellungen") }).click();
      await look("Trainingseinstellungen");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: new RegExp(t("Im Raum trainieren")) }).click();
      await page.waitForTimeout(3000);
      await look("Im Raum");

      await page.goto("/");
      await nav("Fortschritt");
      await look("Fortschritt");
      await nav("Profil");
      await look("Profil");
      for (const k of ["Sprache", "Training", "Fortschritt zurücksetzen", "Kamera & Erkennung", "Daten & Datenschutz"]) {
        await page.locator(".group-list").getByRole("button", { name: t(k) }).first().click();
        await look(`Profil: ${k}`);
        await press("Zurück zum Profil");
      }
    });
  });
}

test("Sprache im Profil wechseln: bleibt nach dem Neuladen, Deutsch geht wieder", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  const open = (nav: string, row: RegExp) => page.getByRole("button", { name: nav, exact: true }).click().then(() => page.locator(".group-list").getByRole("button", { name: row }).click());
  await open("Profil", /^Sprache/);
  await expect(page.locator(".lang-row")).toHaveCount(5);
  await page.getByRole("button", { name: "Русский" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await open(ru["Profil"]!, new RegExp(`^${ru["Sprache"]!}`));
  await page.getByRole("button", { name: "Deutsch" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(page.getByRole("heading", { name: "Bereit fürs Training?" })).toBeVisible();
});
