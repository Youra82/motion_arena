import { flushSync } from "react-dom";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const FADE_OUT_MS = 100;

/**
 * Ansicht wechseln: Der Inhalt blendet kurz aus, der neue weich ein; Hintergrund und Leiste bleiben stehen. Bewusst
 * ohne View Transitions – die nehmen während des Überblendens keine Berührung an.
 */
export function soft(update: () => void): void {
  const old = document.querySelector("main");
  if (!old || document.hidden || calm()) return update();
  const out = old.animate({ opacity: 0 }, { duration: FADE_OUT_MS, easing: "ease-in", fill: "forwards" });
  setTimeout(() => {
    flushSync(update);
    out.cancel();
    // Bleibt es dasselbe Element, blendet es hier ein; eine neue Seite bringt ihr Einblenden mit (.page)
    if (old.isConnected) old.animate([{ opacity: 0, transform: "translateY(8px)" }, {}], { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }, FADE_OUT_MS);
}

/** So tief gibt ein Knopf nach: große Kacheln nur einen Hauch, kleine Knöpfe etwas mehr. */
export function pressDepth(width: number): number {
  return width > 260 ? 0.975 : width > 120 ? 0.96 : 0.92;
}

const PRESS_MS = 180;
const RELEASE_MS = 480;
/** Auch ein ganz kurzes Tippen gibt mindestens so lange (ms) nach, sonst sähe man es nicht. */
const MIN_PRESS_MS = 110;

/**
 * Tippen fühlt sich weich an: Beim Auflegen des Fingers gibt der Knopf nach, beim Loslassen gleitet er zurück – immer
 * aus der Lage, in der er gerade ist. Nur Größe und Deckkraft bewegen sich, das rechnet die Grafikkarte.
 */
export function initPress(): void {
  let held: { el: HTMLElement; id: number; x: number; y: number; at: number; anim: Animation } | null = null;

  const letGo = () => {
    const h = held;
    if (!h) return;
    held = null;
    setTimeout(() => {
      const { scale, opacity } = getComputedStyle(h.el);
      h.anim.cancel();
      h.el.animate([{ scale, opacity }, {}], { duration: RELEASE_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    }, Math.max(0, MIN_PRESS_MS - (performance.now() - h.at)));
  };

  document.addEventListener(
    "pointerdown",
    (e) => {
      letGo();
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>("button, a.btn") : null;
      if (!el || (el instanceof HTMLButtonElement && el.disabled) || calm()) return;
      const { scale, opacity } = getComputedStyle(el);
      const anim = el.animate([{ scale, opacity }, { scale: String(pressDepth(el.clientWidth)), opacity: String(Number(opacity) * 0.86) }], {
        duration: PRESS_MS,
        easing: "cubic-bezier(0.25, 0.6, 0.3, 1)",
        fill: "forwards",
      });
      held = { el, id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), anim };
    },
    { capture: true, passive: true },
  );
  // Wird daraus ein Wischen, ist es kein Tippen mehr
  document.addEventListener("pointermove", (e) => held?.id === e.pointerId && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 9 && letGo(), { capture: true, passive: true });
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, letGo, { capture: true, passive: true });
  addEventListener("blur", letGo);
}
