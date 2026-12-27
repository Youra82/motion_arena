/** Der Browser legt die WebGL-Fläche unter die Maske. */
export function compositeArena(
  target: CanvasRenderingContext2D,
  webgl: HTMLCanvasElement,
): void {
  const canvas = target.canvas;
  target.clearRect(0, 0, canvas.width, canvas.height);
  if (webgl.parentElement !== canvas.parentElement) {
    webgl.className = "arena-webgl-surface";
    webgl.setAttribute("aria-hidden", "true");
    canvas.before(webgl);
  }
  webgl.hidden = false;
}
