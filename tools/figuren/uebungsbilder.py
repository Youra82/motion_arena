"""Kleine Übungsbilder für die Auswahl „Übung hinzufügen“ aus den Clips des Trainers.

Aufruf: python tools/figuren/uebungsbilder.py [übung,übung]   (im Repo-Ordner)
Je Übung die Haltung, an der man sie erkennt (Bildnummern unten), freigestellt auf 360×300, unten bündig. Zwei Bilder =
zwei Phasen nebeneinander. Wo ein Standbild die Bewegung nicht zeigt, kommt ein Pfeil dazu:
  ("kreis", x, y, rx, ry) Drehpfeil um einen Punkt, ("hoch"|"runter", x, y, länge) gerader Pfeil –
  Angaben als Anteil der Figur (x der Breite, y und Längen der Höhe).
Ändert sich ein Clip, Bildnummer hier prüfen und neu erzeugen.
"""
import math
import os
import sys

from PIL import Image, ImageDraw

TRAINER = os.environ.get("TRAINER", "lukas")  # auch: lena
SRC = f"apps/mobile-web/public/arena/renders/{TRAINER}"
DST = f"apps/mobile-web/public/menu/uebungen/{TRAINER}"
W, H, RAND, S = 360, 300, 8, 3
FARBE = (64, 224, 208, 255)

BILDER = {
    "march": [0], "arm-circles": [0], "torso-twist": [21], "leg-swings": [16], "squat": [44], "half-squat": [36],
    "prisoner-squat": [36], "lunge": [52], "jump-squat": [28], "jump-lunge": [26], "calf-raise": [18],
    "side-leg-raise": [32], "glute-bridge": [88], "table-bridge": [50], "plank": [0], "dead-bug": [50],
    "side-plank": [0], "side-plank-arm": [58], "bird-dog": [47], "sit-up": [23], "bicycle-crunch": [27],
    "russian-twist": [129], "leg-raise": [12], "knee-pushup": [70], "pushup": [51], "jumping-jack": [21],
    "step-jack": [33], "high-knees": [0], "burpee-light": [4, 98], "burpee": [72, 24], "mountain-climber": [28],
    "skater-step": [29], "cat-cow": [54], "down-dog": [66], "hip-circles": [20], "shoulder-circles": [58],
    # neu 27.12. (Clip-Bild × 2, weil zwischenbilder.py verdoppelt)
    "reverse-lunge": [39], "lateral-lunge": [6], "sumo-squat": [6], "single-leg-bridge": [49], "donkey-kick": [38],
    "fire-hydrant": [43], "standing-scale": [30], "superman": [28], "crunch": [0], "heel-touch": [25],
    "standing-crunch": [29], "hollow-hold": [52], "shoulder-tap": [40], "close-pushup": [4], "wide-pushup": [28],
    "pike-pushup": [0], "inchworm": [22, 84], "butt-kicks": [20], "plank-jack": [40],
    "shadow-boxing": [94], "cobra": [74], "child-pose": [150], "hip-flexor": [54], "greatest-stretch": [71],
    "forward-fold": [110], "air-bike": [24], "reverse-crunch": [14], "flutter-kicks": [8], "scissor-legs": [8],
    "v-up": [54],
    # Yoga: Endhaltung
    "mountain-pose": [118], "warrior-one": [70], "warrior-two": [110], "triangle-pose": [100], "side-angle": [130],
    "tree-pose": [86], "chair-pose": [110], "goddess": [100], "boat-pose": [80], "pigeon-pose": [88],
    "seated-twist": [110], "camel-pose": [88], "seated-fold": [72], "dancer-pose": [148], "garland-pose": [82],
}
PFEILE = {
    "arm-circles": [("kreis", 0.03, 0.29, 0.09, 0.13), ("kreis", 0.97, 0.29, 0.09, 0.13)],
    "torso-twist": [("kreis", 0.5, 0.36, 0.30, 0.07)],
    "hip-circles": [("kreis", 0.5, 0.47, 0.27, 0.07)],
    "shoulder-circles": [("kreis", 0.02, 0.2, 0.09, 0.09), ("kreis", 0.98, 0.2, 0.09, 0.09)],
    "calf-raise": [("hoch", 1.45, 0.98, 0.24)],
    "jump-squat": [("hoch", 1.12, 0.75, 0.45)],
    "jump-lunge": [("hoch", 0.92, 0.55, 0.42)],
}


