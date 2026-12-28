import type { Signal } from "./signals";
import { useApp } from "./store";

/**
 * Haptik: kurzes Tippen im Finger bei Knöpfen, im Training spürbare Signale zu Start, Ende und Seitenwechsel.
 * Android vibriert über `navigator.vibrate`. Das iPhone kennt das im Browser nicht, tippt aber beim Umlegen eines
 * System-Schalters – ein unsichtbarer Schalter macht das nach (nur direkt beim Antippen, nicht im Countdown).
 */
const PATTERN: Record<Signal, number[]> = { tick: [12], start: [70], ende: [40, 60, 40], seite: [35, 70, 35] };

const canVibrate = () => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function buzz(kind: Signal): void {
  if (useApp.getState().settings.haptics && canVibrate()) navigator.vibrate(PATTERN[kind]);
}

function switchTap(): void {
  const label = document.createElement("label");
  label.ariaHidden = "true";
  label.style.display = "none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  label.append(input);
  document.head.append(label);
  label.click();
  label.remove();
}

export function tap(): void {
  if (!useApp.getState().settings.haptics) return;
  if (canVibrate()) navigator.vibrate(9);
  else if (isIos()) switchTap();
}

const BOUNCE: Keyframe[] = [{ scale: 0.95 }, { scale: 1.025, offset: 0.55 }, { scale: 1 }];

/** Einmal beim Start: jeder Knopf federt beim Antippen und tippt im Finger. */
export function initTouch(): void {
  // iOS zeigt den gedrückten Zustand (:active) nur, wenn die Seite auf Berührungen hört
  document.addEventListener("touchstart", () => {}, { passive: true });
  document.addEventListener(
    "click",
    (e) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>("button, .nx-switch") : null;
      if (!el || (el instanceof HTMLButtonElement && el.disabled)) return;
      // Ein Schalter meldet zwei Klicks (Beschriftung und Kästchen) – nur den ersten nehmen
      if (e.target instanceof HTMLInputElement) return;
      tap();
      const wide = el.clientWidth > 260;
      if (el instanceof HTMLButtonElement && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.animate(wide ? [{ scale: 0.98 }, { scale: 1.008, offset: 0.55 }, { scale: 1 }] : BOUNCE, { duration: 300, easing: "ease-out" });
      }
    },
    { capture: true },
  );
}
