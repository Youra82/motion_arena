"""Beim Freistellen verlorene, bewegungsunscharfe Arme und Füße zurückholen (Quelle mit fast stehendem Hintergrund).

1. python tools/figuren/arme_zurueck.py ruhig <roh *.png> <freigestellt *.png> <ordner>  → Bilder mit einfarbigem Hintergrund
2. diese mit demselben Modell freistellen (ComfyUI/probe/freistellen.py)
3. python tools/figuren/arme_zurueck.py zusammen <freigestellt *.png> <neu *.png> <ziel>   → größere Deckkraft gewinnt
Der leere Hintergrund ist je Bild der Median der zeitlich nahen Bilder ohne Figur (Lichter wandern langsam). Was sich
kaum davon unterscheidet, wird einfarbig – das Freistell-Modell erkennt die unscharfen Arme dann.
"""
import glob
import os
import sys
import warnings

import cv2
import numpy as np

warnings.simplefilter("ignore")
modus, m1, m2, ziel = sys.argv[1:5]
f1, f2 = sorted(glob.glob(m1)), sorted(glob.glob(m2))
assert len(f1) == len(f2) > 0
os.makedirs(ziel, exist_ok=True)
FENSTER = 12
scheibe = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))

if modus == "ruhig":
    roh = np.stack([cv2.imread(f)[..., :3] for f in f1])
    A = np.stack([cv2.imread(f, cv2.IMREAD_UNCHANGED)[..., 3] for f in f2])
    weg = np.stack([cv2.dilate((a > 12).astype(np.uint8), np.ones((21, 21))) for a in A]).astype(bool)
    for k in range(len(roh)):
        s = slice(max(0, k - FENSTER), k + FENSTER + 1)
        X = np.where(weg[s][..., None], np.nan, roh[s].astype(np.float32))
        B = np.nanmedian(X, 0)
        X[np.abs(roh[s] - B).max(-1) > 45] = np.nan
        B2 = np.nanmedian(X, 0)
        B = np.where(np.isnan(B2), np.where(np.isnan(B), 0, B), B2).astype(np.float32)
        im = roh[k].astype(np.float32)
        # Flimmern: Farben, die in der direkten Nachbarschaft des Hintergrunds vorkommen, zählen nicht als Unterschied
        d = np.maximum(np.maximum(im - cv2.dilate(B, scheibe(7)), cv2.erode(B, scheibe(7)) - im), 0).max(-1)
        fig = cv2.morphologyEx((cv2.GaussianBlur(d, (0, 0), 2) > 9).astype(np.uint8), cv2.MORPH_CLOSE, scheibe(15))
        fig = cv2.morphologyEx(fig, cv2.MORPH_OPEN, scheibe(15))
        fig = np.maximum(fig, (A[k] > 60).astype(np.uint8))
        n, lab = cv2.connectedComponents(fig)
        z = np.bincount(lab[A[k] > 230], minlength=n)
        z[0] = 0
        fig = cv2.dilate((lab == z.argmax()).astype(np.uint8), scheibe(9))
        w = cv2.GaussianBlur(fig.astype(np.float32), (0, 0), 2)[..., None]
        cv2.imwrite(f"{ziel}/{os.path.basename(f1[k])}", (w * im + (1 - w) * 150).astype(np.uint8))
else:
    for a, b in zip(f1, f2):
        A, N = cv2.imread(a, cv2.IMREAD_UNCHANGED), cv2.imread(b, cv2.IMREAD_UNCHANGED)
        neu = N[..., 3].astype(np.float32)
        alt = A[..., 3].astype(np.float32)
        g = np.maximum(alt, neu)
        x = np.arange(g.shape[1])
        g *= np.clip(np.minimum(x, g.shape[1] - 1 - x) / 14, 0, 1)  # am Bildrand abgeschnittene Hände laufen weich aus
        n, lab = cv2.connectedComponents((g > 60).astype(np.uint8))
        z = np.bincount(lab[alt > 230], minlength=n)
        z[0] = 0
        g *= cv2.dilate((lab == z.argmax()).astype(np.uint8), scheibe(7))
        rgb = np.where((alt >= neu)[..., None], A[..., :3], N[..., :3])
        # durch die unscharfen Arme scheinende Lichter (gelb, hellblau) übermalen – nur neben dem Rumpf
        b_, g_, r_ = (rgb[..., i].astype(int) for i in range(3))
        licht = ((r_ > 170) & (g_ > 125) & (b_ < g_ - 55)) | ((b_ > 125) & (b_ > r_ + 12))
        xs = np.nonzero(alt[int(g.shape[0] * 0.55)] > 128)[0]
        mitte = xs.mean() if len(xs) else g.shape[1] / 2
        yy, xx = np.mgrid[:g.shape[0], :g.shape[1]]
        licht &= (g > 20) & (abs(xx - mitte) > g.shape[1] * 0.17) & (yy < g.shape[0] * 0.62)
        licht = cv2.dilate(licht.astype(np.uint8), scheibe(7))
        haut = (g > 200) & (r_ > 110) & (r_ > b_ + 20) & (licht == 0)
        unklar = cv2.dilate(licht, scheibe(3)) & (1 - haut.astype(np.uint8))
        rgb = cv2.inpaint(rgb.astype(np.uint8), unklar, 7, cv2.INPAINT_TELEA)
        cv2.imwrite(f"{ziel}/{os.path.basename(a)}", np.dstack([rgb, g.astype(np.uint8)]))
print("fertig", len(f1))
