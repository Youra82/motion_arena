import { expect, test } from "@playwright/test";
import { chooseView, openExercises, openProfileGroup, viewButton } from "./stage-colors";

const shots = "tests/e2e/.results/screens";

test("Demo: Kalibrierung → Training → Ansichtswechsel ohne Datenverlust → Ergebnis", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Bereit fürs Training?" })).toBeVisible();
  await page.screenshot({ path: `${shots}/01-start.png` });

  await openExercises(page);
  await page.getByRole("button", { name: "Demo ohne Kamera ansehen" }).click();
  await expect(page.getByText("DEMO", { exact: true })).toBeVisible();
  await expect(page.getByText("Kalibrierung")).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${shots}/02-kalibrierung.png` });

  // Nach Kalibrierung + Countdown erscheint das Trainings-HUD.
  await expect(page.getByText("Wiederholungen", { exact: true })).toBeVisible({ timeout: 15_000 });
  const reps = page.locator(".hud-reps");
  await expect(reps).toContainText(/^2/, { timeout: 20_000 });
  await page.screenshot({ path: `${shots}/03-training-skelett.png` });

  // Ansichtswechsel: Zähler und Punkte bleiben erhalten.
  const before = await page.locator(".hud-points").textContent();
  const repsBefore = await reps.textContent();
  for (const mode of ["Bewegungsspur", "Avatar", "Skelett"]) {
    await chooseView(page, mode);
    await expect(viewButton(page)).toContainText(mode);
    await page.waitForTimeout(400);
    if (mode !== "Skelett") await page.screenshot({ path: `${shots}/04-ansicht-${mode.split(" ")[0]}.png` });
  }
  const repsAfter = Number((await reps.textContent())!.split("/")[0]);
  expect(repsAfter).toBeGreaterThanOrEqual(Number(repsBefore!.split("/")[0]));
  const ptsAfter = Number((await page.locator(".hud-points").textContent())!.split(" ")[0]);
  expect(ptsAfter).toBeGreaterThanOrEqual(Number(before!.split(" ")[0]));

  // Pause / Fortsetzen
  await page.getByRole("button", { name: "❚❚ Pause" }).click();
  await expect(page.getByRole("heading", { name: "Pausiert" })).toBeVisible();
  await page.screenshot({ path: `${shots}/05-pause.png` });
  await page.getByRole("button", { name: "Fortsetzen" }).click();

  await page.getByRole("button", { name: "Training beenden" }).click();
  await expect(page.getByRole("heading", { name: /Training beendet|Ziel erreicht/ })).toBeVisible();
  await page.screenshot({ path: `${shots}/06-ergebnis.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("Kamera verweigert → verständlicher Fehlerzustand mit Ausweg", async ({ page }) => {
  await page.goto("/");
  await openExercises(page);
  await page.getByRole("button", { name: "▶ Training starten" }).click();
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: `${shots}/08-kamera-fehler.png` });
  await expect(page.getByRole("button", { name: "Demo ohne Kamera" })).toBeVisible();
});

test("PWA: Manifest und Icons sind eingebunden und erreichbar", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe("/manifest.webmanifest");
  const res = await request.get(href!);
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({ name: "Motion Arena", display: "standalone", start_url: "./" });
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const icon of manifest.icons as Array<{ src: string }>) {
    const r = await request.get(`/${icon.src}`);
    expect(r.ok(), icon.src).toBe(true);
    expect(r.headers()["content-type"]).toContain("image/png");
  }
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect((await request.get(apple!)).ok()).toBe(true);
});

test("Startseite zeigt die Versionsnummer klein in der Ecke", async ({ page }) => {
  await page.goto("/");
  const v = page.locator(".app-version");
  await expect(v).toBeVisible();
  await expect(v).toHaveText(/^v\d+\.\d+\.\d+ · [0-9a-f]{7}$/);
  const box = (await v.boundingBox())!;
  expect(box.x + box.width).toBeGreaterThan(300); // rechts oben
  expect(box.y).toBeLessThan(80);
});

test("Navigation: Fortschritt und Profil; Einstellungen bleiben nach Neuladen erhalten", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Hauptnavigation" });
  await nav.getByRole("button", { name: "Fortschritt" }).click();
  await expect(page.getByRole("heading", { name: "Fortschritt" })).toBeVisible();
  await expect(page.getByText("Noch keine Trainings gespeichert")).toBeVisible();
  // Verlauf ist ein Untermenü; die Leiste führt zurück zum Menü
  await page.getByRole("button", { name: /^Alle Trainings/ }).click();
  await expect(page.getByRole("heading", { name: "Alle Trainings", level: 1 })).toBeFocused();
  await nav.getByRole("button", { name: "Fortschritt" }).click();
  await expect(page.getByRole("heading", { name: "Fortschritt", level: 1 })).toBeVisible();
  await openProfileGroup(page, "Kamera & Erkennung");
  await page.getByRole("button", { name: "Genauer (full)" }).click();
  await page.reload();
  await openProfileGroup(page, "Kamera & Erkennung");
  await expect(page.getByRole("button", { name: "Genauer (full)" })).toHaveAttribute("aria-pressed", "true");
  // Profil in der unteren Leiste führt von der Unterseite zurück zur Übersicht der Gruppen
  await nav.getByRole("button", { name: "Profil" }).click();
  await expect(page.getByRole("list", { name: "Einstellungen" })).toBeVisible();
  await openExercises(page);
  await expect(page.getByRole("heading", { name: "Übungen", level: 1 })).toBeVisible();
  // Übungen gehören zu Programme: der Reiter ist markiert, „Zurück“ führt zum Menü Programme
  await expect(nav.getByRole("button", { name: "Programme" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Zurück zu Programme" }).click();
  await expect(page.getByRole("heading", { name: "Programme", level: 1 })).toBeVisible();
});

test("Analyse-Demo erkennt Stehen, Kniebeuge und Einbeinstand nacheinander; Beenden führt zur Startseite", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Körperanalyse" }).click();
  await page.getByRole("button", { name: "Analyse-Demo ohne Kamera" }).first().click();
  const mv = page.locator(".analysis-movement");
  await expect(mv).toHaveText("Stehen", { timeout: 5_000 });
  await expect(mv).toHaveText("Kniebeuge", { timeout: 8_000 });
  await expect(page.locator(".diagram-note")).toContainText("Oberschenkel");
  await expect(mv).toHaveText("Einbeinstand", { timeout: 8_000 });
  await page.getByRole("button", { name: "Analyse beenden" }).last().click();
  await expect(page.getByRole("heading", { name: "Bereit fürs Training?" })).toBeVisible();
});
