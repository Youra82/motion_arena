import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Ring } from "./common";

describe("Textalternativen der neuen Anzeigen", () => {
  it("macht den sichtbaren Wert des Präzisionsrings im zugänglichen Namen verfügbar", () => {
    // CODEX-BEFUND: Das explizite aria-label des SVG-Bilds enthält nur den Titel.
    const html = renderToStaticMarkup(createElement(Ring, { value: 0.83, label: "Bewegungspräzision" }));
    expect(html).toMatch(/aria-label="[^"]*83[^"]*"/);
  });
});
