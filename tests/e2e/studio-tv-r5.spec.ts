import { expect, test, type Page } from "@playwright/test";
import { chooseRoom, chooseView, openTvPanel, stageColors, startSquat } from "./stage-colors";

test.use({ deviceScaleFactor: 3, serviceWorkers: "block" });

test.beforeEach(async ({ context }) => {
  await context.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "localhost" ? route.continue() : route.abort(),
  );
});

test("Räume sind per Tastatur wählbar und haben zugängliche Zustände", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await chooseRoom(page, /Core Studio/);
  const chip = page.getByRole("button", { name: /^Arena: .* – ändern/ });
  await chip.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Arena wählen" });
  await expect(dialog.getByRole("button", { name: /Core Studio/ })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: /Neon Arena/ }).focus();
  await page.keyboard.press("Space");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Trainer Max in Neon Arena" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Arena: Neon Arena – ändern" })).toBeFocused();
});

async function openTv(tv: Page) {
  await tv.setViewportSize({ width: 1280, height: 720 });
  await tv.goto("/?tv&transport=local");
  await expect(tv.getByText("Bereit – warte auf das Handy …")).toBeVisible();
}

test("Kurzcode braucht Bestätigung, Ablehnen gibt den TV für einen neuen Anlauf frei", async ({ context, page }) => {
  const tv = await context.newPage();
  await openTv(tv);
  const code = await tv.locator(".tv-code").innerText();
  const submit = async () => {
    await openTvPanel(page);
    await page.getByRole("textbox", { name: "Code vom Fernseher" }).fill(code);
    await page.getByRole("button", { name: "Verbinden" }).click();
    await expect(page.getByText(/Bitte am Fernseher auf/)).toBeVisible();
  };
  await page.goto("/?transport=local");
  await submit();
  const dialog = tv.getByRole("alertdialog", { name: "Ein Handy möchte sich verbinden" });
  const accept = dialog.getByRole("button", { name: "Annehmen" });
  await expect(accept).toBeFocused();
  await expect(page.getByText("Mit dem Fernseher verbunden")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Ablehnen" }).click();
  await expect(page.getByText("Am Fernseher abgelehnt.")).toBeVisible();
  await expect(tv.getByText("Bereit – warte auf das Handy …")).toBeVisible();
  await page.getByRole("button", { name: "Trennen" }).click();
  await submit();
  await accept.press("Enter");
  await expect(page.getByText("Mit dem Fernseher verbunden")).toBeVisible();
  await expect(tv.getByRole("main", { name: "Fernseher – Anzeige des Handys" })).toBeFocused();
});

test("Gewählter Neon-Raum und Hologramm sind ohne Video auf Handy und TV gerendert", async ({ context, page }) => {
  const tv = await context.newPage();
  await openTv(tv);
  const qr = tv.getByAltText("QR-Code zum Koppeln");
  await expect(qr).toHaveAttribute("data-pair-url", /[?&]k=[A-Z2-9]{24}/);
  await page.goto((await qr.getAttribute("data-pair-url"))!);
  await expect(page.getByText("Mit dem Fernseher verbunden")).toBeVisible();
  await page.getByRole("button", { name: "Nein, nur Figur ohne Kamerabild" }).click();
  await chooseRoom(page, /Neon Arena/);
  await startSquat(page, "demo");
  await chooseView(page, "Hologramm");
  await expect(tv.locator(".tv-stage video")).toBeHidden();
  for (const [view, stage] of [[page, page.locator(".live")], [tv, tv.locator(".tv-stage")]] as const) {
    await expect(stage.locator("canvas[data-arena-renderer]")).toBeVisible();
    await expect(stage.locator("canvas[data-arena-renderer]")).toHaveAttribute("data-live-visual", "hologramm", { timeout: 25_000 });
    await expect.poll(async () => {
      return (await stageColors(view, stage)).magenta > 30;
    }, { timeout: 30_000 }).toBe(true);
  }
});

test("Nach fehlgeschlagenem Widerruf und Neuladen gilt das Bild als nicht freigegeben", async ({ context, page }) => {
  // CODEX-BEFUND: Der Widerruf lebt nur im Modulzustand. Nach einem echten Neuladen gilt erneut die alte Freigabe.
  const tv = await context.newPage();
  await openTv(tv);
  const qr = tv.getByAltText("QR-Code zum Koppeln");
  await expect(qr).toHaveAttribute("data-pair-url", /[?&]k=/);
  const pairUrl = (await qr.getAttribute("data-pair-url"))!;
  await page.goto(pairUrl);
  await page.getByRole("button", { name: "Ja, Bild 1:1 spiegeln" }).click();
  await expect(page.getByRole("button", { name: "Kamerabild nicht senden" })).toBeVisible();
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "motion-arena.settings.v1") throw new DOMException("Speicher voll", "QuotaExceededError");
      setItem.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Kamerabild nicht senden" }).click();
  await expect(page.getByText("Nur Figur, ohne Kamerabild")).toBeVisible();
  await page.getByRole("button", { name: "Trennen" }).click();
  await expect(tv.getByText("Bereit – warte auf das Handy …")).toBeVisible();
  await page.goto(pairUrl);
  await expect(page.getByText("Mit dem Fernseher verbunden")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kamerabild nicht senden" })).toHaveCount(0);
});
