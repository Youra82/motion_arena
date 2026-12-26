"""Ocean Deck: Wal und Fische als bewegliche Figuren (render/room-motion.ts, „deep“).

Aufruf: python scripts/ocean-animals.py <ordner>
Der Ordner enthält die mit BiRefNet freigestellten Ausschnitte (wal, fisch1, fisch2 .png) und das leere Wasser dahinter
(leer_hoch, leer_quer .png: SDXL-Bild-zu-Bild über glatt aufgefülltem Wasser, Farbe an das Foto angeglichen).
Ergebnis: je Bildformat ein Bogen – oben das leere Wasser, darunter die Tiere mit Transparenz.
"""
import sys

import cv2
import numpy as np
from PIL import Image

d = sys.argv[1]
ziel = "apps/mobile-web/public/arena/concepts"


def tier(name, w, h):
    a = np.asarray(Image.open(f"{d}/{name}.png").convert("RGBA").resize((w, h), Image.LANCZOS)).copy()
    # Farbe unter den durchsichtigen Rand ziehen (sonst dunkler Saum), Kante einen Hauch weicher
    rgb, al = a[..., :3], a[..., 3]
    rgb = cv2.inpaint(rgb.copy(), ((al < 200) & (al > 0) | (al == 0)).astype(np.uint8), 3, cv2.INPAINT_TELEA) if min(w, h) < 200 else np.where((al > 0)[..., None], rgb, cv2.blur(rgb, (9, 9)))
    al = cv2.GaussianBlur(cv2.erode(al, np.ones((2, 2))), (0, 0), 0.8)
    return Image.fromarray(np.dstack([rgb, al]).astype(np.uint8))


leer = {n: Image.open(f"{d}/leer_{n}.png").convert("RGBA") for n in ("hoch", "quer")}
w, h = leer["hoch"].size
# hinter dem Wal etwas dunkler: das Auffüllen übernimmt sonst den hellen Saum um ihn herum
m = np.zeros((h, w), np.float32)
m[h - 615:] = np.asarray(Image.open(f"{d}/wal.png").convert("RGBA").resize((w, 615)))[..., 3] / 255.0
m = cv2.GaussianBlur(m, (0, 0), 38)[..., None] * np.array([0.30, 0.20, 0.15])
x = np.asarray(leer["hoch"].convert("RGB")).astype(np.float32) * (1 - m)
leer["hoch"] = Image.fromarray(x.astype(np.uint8)).convert("RGBA")
bogen = Image.new("RGBA", (w, h + 615))
bogen.paste(leer["hoch"], (0, 0))
bogen.paste(tier("wal", w, 615), (0, h))
bogen.save(f"{ziel}/hoch/10-tiere.webp", quality=88, method=6)
print("SPLIT_TALL", h / bogen.height)
w, h = leer["quer"].size
bogen = Image.new("RGBA", (w, h + 167))
bogen.paste(leer["quer"], (0, 0))
bogen.paste(tier("fisch1", 207, 145), (2, h + 2))
bogen.paste(tier("fisch2", 265, 163), (215, h + 2))
bogen.save(f"{ziel}/live/10-tiere.webp", quality=88, method=6)
W, H = bogen.size
print("SPLIT_WIDE", h / H, "FISH_A", [2 / W, (h + 2) / H, 207 / W, 145 / H], "FISH_B", [215 / W, (h + 2) / H, 265 / W, 163 / H])
