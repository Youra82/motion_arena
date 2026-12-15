import { expect, it } from "vitest";
import { hyphenate } from "./hyphen";
import { EXERCISES } from "./catalog";

it("lange Wörter der Übungsnamen bekommen Trennstellen, der Text bleibt sonst gleich", () => {
  expect(hyphenate("Vierfüßlerstand diagonal")).toBe("Vier­füßler­stand diagonal");
  expect(hyphenate("Eisschnellläufer-Schritt")).toBe("Eis­schnell­läufer-Schritt");
  for (const e of EXERCISES) {
    expect(hyphenate(e.name).replace(/­/g, "")).toBe(e.name);
    // kein Wort über 12 Buchstaben ohne Trennstelle
    for (const w of hyphenate(e.name).split(/[\s-]+/)) for (const part of w.split("­")) expect(part.length, `${e.name}: ${part}`).toBeLessThanOrEqual(12);
  }
});
