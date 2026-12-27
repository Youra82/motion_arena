"""Leuchtring der breiten Übungen (liegend, Stütz, Ausfallschritt) mittig unter den Körper legen.

Aufruf: python tools/figuren/ringe.py [übung,übung]
Die Fußmitte (anchorX) liegt bei liegenden Übungen oft an einem Körperende; der Ring müsste dann eine ganze Körperlänge
Radius haben und drückt den Trainer aus dem Bild. Hier: Mitte und Radius aus der seitlichen Ausdehnung des unteren
Körperdrittels über alle Bilder. Stehende Übungen (Ring unter 0,45 Standhöhen) bleiben, wie sie sind.
"""
import glob
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

R = os.path.join(os.path.dirname(__file__), "../../apps/mobile-web/public/arena/renders/lukas")

STANDBEIN = {"leg-swings", "side-leg-raise", "standing-scale", "dancer-pose"}


def ring(p):
    m = json.load(open(p, encoding="utf8"))
    d, u = os.path.dirname(p), os.path.basename(os.path.dirname(p))
    if m.get("ringPx", 0) / m["standPx"] < 0.45:
        return None
    if u in STANDBEIN:  # Ring bleibt unter dem Standbein, das freie Bein darf hinausschwingen
        m["ringPx"] = round(0.42 * m["standPx"], 1)
        json.dump(m, open(p, "w", encoding="utf8"))
        return f"{u}: Standbein"
    lo, hi = [], []
    for f in m["frames"][::3]:
        a = np.asarray(Image.open(f"{d}/f_{f:02d}.webp").getchannel("A")) > 40
        x = np.nonzero(a[max(0, round(m["feetY"] - m["standPx"] / 3)):].any(0))[0]
        if len(x):
            lo.append(x.min())
            hi.append(x.max())
    a, b = np.percentile(lo, 2), np.percentile(hi, 98)
    alt = m["ringPx"] / m["standPx"]
    m["anchorX"] = round(float(a + b) / 2, 1)
    m["ringPx"] = round(min(0.6 * m["standPx"], float(b - a) / 2 * 1.06 + 0.02 * m["standPx"]), 1)
    json.dump(m, open(p, "w", encoding="utf8"))
    return f"{u}: Ring {alt:.2f} -> {m['ringPx'] / m['standPx']:.2f} Standhöhen"


nur = sys.argv[1].split(",") if len(sys.argv) > 1 else None
ziele = [p for p in sorted(glob.glob(f"{R}/*/meta.json")) if not nur or os.path.basename(os.path.dirname(p)) in nur]
with ThreadPoolExecutor(8) as pool:
    print("\n".join(z for z in pool.map(ring, ziele) if z))
