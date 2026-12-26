import { expect, test } from "@playwright/test";
import { openProfileGroup, stageColors, viewButton } from "./stage-colors";

/** Block D: Trainingsraum wählen, gespeichert, im Training sichtbar. */
test("Raum wählen, nach Neuladen erhalten, Demo zeigt das Hologramm im Raum", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Profil" }).click();
  await page.getByRole("button", { name: /Trainer & Arena/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trainingsraum" })).toBeFocused();

  // Nur noch Räume: Avatare und Trainerwahl gibt es nicht mehr
  await expect(page.locator(".studio-grid:not(.rooms)")).toHaveCount(0);
  await expect(page.locator(".studio-grid.rooms .studio-card")).toHaveCount(20);
  await page.getByRole("button", { name: /^Neon Arena,/ }).click();
  await expect(page.getByRole("img", { name: "Vorschau: Max im Raum Neon Arena" })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "tests/e2e/.results/screens/15-avatar-raum.png", fullPage: true });

  await page.reload();
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Profil" }).click();
  await page.getByRole("button", { name: /Trainer & Arena/ }).click();
  await expect(page.getByRole("button", { name: /^Neon Arena,/ })).toHaveAttribute("aria-pressed", "true");

  // Demo: Live-Ansicht "Hologramm" aktiv, Bild zeigt Raumfarben (Neon-Magenta)
  await page.getByRole("button", { name: "Demo im Raum ansehen" }).click();
  await expect(viewButton(page)).toHaveText(/Ansicht\s*Hologramm/);
  await page.waitForTimeout(2500);
  const stats = await stageColors(page, page.locator(".live"));
  expect(stats.magenta).toBeGreaterThan(50); // Neonleisten des Raums
  await page.screenshot({ path: "tests/e2e/.results/screens/16-avatar-live.png" });

  // Standard-Ansicht fürs Kameratraining bleibt unverändert: Echtbild (Hologramm galt nur für diese Demo)
  await page.getByRole("button", { name: "Training beenden" }).click();
  await page.getByRole("button", { name: "Zur Startseite" }).click();
  await openProfileGroup(page, "Training");
  await expect(page.getByRole("button", { name: "Echtbild", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});
