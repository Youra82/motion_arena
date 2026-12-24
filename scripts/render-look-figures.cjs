/**
 * Vorschaubilder der Darstellungen (Hologramm, Muskelansicht …) für „So siehst du dich im Training“.
 * Vorher den Entwicklungsserver starten; Aufruf: node scripts/render-look-figures.cjs [http://localhost:5173/]
 */
const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const url = process.argv[2] ?? "http://localhost:5173/";
const out = path.join(__dirname, "..", "apps", "mobile-web", "public", "menu", "ansichten");
/** Alle Darstellungen als fertiges Bild (400 × 680, Figur 280 × 640 mittig, Rand für das Leuchten). */
const LIGHT = "drop-shadow(0 0 16px rgba(60,214,240,.6))";
const GREEN = "drop-shadow(0 0 16px rgba(120,232,80,.55))";
const neutral = "background:linear-gradient(180deg,#f1ece4,#a59e94)";
const corner = (x, y) => `<b style="${x}:22px;${y}:8px;border-${x}:6px solid #fff;border-${y}:6px solid #fff"></b>`;
const COMPOSE = {
  hologramm: (i) => `<div style="filter:brightness(1.35) saturate(1.1) ${LIGHT}">${i.hologramm()}</div>`,
  muskel: (i) => `<div style="filter:brightness(1.35) saturate(1.1) ${LIGHT}">${i.muskel()}</div>`,
  zonen: (i) => `<div style="filter:brightness(1.35) saturate(1.1) ${LIGHT}">${i.zonen()}</div>`,
  gitter: (i) => `<div style="filter:brightness(1.35) ${GREEN}">${i.gitter()}</div>`,
  skelett: (i) => `<div style="filter:brightness(1.35) ${GREEN}">${i.skelett()}</div>`,
  arena: (i) => `<div style="filter:${LIGHT}"><div style="filter:hue-rotate(-20deg) brightness(1.4)">${i.hologramm()}</div>${i.mask("background:repeating-linear-gradient(180deg,rgba(150,255,245,.45) 0 4px,transparent 4px 14px),rgba(40,214,204,.4)")}</div>`,
  silhouette: (i) => `<div style="filter:${GREEN}">${i.mask("background:#a8e63a")}${i.mask("background:#a8e63a")}</div>`,
  echtbild: (i) => `${i.mask(neutral)}<div style="filter:grayscale(1) brightness(2.6)">${i.hologramm("opacity:.6")}</div>${corner("left", "top")}${corner("right", "top")}${corner("left", "bottom")}${corner("right", "bottom")}`,
  hybrid: (i) => `<div style="filter:${LIGHT}"><div style="filter:brightness(1.35)">${i.hologramm()}</div>${i.mask(`${neutral};clip-path:inset(0 50% 0 0)`)}${i.mask(`${neutral};clip-path:inset(0 50% 0 0)`)}</div>`,
  spur: (i) => `<div style="filter:brightness(1.35) ${LIGHT}">${i.hologramm("left:-10px;opacity:.22")}${i.hologramm("left:32px;opacity:.4")}${i.hologramm("left:84px")}</div>`,
};

/** Neutraler Männer- und Frauenkörper – im Hologramm tragen sie keine Person. */
const BODIES = { mann: "ken", frau: "mia" };

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--ignore-gpu-blocklist"] });
  await Promise.all(Object.entries(BODIES).map(async ([body, id]) => {
    const page = await browser.newPage();
    await page.goto(url);
    const images = await page.evaluate(async (who) => (await import("/src/dev/looks.ts")).looks(who, 280, 640), id);
    const layers = {
      mask: (style) => `<i style="-webkit-mask:url(${images.hologramm}) 0 0/280px 640px;${style}"></i>`,
    };
    for (const [view, data] of Object.entries(images)) layers[view] = (style = "") => `<img src="${data}" style="${style}">`;
    const stage = await browser.newPage({ viewport: { width: 400, height: 680 } });
    for (const [view, compose] of Object.entries(COMPOSE)) {
      await stage.setContent(`<style>body{margin:0;background:transparent}div{position:absolute;inset:0}
        img,i{position:absolute;left:60px;top:20px;width:280px;height:640px}b{position:absolute;width:44px;height:44px}</style>${compose(layers)}`);
      await stage.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
      const png = (await stage.screenshot({ omitBackground: true })).toString("base64");
      const webp = await stage.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 400;
        canvas.height = 680;
        canvas.getContext("2d").drawImage(img, 0, 0);
        return canvas.toDataURL("image/webp", 0.84);
      }, png);
      fs.writeFileSync(path.join(out, `${body}-${view}.webp`), Buffer.from(webp.split(",")[1], "base64"));
    }
  }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
