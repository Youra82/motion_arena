"""Übungs-Bildfolgen für die App packen: gemeinsamer Zuschnitt, WebP mit Transparenz, Begleitdatei.

Aufruf: python tools/figuren/pack_uebung.py <bild-ordner (f_NN.png)> <stand-bild squat_000.png> <ziel-ordner> <modus> <dauer_s>
meta.json wie bei der Kniebeuge (size, feetY, standPx, anchorX), dazu frames (Bildnummern), mode (loop/pingpong/hold)
und cycle (Dauer einer Schleife in s). Fußlinie, Fußmitte und Standhöhe stammen aus dem Stand-Bild desselben Trainers
(gleiche Kamera; breitere Übungsbilder sind nur seitlich erweitert) – so steht der Trainer in jeder Übung am selben
Bodenpunkt und in derselben Größe wie bei der Kniebeuge, auch wenn er liegt.
"""

import glob
import json
import os
import sys

import cv2
import numpy as np

src, ref_path, dst, mode, cycle = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], float(sys.argv[5])
files = sorted(glob.glob(os.path.join(src, "f_*.png")))
imgs = [cv2.imread(f, cv2.IMREAD_UNCHANGED) for f in files]
ref = cv2.imread(ref_path, cv2.IMREAD_UNCHANGED)
H, W = imgs[0].shape[:2]
if ref.shape[0] != H:
    raise SystemExit(f"Stand-Bild hat andere Höhe ({ref.shape[0]} statt {H})")
shift = (W - ref.shape[1]) / 2  # gleiche Kamera, nur breiter: Bildmitte bleibt
stand = ref[:, :, 3] > 40
sy, sx = np.nonzero(stand)
feet_rows = sy >= sy.max() - 12
feet_y = float(sy.max())
stand_px = float(sy.max() - sy.min())
anchor_x = float(np.median(sx[feet_rows])) + shift

union = np.zeros((H, W), bool)
for im in imgs:
    union |= im[:, :, 3] > 5
ys, xs = np.nonzero(union)
pad = 16
y0, y1 = max(0, ys.min() - pad), min(H, ys.max() + pad)
x0, x1 = max(0, xs.min() - pad), min(W, xs.max() + pad)
scale = min(1.0, 760 / stand_px)
size = [round((x1 - x0) * scale), round((y1 - y0) * scale)]
meta = {
    "frames": list(range(len(files))),
    "size": size,
    "feetY": round((feet_y - y0) * scale, 1),
    "standPx": round(stand_px * scale, 1),
    "anchorX": round((anchor_x - x0) * scale, 1),
    "mode": mode,
    "cycle": cycle,
}
os.makedirs(dst, exist_ok=True)
for old in glob.glob(os.path.join(dst, "f_*.webp")):
    os.remove(old)
total = 0
for i, im in enumerate(imgs):
    crop = im[y0:y1, x0:x1]
    if scale < 1:
        crop = cv2.resize(crop, (size[0], size[1]), interpolation=cv2.INTER_AREA)
    out = os.path.join(dst, f"f_{i:02d}.webp")
    cv2.imwrite(out, crop, [cv2.IMWRITE_WEBP_QUALITY, 84])
    total += os.path.getsize(out)
json.dump(meta, open(os.path.join(dst, "meta.json"), "w"), indent=1)
print(dst, meta, f"{total / 1e6:.2f} MB")