def figur(uebung, nr):
    ordner = "squat-video" if uebung == "squat" else uebung
    b = Image.open(f"{SRC}/{ordner}/f_{nr:02d}.webp").convert("RGBA")
    return b.crop(b.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())


def spitze(d, x, y, winkel, g):
    d.polygon([(x + g * math.cos(winkel + w), y + g * math.sin(winkel + w)) for w in (0, 2.4, -2.4)], fill=FARBE)


def pfeil(d, p, x0, y0, b, h):
    if p[0] == "kreis":
        cx, cy, rx, ry = x0 + p[1] * b, y0 + p[2] * h, p[3] * h, p[4] * h
        pkt = [(cx + rx * math.cos(t), cy + ry * math.sin(t)) for t in (math.radians(g) for g in range(-40, 222, 4))]
        for a, e in zip(pkt, pkt[1:]):
            d.line([a, e], fill=FARBE, width=4 * S)
        for q in pkt:
            d.ellipse([q[0] - 2 * S, q[1] - 2 * S, q[0] + 2 * S, q[1] + 2 * S], fill=FARBE)
        (ax, ay), (ex, ey) = pkt[-3], pkt[-1]
        spitze(d, ex, ey, math.atan2(ey - ay, ex - ax), 10 * S)
    else:
        x, y, r = x0 + p[1] * b, y0 + p[2] * h, -1 if p[0] == "hoch" else 1
        d.line([(x, y), (x, y + r * p[3] * h)], fill=FARBE, width=5 * S)
        spitze(d, x, y + r * p[3] * h, r * math.pi / 2, 12 * S)


os.makedirs(DST, exist_ok=True)
nur = sys.argv[1].split(",") if len(sys.argv) > 1 else list(BILDER)
for uebung, nrn in BILDER.items():
    if uebung not in nur:
        continue
    teile = [figur(uebung, n) for n in nrn]
    # gemeinsamer Maßstab: alle Phasen nebeneinander (leicht überlappend) passen in das Bild
    ueber = 0.06 * W * (len(teile) - 1)
    f = min((H - 2 * RAND) / max(t.height for t in teile), (W - 2 * RAND + ueber) / sum(t.width for t in teile))
    # Platz für Pfeile neben der Figur
    teile = [t.resize((round(t.width * f), round(t.height * f)), Image.LANCZOS) for t in teile]
    breite = sum(t.width for t in teile) - ueber
    bild = Image.new("RGBA", (W, H))
    x = (W - breite) / 2
    x0, h0 = x, teile[0].height
    for t in teile:
        ebene = Image.new("RGBA", (W, H))
        ebene.paste(t, (round(x), H - RAND - t.height))
        bild = Image.alpha_composite(bild, ebene)
        x += t.width - ueber
    if uebung in PFEILE:
        gross = Image.new("RGBA", (W * S, H * S), FARBE[:3] + (0,))
        d = ImageDraw.Draw(gross)
        for p in PFEILE[uebung]:
            pfeil(d, p, x0 * S, (H - RAND - h0) * S, breite * S, h0 * S)
        bild = Image.alpha_composite(bild, gross.resize((W, H), Image.LANCZOS))
    bild.save(f"{DST}/{uebung}.webp", quality=82, method=6)
print(len(nur), "Bilder,", sum(os.path.getsize(f"{DST}/{u}.webp") for u in nur) // 1024, "KB")
