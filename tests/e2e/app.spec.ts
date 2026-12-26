import { expect, test } from "@playwright/test";
import { chooseView, guidedNumber, openProfileGroup, startSet, startSquat, viewButton } from "./stage-colors";

const shots = "tests/e2e/.results/screens";

test("Demo: geführter Satz im Raum → Ansichtswechsel ohne Zählverlust → Pause → zurück zum Training", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Bereit fürs Training?" })).toBeVisible();
  await page.screenshot({ path: `${shots}/01-start.png` });

  await startSquat(page, "demo");
  await expect(page.getByText("DEMO", { exact: true })).toBeVisible();
  await startSet(page);
  await page.screenshot({ path: `${shots}/03-training.png` });

  // Ansichtswechsel: der Satz läuft weiter, die Zahl springt nicht zurück.
  const reps = guidedNumber(page);
  const before = Number(await reps.textContent());
  for (const mode of ["Bewegungsspur", "Hologramm", "Skelett"]) {
    await chooseView(page, mode);
    await expect(viewButton(page)).toContainText(mode);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/04-ansicht-${mode}.png` });
  }
  expect(Number(await reps.textContent())).toBeGreaterThanOrEqual(before);

  // Pause / Fortsetzen
  await page.getByRole("button", { name: "❚❚ Pause" }).click();
  await expect(page.locator(".guided-hud.paused")).toBeVisible();
  await page.screenshot({ path: `${shots}/05-pause.png` });
  await page.getByRole("button", { name: "▶ Weiter" }).click();
  await expect(reps).toBeVisible();

  // Beenden führt zur Trainingsübersicht; der angefangene Satz zählt nicht.
  await page.getByRole("button", { name: "Training beenden" }).click();
  await expect(page.getByText(/^Satz 1 von/)).toBeVisible();
  await expect(page.getByText(/^Übung 1 von/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Kamera verweigert → verständlicher Fehlerzustand mit Ausweg", async ({ page }) => {
  await page.goto("/");
  await startSquat(page, "camera");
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
  // Körperanalyse ist eine Unterseite von „Heute“; die Leiste markiert dort „Heute“
  await nav.getByRole("button", { name: "Heute" }).click();
  await page.getByRole("navigation", { name: "Hauptmenü" }).getByRole("button", { name: /^Körperanalyse/ }).click();
  await expect(nav.getByRole("button", { name: "Heute" })).toHaveAttribute("aria-current", "page");
});

test("Körper-Check: führt durch alle Tests, Ergebnis mit empfohlener Stufe, die der Regler markiert", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Körperanalyse" }).click();
  await page.getByRole("group", { name: "Alter" }).getByRole("button", { name: "40–59" }).click();
  await page.getByRole("button", { name: "Check-Demo ohne Kamera" }).click();
  await expect(page.locator(".check-hud")).toContainText("Test 1 von 6", { timeout: 15_000 });
  await expect(page.locator(".live .view-btn")).toContainText("Hologramm"); // eigenes Hologramm, nicht die Arena-Figur
  await expect(page.locator(".check-hud")).toContainText("Beinkraft", { timeout: 20_000 });
  const result = page.getByRole("region", { name: "Ergebnis" });
  await expect(result).toBeVisible({ timeout: 40_000 });
  const level = Number((await result.getByRole("heading").textContent())!.match(/Stufe (\d+)/)![1]);
  await expect(page.getByRole("region", { name: "Bereiche" })).toContainText(/\d+ Kniebeugen in 30 s/);
  await expect(page.getByRole("region", { name: "Bereiche" })).not.toContainText("nicht gemessen");
  // Neues Programm startet auf der empfohlenen Stufe; verstellt man sie, bleibt die Empfehlung am Regler markiert
  await result.getByRole("button", { name: "Programm wählen" }).click();
  await page.getByRole("button", { name: /^Fertig wählen/ }).click();
  await page.getByRole("button", { name: /^Puls & Power/ }).click();
  const dial = page.getByRole("slider");
  await expect(dial).toHaveAttribute("aria-valuenow", String(level));
  await expect(page.locator(".nx-dial-rec")).toHaveAttribute("data-level", String(level));
  await page.getByRole("button", { name: "Eine Stufe leichter" }).click();
  await page.getByRole("button", { name: `Empfohlene Stufe ${level} übernehmen` }).click();
  await expect(dial).toHaveAttribute("aria-valuenow", String(level));
});

test("Profil: Fortschritt zurücksetzen löscht den Verlauf erst nach Rückfrage, das Programm bleibt", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("motion-arena.history.v1")) return;
    localStorage.setItem("motion-arena.history.v1", JSON.stringify([{ id: "a", date: new Date().toISOString(), exerciseId: "squat", reps: 10, targetReps: 10, points: 900, bestCombo: 3, activeSeconds: 40, averageScore: 80, components: {} }]));
    localStorage.setItem("motion-arena.program.v1", JSON.stringify({ answers: { goal: "kraft", level: "neu", days: 3, minutes: 20, focus: ["beine"], pain: "keine" }, done: 2, level: 6, startedAt: new Date().toISOString() }));
  });
  await page.goto("/");
  await openProfileGroup(page, "Fortschritt zurücksetzen");
  const go = page.getByRole("button", { name: "Fortschritt zurücksetzen" });
  await go.click();
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await go.click();
  await page.getByRole("button", { name: "Ja, endgültig zurücksetzen" }).click();
  await expect(page.getByText("Dein Fortschritt steht auf null.")).toBeVisible();
  expect(await page.evaluate(() => [localStorage.getItem("motion-arena.history.v1"), JSON.parse(localStorage.getItem("motion-arena.program.v1")!).done])).toEqual([null, 2]);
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
