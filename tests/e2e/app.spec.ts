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
  await expect(page.getByRole("heading", { name: "Hier wächst deine Serie" })).toBeVisible();
  // mit einem abgeschlossenen Training: Wochenring und Zahlen
  await page.evaluate(() => {
    const now = new Date().toISOString();
    localStorage.setItem("motion-arena.diary.v1", JSON.stringify([{ id: "t1", startedAt: now, date: now, title: "Mein Training", minutes: 24, sets: 6, reps: 60 }]));
  });
  await page.reload();
  await nav.getByRole("button", { name: "Fortschritt" }).click();
  await expect(page.getByRole("img", { name: "1 von 3 Tagen diese Woche" })).toBeVisible();
  await expect(page.getByLabel("Kennzahlen").getByText("24")).toBeVisible();
  // Verlauf ist ein Untermenü; die Leiste führt zurück zum Menü
  await page.getByRole("button", { name: /^Alle Trainings/ }).click();
  await expect(page.getByRole("heading", { name: "Alle Trainings", level: 1 })).toBeFocused();
  await expect(page.getByText("Mein Training")).toBeVisible();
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
});

test("Profil: Fortschritt zurücksetzen löscht den Verlauf erst nach Rückfrage, das Programm bleibt", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("motion-arena.history.v1")) return;
    localStorage.setItem("motion-arena.history.v1", JSON.stringify([{ id: "a", date: new Date().toISOString(), exerciseId: "squat", reps: 10, targetReps: 10, points: 900, bestCombo: 3, activeSeconds: 40, averageScore: 80, components: {} }]));
    localStorage.setItem("motion-arena.diary.v1", JSON.stringify([{ id: "t1", startedAt: new Date().toISOString(), date: new Date().toISOString(), title: "Mein Training", minutes: 24, sets: 6, reps: 60 }]));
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
  expect(await page.evaluate(() => [localStorage.getItem("motion-arena.history.v1"), localStorage.getItem("motion-arena.diary.v1"), JSON.parse(localStorage.getItem("motion-arena.program.v1")!).done])).toEqual([null, null, 2]);
});
