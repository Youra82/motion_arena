import type { Locator, Page } from "@playwright/test";

/** Bühne als Bildschirmfoto auswerten: die 3D-Arena liegt auf einer eigenen WebGL-Fläche unter der HUD-Leinwand. */
export async function stageColors(page: Page, stage: Locator): Promise<{ magenta: number; skin: number; lime: number }> {
  const png = (await stage.screenshot()).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let magenta = 0;
    let skin = 0;
    let lime = 0;
    for (let i = 0; i < d.length; i += 4 * 7) {
      const [r, g, b] = [d[i]!, d[i + 1]!, d[i + 2]!];
      if (r > 150 && b > 120 && g < 90) magenta++;
      if (r > 90 && r > g && g > b && r - b > 40 && r < 200) skin++;
      if (r > 120 && g > r + 22 && b < 120) lime++;
    }
    return { magenta, skin, lime };
  }, png);
}

/** Live-Training: Ansicht über den Knopf „Ansicht“ und das Auswahlfenster wechseln (Fenster schließt danach). */
export async function chooseView(page: Page, name: string | RegExp): Promise<void> {
  await page.locator(".live .view-btn").click();
  await page.getByRole("dialog", { name: "Ansicht wählen" }).getByRole("button", { name, exact: typeof name === "string" }).click();
}

/** Knopf „Ansicht“ in der Live-Leiste – sein Name enthält die aktive Ansicht, z. B. „Ansicht Arena“. */
export const viewButton = (page: Page): Locator => page.locator(".live .view-btn");

/** Profil: eine Gruppe (z. B. „Kamera & Erkennung“) öffnen. */
export async function openProfileGroup(page: Page, title: string): Promise<void> {
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Profil" }).click();
  await page.getByRole("list", { name: "Einstellungen" }).getByRole("button", { name: new RegExp(`^${title.replace(/[&]/g, "\\&")}`) }).click();
}

/**
 * Kniebeugen live starten wie ein Nutzer: Programme › Selbst bauen (beginnt mit Kniebeugen) › Jetzt trainieren,
 * Countdown anhalten, dann „Im Raum trainieren“ oder (nur im Test sichtbar) „Demo“.
 */
export async function startSquat(page: Page, source: "camera" | "demo"): Promise<void> {
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Training" }).click();
  await page.getByRole("button", { name: /^Selbst bauen/ }).click();
  await page.getByRole("button", { name: "Jetzt trainieren" }).click();
  await page.getByRole("button", { name: "Anhalten" }).click();
  await page.getByRole("button", source === "camera" ? { name: /Im Raum trainieren/ } : { name: "Demo", exact: true }).click();
}

/** Startseite: Karte „Körperanalyse“ im Stapel nach vorn holen und öffnen. */
export async function openAnalysis(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Körperanalyse nach vorn holen" }).click();
  await page.getByRole("button", { name: /^Körperanalyse –/ }).click();
}

/** Fernseher-Kopplung über Profil › Fernseher öffnen (falls die Code-Eingabe nicht schon offen ist). */
export async function openTvPanel(page: Page): Promise<void> {
  if (await page.getByRole("textbox", { name: "Code vom Fernseher" }).isVisible()) return;
  await openProfileGroup(page, "Fernseher");
}

/** Große Zahl im Raum: geschaffte Wiederholungen im Takt des Trainers (vorher Countdown in Sekunden). */
export const guidedNumber = (root: Page | Locator): Locator => root.locator(".guided-hud.work .guided-big b");

/** Im Raum den Satz sofort starten (statt „Gleich geht’s los“ abzuwarten) und warten, bis die erste Wiederholung zählt. */
export async function startSet(page: Page): Promise<void> {
  await page.locator(".live").getByRole("button", { name: "Jetzt starten" }).click({ timeout: 30_000 });
  await guidedNumber(page).filter({ hasText: /^[1-9]/ }).waitFor({ timeout: 20_000 });
}

/** Baukasten öffnen und die Arena für das nächste Training wählen (Karte „Trainer und Arena“). */
export async function chooseRoom(page: Page, room: RegExp): Promise<void> {
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Training" }).click();
  await page.getByRole("button", { name: /^Selbst bauen/ }).click();
  await page.getByRole("button", { name: /^Arena: .* – ändern/ }).click();
  await page.getByRole("dialog", { name: "Arena wählen" }).getByRole("button", { name: room }).click();
}
