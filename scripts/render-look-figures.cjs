/**
 * Vorschaubilder der Darstellungen (Hologramm, Muskelansicht …) für „So siehst du dich im Training“.
 * Vorher den Entwicklungsserver starten; Aufruf: node scripts/render-look-figures.cjs [http://localhost:5173/]
 */
const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const url = process.argv[2] ?? "http://localhost:5173/";
const out = path.join(__dirname, "..", "apps", "mobile-web", "public", "menu", "looks");
/** Neutraler Männer- und Frauenkörper – im Hologramm tragen sie keine Person. */
const BODIES = { mann: "ken", frau: "mia" };

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--ignore-gpu-blocklist"] });
  await Promise.all(Object.entries(BODIES).map(async ([body, id]) => {
    const page = await browser.newPage();
    await page.goto(url);
    const images = await page.evaluate(async (who) => (await import("/src/dev/looks.ts")).looks(who, 280, 640), id);
    for (const [view, data] of Object.entries(images)) fs.writeFileSync(path.join(out, `${body}-${view}.webp`), Buffer.from(data.split(",")[1], "base64"));
  }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
