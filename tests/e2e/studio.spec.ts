import { expect, test } from "@playwright/test";
import { chooseRoom, chooseView, stageColors, startSquat, viewButton } from "./stage-colors";

/** Block D: Arena wählen (Baukasten), gespeichert, im Training sichtbar. */
test("Raum wählen, nach Neuladen erhalten, Demo zeigt das Hologramm im Raum", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await chooseRoom(page, /Neon Arena/);
  await expect(page.getByRole("img", { name: "Trainer Max in Neon Arena" })).toBeVisible();
  await page.reload();

  // Demo: Ansicht „Hologramm“, Bild zeigt Raumfarben (Neon-Magenta)
  await startSquat(page, "demo");
  await chooseView(page, "Hologramm");
  await expect(viewButton(page)).toHaveText(/Ansicht\s*Hologramm/);
  await page.waitForTimeout(2500);
  const stats = await stageColors(page, page.locator(".live"));
  expect(stats.magenta).toBeGreaterThan(50); // Neonleisten des Raums
  await page.screenshot({ path: "tests/e2e/.results/screens/16-avatar-live.png" });
  expect(errors).toEqual([]);
});

test("Die Demo ändert die eigene Standard-Ansicht nicht; Arena-Auswahl zeigt alle Räume", async ({ page }) => {
  await page.goto("/");
  await startSquat(page, "demo");
  await chooseView(page, "Hologramm");
  await page.reload();
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Training" }).click();
  await page.getByRole("button", { name: /^Selbst bauen/ }).click();
  await expect(page.getByRole("button", { name: "Ich: Echtbild – ändern" })).toBeVisible();
  await page.getByRole("button", { name: /^Arena: .* – ändern/ }).click();
  await expect(page.getByRole("dialog", { name: "Arena wählen" }).locator(".picker-card img")).toHaveCount(20);
});

test("Profil: Training (nur zwei Schalter), Fortschritt zurücksetzen, Kamera und Daten", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Profil" }).click();
  const list = page.getByRole("list", { name: "Einstellungen" });
  for (const t of [/^Sprache/, /^Optik/, /^Training/, /^Fortschritt zurücksetzen/, /^Kamera & Erkennung/, /^Daten & Datenschutz/]) await expect(list.getByRole("button", { name: t })).toBeVisible();
  await expect(list.getByRole("button")).toHaveCount(6);
  await list.getByRole("button", { name: /^Training/ }).click();
  await expect(page.getByRole("heading", { name: "Training", level: 1, exact: true })).toBeFocused();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await page.getByText("Signaltöne").click();
  await expect(page.getByRole("checkbox", { name: "Signaltöne" })).not.toBeChecked();
  await expect(page.getByRole("slider")).toHaveCount(0); // Pause stellt man im Training und beim Selbstbauen ein
  await page.getByRole("button", { name: "Zurück zum Profil" }).click();
  await expect(list.getByRole("button", { name: /Signaltöne aus/ })).toBeVisible();
});

test("Profil: Optik – Farbe passend zum Raum oder fest, Raum im Hintergrund, Vibrieren", async ({ page }) => {
  const color = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--primary").trim());
  await page.addInitScript(() => {
    if (!localStorage.getItem("motion-arena.settings.v1")) localStorage.setItem("motion-arena.settings.v1", JSON.stringify({ room: "forest-trail", arenaRoom: "loft" }));
  });
  await page.goto("/");
  await expect.poll(color).toBe("rgb(180 217 95)");
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Profil" }).click();
  await expect(page.locator(".room-bg img")).toHaveCount(1);
  await page.getByRole("button", { name: /^Optik/ }).click();
  await expect(page.getByRole("button", { name: /Passend zum Raum/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Blau" }).click();
  await expect.poll(color).toBe("rgb(110 180 255)"); // blendet weich über
  // Trainingsraum und Trainer: der gewählte Raum steht im Bild, ein anderer gilt sofort
  const rooms = page.getByRole("group", { name: "Trainingsraum" });
  await expect(rooms.getByRole("button", { name: /Forest Trail/ })).toHaveAttribute("aria-pressed", "true");
  await expect(rooms.getByRole("button", { name: /Forest Trail/ })).toBeInViewport();
  await rooms.getByRole("button", { name: /Ice Lab/ }).click();
  await expect(page.getByRole("button", { name: /Passend zum Raum/ })).toContainText("Ice Lab");
  await expect(page.getByRole("group", { name: "Trainer", exact: true }).getByRole("button", { name: /Max/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByText("Raum im Hintergrund").click();
  await expect(page.locator(".room-bg")).toHaveCount(0);
  await page.getByText("Vibrieren").click();
  await page.reload();
  await expect.poll(color).toBe("rgb(110 180 255)");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("motion-arena.settings.v1")!))).toMatchObject({ look: "blau", room: "ice-lab", trainer: "lukas", roomBackdrop: false, haptics: false });
});
