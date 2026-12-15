"""Bodenkontrolle der Trainer-Clips: schwebt die Figur in einem Bild über der Bodenlinie (meta feetY) oder sinkt ein?

Je Bild: tiefster deckender Pixel (Alpha > 128) gegen feetY. Lücke in % der Standhöhe (standPx).
Aufruf: python tools/figuren/boden_check.py [trainer=lukas] [grenze_prozent=2.5]
Ausgabe je Übung: größte Lücke über / unter dem Boden und die Bilder über der Grenze. Echte Sprünge (Hampelmann)
tauchen hier auch auf – die sind gewollt; alles andere ist ein Fehler im Clip oder in feetY.
"""

import glob
import json
import os
import sys

import numpy as np
from PIL import Image

trainer = sys.argv[1] if len(sys.argv) > 1 else "lukas"
grenze = float(sys.argv[2]) if len(sys.argv) > 2 else 2.5
root = os.path.join(os.path.dirname(__file__), "..", "..", "apps", "mobile-web", "public", "arena", "renders", trainer)


def tiefster(path):
    a = np.array(Image.open(path).convert("RGBA"))[..., 3] > 128
    rows = np.where(a.any(1))[0]
    return int(rows.max()) if len(rows) else -1


for d in sorted(glob.glob(os.path.join(root, "*", "meta.json"))):
    ex = os.path.basename(os.path.dirname(d))
    m = json.load(open(d))
    feet, stand = m["feetY"], m["standPx"]
    gaps = []
    for i in range(len(m["frames"])):
        f = os.path.join(os.path.dirname(d), f"f_{i:02d}.webp")
        gaps.append((feet - tiefster(f)) / stand * 100)
    g = np.array(gaps)
    ueber = [i for i, x in enumerate(g) if x > grenze]
    unter = [i for i, x in enumerate(g) if x < -grenze]
    flag = "!!" if ueber or unter else "ok"
    print(f"{flag} {ex:18s} schwebt max {g.max():5.1f} %  sinkt max {-g.min():5.1f} %  "
          f"Bilder schwebend {len(ueber)}/{len(g)} {ueber[:12]}{' …' if len(ueber) > 12 else ''}"
          f"{'  sinkend ' + str(unter[:8]) if unter else ''}")
