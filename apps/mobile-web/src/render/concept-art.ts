export function conceptArt(kind: "avatars" | "rooms", number: number): string {
  return `${import.meta.env.BASE_URL}arena/concepts/${kind}/${String(number).padStart(2, "0")}.webp`;
}

const wideBackdrops: Record<number, string> = {
  1: "core-studio", 2: "mountain-arena", 10: "ocean-deck", 14: "neon-arena",
};

/**
 * Bodenhöhe je Raumbild (Anteil der Bildhöhe, von oben) an der Standposition von Spieler (x≈0,39) und Trainer
 * (x≈0,68). Die Figuren werden darauf gestellt, damit sie in jedem Raum auf dem Boden stehen statt zu schweben.
 * Gemessen an den Hintergründen in `public/arena/concepts/` (16:9-Ausschnitt); Bezug ist das Core Studio.
 */
export const ROOM_GROUND: Record<number, { player: number; trainer: number }> = {
  0: { player: 0.72, trainer: 0.68 }, // Lebombo
  1: { player: 0.714, trainer: 0.662 },
  2: { player: 0.74, trainer: 0.69 },
  3: { player: 0.84, trainer: 0.80 },
  4: { player: 0.84, trainer: 0.80 },
  5: { player: 0.84, trainer: 0.80 },
  6: { player: 0.84, trainer: 0.80 },
  7: { player: 0.83, trainer: 0.79 },
  8: { player: 0.83, trainer: 0.78 },
  9: { player: 0.89, trainer: 0.86 },
  10: { player: 0.76, trainer: 0.71 },
  11: { player: 0.87, trainer: 0.84 },
  12: { player: 0.88, trainer: 0.85 },
  13: { player: 0.85, trainer: 0.81 },
  14: { player: 0.74, trainer: 0.69 },
  15: { player: 0.81, trainer: 0.77 },
  16: { player: 0.84, trainer: 0.80 },
  17: { player: 0.78, trainer: 0.73 },
  18: { player: 0.85, trainer: 0.81 },
  19: { player: 0.85, trainer: 0.81 },
  20: { player: 0.87, trainer: 0.83 },
};

/**
 * Liegt der Boden im Raumbild sehr tief, wird das Bild leicht vergrößert und unten verankert – so bleiben die
 * Figuren über Rückmeldung und Bedienleiste, statt hinter ihnen zu verschwinden.
 */
/** Raumbilder ohne Standfläche im Vordergrund (z. B. nur Wasser): Figuren stehen auf dem 3D-Studioboden. */
export const ROOM_PLATFORM = new Set<number>();

/** Wie stark der Boden im Raumbild spiegelt (polierter Beton/Nässe hoch, Holz schwach, Schnee/Waldboden gar nicht). */
const ROOM_REFLECT: Record<number, number> = {
  1: 0.5, 2: 0.45, 3: 0.12, 4: 0.34, 5: 0.2, 7: 0.4, 8: 0.14, 9: 0.36, 10: 0.5, 11: 0.28, 12: 0.2, 13: 0.14, 14: 0.6,
  15: 0.38, 16: 0.3, 18: 0.3, 19: 0.34, 20: 0.16,
};
export const roomReflect = (number: number | undefined): number => (number === undefined ? 0 : ROOM_REFLECT[number] ?? 0);

export function backdropZoom(number: number): number {
  const g = ROOM_GROUND[number];
  return g && g.player > 0.8 ? 1.2 : 1;
}

export function roomBackdrop(number: number): string {
  if (number === 0) return `${import.meta.env.BASE_URL}arena/lebombo.jpg`;
  const wide = wideBackdrops[number];
  const filename = wide ? `${wide}.webp` : `live/${String(number).padStart(2, "0")}.webp`;
  return `${import.meta.env.BASE_URL}arena/concepts/${filename}`;
}

/**
 * Räume mit eigenem Hochformat-Bild (Handy hochkant): Bodenhöhe wie oben. Vom breiten Bild wären hochkant nur ~15 % der
 * Breite zu sehen, hier fast alles.
 */
export const PORTRAIT_GROUND: Record<number, { player: number; trainer: number }> = Object.fromEntries(
  Array.from({ length: 20 }, (_, i) => [i + 1, { player: 0.75, trainer: 0.71 }]), // alle mit freier Standfläche ab 0,60
);
/** Seitenverhältnis der Hochformat-Bilder (Breite/Höhe). */
export const PORTRAIT_ASPECT = 0.5;

/** Welches Raumbild passt zu diesem Bildschirm? Entscheidet nur die Form der Fläche, nicht das Gerät. */
export function usesPortrait(number: number, aspect: number): boolean {
  return aspect < 0.95 && !!PORTRAIT_GROUND[number];
}

export function roomBackdropFor(number: number, aspect: number): string {
  return usesPortrait(number, aspect) ? `${import.meta.env.BASE_URL}arena/concepts/hoch/${String(number).padStart(2, "0")}.webp` : roomBackdrop(number);
}

/**
 * Sichtbarer Ausschnitt des Hochformat-Bilds (Anteile, von oben links): füllt jede Bildschirmform ohne Verzerren. Auf
 * breiteren Schirmen fällt oben und unten so viel weg, dass der Boden immer auf derselben Bildschirmhöhe bleibt.
 */
export function portraitCrop(number: number, aspect: number): { x: number; y: number; w: number; h: number } {
  const w = Math.min(1, aspect / PORTRAIT_ASPECT);
  const h = Math.min(1, PORTRAIT_ASPECT / aspect);
  const ground = PORTRAIT_GROUND[number]!.player;
  return { x: (1 - w) / 2, y: Math.max(0, Math.min(1 - h, ground - ground * h)), w, h };
}

/**
 * Breites Raumbild in den gezeichneten Ansichten: füllt die Fläche; liegt der Boden tief, wird es etwas vergrößert und
 * unten verankert, damit die Füße über der Bedienleiste stehen. `floor` = Bodenhöhe auf dem Bildschirm (Pixel).
 */
export function wideFit(number: number, iw: number, ih: number, w: number, h: number): { x: number; y: number; w: number; h: number; floor: number } {
  const ground = ROOM_GROUND[number]?.player ?? 0.85;
  const cover = Math.max(w / iw, h / ih);
  const centered = (h - ih * cover) / 2 + ground * ih * cover;
  const FLOOR = 0.76;
  const zoom = centered <= h * FLOOR ? 1 : Math.min(1.6, Math.max(1, ((1 - FLOOR) * h) / ((1 - ground) * ih * cover)));
  const dw = iw * cover * zoom;
  const dh = ih * cover * zoom;
  const y = centered <= h * FLOOR ? (h - dh) / 2 : h - dh;
  return { x: (w - dw) / 2, y, w: dw, h: dh, floor: y + ground * dh };
}

const catalogueImages = new Map<string, HTMLImageElement>();

export function conceptImage(url: string): HTMLImageElement {
  let image = catalogueImages.get(url);
  if (!image) {
    image = new Image();
    image.src = url;
    catalogueImages.set(url, image);
  }
  return image;
}

export function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, width: number, height: number): void {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
}
