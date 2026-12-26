import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

const programme = (page: import("@playwright/test").Page) =>
  page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Programme" }).click();

test("Startseite ist ein Hauptmenü ohne Demo – Programme haben einen eigenen Bereich", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Bereit fürs Training?", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kniebeugen" })).toHaveCount(0);
  // Hauptgruppen stehen in der unteren Leiste, das Hauptmenü zeigt nur, was es dort nicht gibt (keine Doppelungen)
  const nav = page.getByRole("navigation", { name: "Hauptnavigation" });
  for (const t of ["Heute", "Programme", "Fortschritt", "Profil"]) {
    await expect(nav.getByRole("button", { name: t, exact: true })).toBeVisible();
  }
  await expect(nav.getByRole("button")).toHaveCount(4); // kein eigener Reiter „Training“ mehr
  const menu = page.getByRole("navigation", { name: "Hauptmenü" });
  for (const t of ["Körperanalyse", "Fernseher"]) {
    await expect(menu.getByRole("button", { name: new RegExp(`^${t}`) })).toBeVisible();
  }
  await expect(menu.getByRole("button")).toHaveCount(2);
  // Körperanalyse ist ein Untermenü von „Heute“
  await menu.getByRole("button", { name: /^Körperanalyse/ }).click();
  await expect(page.getByRole("heading", { name: "Körperanalyse", level: 1 })).toBeFocused();
  await expect(page.getByRole("button", { name: "Analyse starten" })).toBeVisible();
  await expect(nav.getByRole("button", { name: "Heute" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Zurück zu Heute" }).click();
  // „Training wählen“ führt zu Programme; einzelne Übungen stellt man sich über „Selbst bauen“ zusammen
  await page.getByRole("button", { name: "Training wählen" }).click();
  await expect(page.getByRole("heading", { name: "Programme", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /Einzelne Übungen/ })).toHaveCount(0);
  await programme(page);
  await expect(page.getByRole("button", { name: /Für mich planen/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Selbst bauen/ })).toBeVisible();
});

test("Planer: sechs Fragen → Programm mit Begründung → Startseite zeigt die nächste Einheit", async ({ page }) => {
  await programme(page);
  await page.getByRole("button", { name: /Für mich planen/ }).click();
  await expect(page.getByRole("heading", { name: "Was willst du erreichen?" })).toBeVisible();
  await page.getByRole("button", { name: /Kraft & Muskeln/ }).click();
  await page.getByRole("button", { name: /Neu dabei/ }).click();
  await page.getByRole("button", { name: /^3 Tage/ }).click();
  await page.getByRole("button", { name: /^20 Minuten/ }).click();
  await expect(page.getByRole("button", { name: "Weiter" })).toBeDisabled();
  await page.getByRole("button", { name: /Beine & Po/ }).click();
  await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByRole("button", { name: /^Knie/ }).click();
  await expect(page.getByText(/stellt dein Programm zusammen/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kraft-Aufbau" })).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText("18 Einheiten")).toBeVisible();
  await expect(page.getByText(/Wegen Knie/)).toBeVisible();
  // Bei Knieproblemen keine Kniebeugen im Plan
  await expect(page.locator(".nx-session-box").getByText("Kniebeugen", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Programm starten" }).click();
  await expect(page.getByRole("heading", { name: "Kraft-Aufbau", level: 1 })).toBeVisible();

  await page.reload(); // Programm bleibt gespeichert
  await expect(page.getByText(/Kraft-Aufbau · Woche 1 · Tag 1/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Weiter: Beine & Po" })).toBeVisible();
});

test("Programm-Einheit durchklicken zählt eine Einheit", async ({ page }) => {
  await programme(page);
  await page.getByRole("button", { name: /Fertig wählen/ }).click();
  await page.getByRole("button", { name: /^Rücken entlasten/ }).click();
  await expect(page.getByRole("heading", { name: "Rücken entlasten", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Starten", exact: true }).click();
  for (let i = 0; i < 40; i++) {
    if (await page.getByRole("heading", { name: "Geschafft!" }).isVisible()) break;
    await page.getByRole("button", { name: /Satz erledigt|Ohne Kamera abhaken/ }).first().click();
  }
  await expect(page.getByRole("heading", { name: "Geschafft!" })).toBeVisible();
  await expect(page.getByText(/Einheit 1 von 24 erledigt/)).toBeVisible();
  await page.getByRole("button", { name: "Fertig" }).click();
  await expect(page.getByText(/Woche 1 · Tag 2/)).toBeVisible();
});

test("Baukasten rechnet Dauer mit und startet das eigene Training", async ({ page }) => {
  await programme(page);
  await page.getByRole("button", { name: /Selbst bauen/ }).click();
  const minutes = page.locator(".nx-stats b").first();
  const before = Number(await minutes.textContent());
  await expect(page.getByText("Antippen zum Hinzufügen")).toHaveCount(0); // keine lose Knopfwand mehr
  await page.getByRole("button", { name: "Übung hinzufügen" }).click();
  const pick = page.getByRole("dialog", { name: "Übung hinzufügen" });
  // Gewählte Übungen bleiben stehen und sind markiert; nochmal antippen nimmt sie heraus
  await expect(pick.getByRole("button", { name: /Kniebeugen/ })).toHaveAttribute("aria-pressed", "true");
  const lift = pick.getByRole("group", { name: "Übungen: Oberkörper & Schultern" }).getByRole("button", { name: /Liegestütz auf den Knien/ });
  await lift.click();
  await expect(lift).toHaveAttribute("aria-pressed", "true");
  await lift.click();
  await expect(lift).toHaveAttribute("aria-pressed", "false");
  await lift.click();
  // Aufwärmen kommt an den Anfang
  await pick.getByRole("group", { name: "Übungen: Aufwärmen" }).getByRole("button", { name: /Armkreisen/ }).click();
  await expect(pick.getByRole("group", { name: "Übungen: Kondition" })).toBeVisible();
  await pick.getByRole("button", { name: /^Fertig/ }).click();
  await expect(page.locator(".nx-build-name b").first()).toHaveText("Armkreisen");
  await page.getByRole("button", { name: "Armkreisen entfernen" }).click(); // weiter mit Kniebeugen als erster Übung
  await expect(pick).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Liegestütz auf den Knien entfernen" })).toBeVisible();
  expect(Number(await minutes.textContent())).toBeGreaterThan(before);
  await page.getByRole("button", { name: "Jetzt trainieren" }).click();
  await expect(page.getByText("Übung 1 von 4")).toBeVisible();
  // Countdown läuft: genau ein Startknopf (kein doppeltes „Im Raum trainieren“), Einstellungen hinter dem Regler-Symbol
  await expect(page.getByText(/Dann geht’s in den Raum/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Jetzt starten" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Im Raum trainieren/ })).toHaveCount(0);
  await expect(page.getByText("Automatisch weiter")).toHaveCount(0);
  await page.getByRole("button", { name: "Trainingseinstellungen" }).click();
  const sheet = page.getByRole("dialog", { name: "Trainingseinstellungen" });
  await expect(sheet.getByText("Automatisch weiter")).toBeVisible();
  await expect(sheet.getByText("Pause zwischen den Sätzen")).toBeVisible();
  await sheet.getByRole("button", { name: "Schließen" }).click();
  // Von Hand: dann erscheint der Knopf in den Raum
  await page.getByRole("button", { name: "Anhalten" }).click();
  await expect(page.getByRole("button", { name: /Im Raum trainieren/ })).toBeVisible();
});

test("Alle Übungen laufen geführt im Raum mit Trainer – Satz für Satz, ohne den Raum zu verlassen", async ({ page }) => {
  await programme(page);
  await page.getByRole("button", { name: /Selbst bauen/ }).click();
  await page.getByRole("button", { name: "Übung hinzufügen" }).click();
  const warmup = page.getByRole("dialog", { name: "Übung hinzufügen" }).getByRole("group", { name: "Übungen: Aufwärmen" });
  await warmup.getByRole("button", { name: /Armkreisen/ }).click();
  await warmup.getByRole("button", { name: /Marschieren/ }).click();
  await page.getByRole("button", { name: /^Fertig/ }).click();
  await page.getByRole("button", { name: "Jetzt trainieren" }).click();
  // Trainingsseite: Trainerfoto statt Platzhalter, der Countdown führt in den Raum
  await expect(page.locator(".nx-current-visual img")).toBeVisible();
  await expect(page.getByText(/Dann geht’s in den Raum/)).toBeVisible();
  await page.getByRole("button", { name: "Anhalten" }).click();
  await expect(page.getByRole("button", { name: "Im Raum trainieren" })).toBeVisible();
  await page.getByRole("button", { name: "Demo", exact: true }).click();

  // Im Raum: am Handy nur die große Zahl (Name und Satz als Beschriftung für Vorleser); keine Wertung
  await expect(page.getByRole("heading", { name: "Live-Training Armkreisen" })).toBeAttached();
  const panel = page.locator(".guided-hud");
  await expect(panel).toHaveAttribute("aria-label", "Armkreisen, Satz 1 von 1");
  await expect(panel).toHaveClass(/ready/);
  await expect(page.locator(".arena-exercise")).toHaveCount(0);
  await page.getByRole("button", { name: "Jetzt starten" }).click();
  await expect(panel).toHaveClass(/work/);
  const first = Number(await panel.locator(".guided-big b").textContent());
  await expect.poll(async () => Number(await panel.locator(".guided-big b").textContent()), { timeout: 4_000 }).toBeLessThan(first);
  // Pause hält die Zeit an
  await page.getByRole("button", { name: "❚❚ Pause" }).click();
  await expect(panel).toHaveClass(/paused/);
  const held = await panel.locator(".guided-big b").textContent();
  await page.waitForTimeout(1_300);
  await expect(panel.locator(".guided-big b")).toHaveText(held!);
  await page.getByRole("button", { name: "▶ Weiter" }).click();
  // Satz erledigt → nächste geführte Übung, weiter im Raum (Pause dazwischen)
  await page.getByRole("button", { name: "Satz erledigt" }).click();
  await expect(page.getByRole("heading", { name: "Live-Training Marschieren auf der Stelle" })).toBeAttached();
  await expect(panel).toHaveAttribute("aria-label", /^Marschieren auf der Stelle, Satz 1/);
  await expect(panel).toHaveClass(/rest/);
  // Auch die Kniebeugen laufen geführt weiter im selben Raum
  await page.getByRole("button", { name: "Übung überspringen" }).click();
  await expect(page.getByRole("heading", { name: "Live-Training Kniebeugen" })).toBeAttached();
  await expect(panel).toHaveAttribute("aria-label", /^Kniebeugen, Satz 1/);
});

test("Programme: „Fertig wählen“ zeigt die Programme, aktives Programm per Wischen löschen", async ({ page }) => {
  await programme(page);
  await page.getByRole("button", { name: /Fertig wählen/ }).click();
  await expect(page.getByRole("heading", { name: "Fertige Programme", level: 1 })).toBeFocused();
  // Zurück führt ins Menü, die Leiste ebenso
  await page.getByRole("button", { name: "Zurück zu Programme" }).click();
  await expect(page.getByRole("button", { name: /Fertig wählen/ })).toBeVisible();
  await page.getByRole("button", { name: /Fertig wählen/ }).click();
  await programme(page);
  await expect(page.getByRole("heading", { name: "Fertige Programme" })).toHaveCount(0);
  await page.getByRole("button", { name: /Fertig wählen/ }).click();
  await page.getByRole("button", { name: /^Kraft-Start/ }).click();
  // Dein Programm: Schwierigkeit direkt auf der Seite, „Neu starten“ mit Rückfrage
  const dial = page.getByRole("slider", { name: "Stufe wählen" });
  await expect(dial).toHaveAttribute("aria-valuenow", "5");
  await page.getByRole("button", { name: "Eine Stufe schwerer" }).click();
  await expect(dial).toHaveAttribute("aria-valuenow", "6");
  await expect(page.getByText("Warum so?")).toHaveCount(0);
  await page.getByRole("button", { name: "Neu starten" }).click();
  await page.getByRole("button", { name: "Wirklich ab Woche 1?" }).click();
  await expect(page.getByText(/Neu gestartet/)).toBeVisible();
  await expect(dial).toHaveAttribute("aria-valuenow", "6"); // Stufe bleibt
  await programme(page);
  const row = page.locator(".swipe-content").first();
  await row.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const box = (await row.boundingBox())!;
  const y = box.y + box.height / 2;
  // kurzer Wisch: „Löschen“ erscheint, Antippen löscht
  await page.mouse.move(box.x + box.width - 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 80, y, { steps: 6 });
  await page.mouse.move(box.x + box.width - 140, y, { steps: 6 });
  await page.mouse.up();
  const del = page.getByRole("button", { name: "Programm Kraft-Start löschen" });
  await expect(del).toBeInViewport();
  await page.waitForTimeout(400);
  const r = (await row.boundingBox())!;
  expect(r.x).toBeLessThan(box.x - 60); // Zeile ist wirklich zur Seite geschoben
  await del.click();
  await expect(page.getByText(/^Aktiv$/)).toHaveCount(0);
  await page.reload();
  await programme(page);
  await expect(page.getByRole("button", { name: "Programm Kraft-Start löschen" })).toHaveCount(0);
});

test("Baukasten: Arena vor dem Training wählen, Trainer ist Max", async ({ page }) => {
  await programme(page);
  await page.getByRole("button", { name: /Selbst bauen/ }).click();
  const card = page.getByRole("region", { name: "Trainer und Arena für dieses Training" });
  await card.getByRole("button", { name: /^Arena: .* – ändern/ }).click();
  await page.getByRole("dialog", { name: "Arena wählen" }).getByRole("button", { name: /Neon Arena/ }).click();
  await expect(card.getByRole("img", { name: "Trainer Max in Neon Arena" })).toBeVisible();
  await expect(card.getByRole("button", { name: /^Trainer/ })).toHaveCount(0);
  await page.reload();
  await programme(page);
  await page.getByRole("button", { name: /Selbst bauen/ }).click();
  await expect(page.getByRole("button", { name: "Arena: Neon Arena – ändern" })).toBeVisible();
});

test("Eigene Darstellung lässt sich vor dem Training wählen und bleibt gespeichert", async ({ page }) => {
  await programme(page);
  await page.getByRole("button", { name: /Selbst bauen/ }).click();
  await page.getByRole("button", { name: /^Ich:/ }).click();
  const dialog = page.getByRole("dialog", { name: "So siehst du dich" });
  await expect(dialog.locator(".picker-card")).toHaveCount(10);
  // Jede Darstellung zeigt ihr eigenes, geladenes Bild (auf dem iPhone waren vier Kacheln leer)
  const images = dialog.locator(".picker-card .look img");
  await expect.poll(() => images.evaluateAll((all) => all.filter((i) => (i as HTMLImageElement).naturalWidth === 400).length)).toBe(10);
  expect(new Set(await images.evaluateAll((all) => all.map((i) => (i as HTMLImageElement).src))).size).toBe(10);
  expect(await dialog.locator(".look, .look *").evaluateAll((all) => all.every((e) => getComputedStyle(e).filter === "none"))).toBe(true);
  await dialog.getByRole("button", { name: /^Vorschau: Hologramm/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Ich: Hologramm – ändern" })).toBeVisible();
  // Auch die Figur neben dem Trainer öffnet die Auswahl
  await page.getByRole("button", { name: /^Deine Darstellung: Hologramm/ }).click();
  // Keine Avatare und keine Personen, nur Mann/Frau
  await expect(dialog.getByRole("button", { name: /Avatar|Ken|Mia/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Frau", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Frau", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.locator(".look-hologramm img").first()).toHaveAttribute("src", /ansichten\/frau-hologramm/);
  await dialog.getByRole("button", { name: /^Vorschau: Muskelansicht/ }).click();
  await page.reload();
  const saved = await page.evaluate(() => Object.values(localStorage).some((v) => v.includes('"defaultView":"muskel"')));
  expect(saved).toBe(true);
});
