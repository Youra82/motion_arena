"""Video-Übung (freigestellte RGBA-Bilder aus Wan-Animate) als Schleife für die App packen.

Aufruf: python tools/figuren/pack_video_uebung.py <muster *.png> <ziel-ordner> [fps=16] [min_L=8] [max_L=40] [stand=alpha|pose|<px>] [bereich=von:bis:modus] [boden=median|max|pin|pin_glatt] [kipp=auto|bild|<grad>] [mitte=huelle]

1. Schleife suchen: Periode L und Start t0, bei denen sich die Silhouetten (Alpha) von Bild t0 und t0+L am wenigsten
   unterscheiden (über den ganzen Clip gemittelt für L, dann bester Start). Die App spielt t0..t0+L-1 im Kreis.
2. Maße wie pack_uebung.py: Fußlinie = Median der tiefsten Alpha-Zeile je Bild (boden=median; der Trainer darf nie über
   dem Boden schweben: mit max zog ein einzelner Fuß nach vorn – näher an der Kamera, also tiefer im Bild – die Linie nach
   unten und alle anderen Bilder hingen in der Luft; ein Fuß unter der Linie wirkt dagegen perspektivisch „weiter vorn“).
   boden=pin: jedes Bild so verschieben, dass sein tiefster Punkt auf der Linie steht (Quelle hüpft, Übung soll nicht),
   boden=pin_glatt: wie pin, aber nur nach unten und zeitlich geglättet (gleitendes Maximum, dann Mittel über 9 Bilder –
   das Mittel liegt so nie unter dem echten Abstand): kein Ruck, wenn Wan eine Phase (Burpee-Stütz) etwas höher setzt.
   boden=min: Linie am höchsten Auflagepunkt des Clips (Dehnung: Füße stehen fest, die Hand setzt zeitweise weiter vorn,
   also tiefer im Bild auf – die Füße bestimmen den Boden, sonst schweben sie ohne Hand am Boden),
   boden=max: tiefster Punkt überhaupt (echte Sprünge wie Hampelmann – Füße heben vom Boden ab).
   kipp=auto (Bodenübungen): Wan rendert Füße/Knie oft etwas „weiter hinten“, also höher als die Hände – sie schweben.
   Vorderes und hinteres Kontaktende (je äußere 40 %, tiefster Stand über den Clip = 90-%-Quantil) bestimmen einen
   Winkel; alle Bilder werden um das tiefere Ende gedreht, bis beide auf derselben Linie liegen. Fußmitte = Mitte zwischen den Füßen,
   Standhöhe = 20-%-Quantil der Figurhöhe (Bilder mit erhobenen Armen/Sprung zählen so kaum); bei liegenden Übungen
   (stand=pose) aus Körpersegmenten geschätzt (standhoehe_pose.py), weil die Figurhöhe dort nichts über die Größe sagt.
   Ring = wie weit sich die Beine (unteres Drittel) seitlich von der Fußmitte entfernen (+10 %, +3 % Standhöhe) → ringPx; die
   App legt den Leuchtring unter dem Trainer mindestens so groß an (Füße bleiben im Kreis).
   bereich: feste Bilder statt Schleifensuche, z. B. 48:76:pingpong (langsame Einzelwiederholung hin und zurück).
3. Gemeinsamer Zuschnitt, Standhöhe höchstens 760 px, WebP mit Transparenz, meta.json (mode loop, cycle = L/fps).
"""

import glob
import json
import os
import sys

import cv2
import numpy as np

# Schlüsselargumente (boden=…) vor den Positionsargumenten herausnehmen
kw = dict(a.split("=", 1) for a in sys.argv[3:] if a.startswith(("boden=", "kipp=", "mitte=")))
sys.argv = [a for a in sys.argv if not a.startswith(("boden=", "kipp=", "mitte="))]
boden = kw.get("boden", "median")
muster, dst = sys.argv[1], sys.argv[2]
fps = float(sys.argv[3]) if len(sys.argv) > 3 else 16.0
min_l = int(sys.argv[4]) if len(sys.argv) > 4 else 8
max_l = int(sys.argv[5]) if len(sys.argv) > 5 else 40
stand_mode = sys.argv[6] if len(sys.argv) > 6 else "alpha"
bereich = sys.argv[7] if len(sys.argv) > 7 else ""

files = sorted(glob.glob(muster))
imgs = [cv2.imread(f, cv2.IMREAD_UNCHANGED) for f in files]
if imgs[0].shape[2] != 4:
    raise SystemExit("Bilder brauchen Alpha (erst freistellen)")
n = len(imgs)
H, W = imgs[0].shape[:2]
small = np.stack([cv2.resize(im[:, :, 3], (W // 4, H // 4), interpolation=cv2.INTER_AREA) / 255.0 for im in imgs])

best = None
for L in range(min_l, min(max_l, n - 1) + 1):
    d = np.abs(small[:-L] - small[L:]).mean(axis=(1, 2))
    score = d.mean()
    if best is None or score < best[0] - 1e-4:
        best = (score, L, d)
_, L, d = best
# bester Start: Übergang t0+L-1 → t0 soll so glatt sein wie ein normaler Schritt
t0 = int(np.argmin(d[: n - L]))
loop = list(range(t0, t0 + L))
mode = "loop"
cycle = L / fps
print(f"Schleife: L={L} ({L / fps:.2f} s), Start {t0}, Abweichung {d[t0]:.4f} (Mittel {d.mean():.4f})")
if bereich:
    a_, b_, mode = bereich.split(":")
    loop = list(range(int(a_), int(b_) + 1))
    L = len(loop)
    # pingpong: hin und zurück = doppelte Laufzeit
    cycle = L / fps * (2 if mode == "pingpong" else 1)
    print(f"Fester Bereich {loop[0]}–{loop[-1]} ({mode}, {cycle:.2f} s)")

if kw.get("kipp"):
    u = np.zeros((H, W), bool)
    for i in loop:
        u |= imgs[i][:, :, 3] > 40
    cx = np.where(u.any(0))[0]
    xa, xb = int(cx.min()), int(cx.max())
    w4 = int((xb - xa) * 0.4)
    yl, yr = [], []
    for i in loop:
        a = imgs[i][:, :, 3] > 40
        rl, rr = np.where(a[:, xa:xa + w4].any(1))[0], np.where(a[:, xb - w4:xb + 1].any(1))[0]
        if len(rl) and len(rr):
            yl.append(rl.max()); yr.append(rr.max())
    yl, yr = float(np.percentile(yl, 90)), float(np.percentile(yr, 90))
    xl, xr = xa + w4 / 2, xb - w4 / 2
    if kw["kipp"] in ("auto", "bild"):
        winkel = float(np.degrees(np.arctan2(yr - yl, xr - xl)))
    else:
        winkel = float(kw["kipp"])
    # Drehpunkt = das tiefere Ende (bleibt auf dem Boden); positiver Winkel = gegen den Uhrzeiger im Bild
    piv = (xr, yr) if yr >= yl else (xl, yl)
    M = cv2.getRotationMatrix2D(piv, winkel, 1.0)
    for i in loop:
        imgs[i] = cv2.warpAffine(imgs[i], M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    print(f"Kippen: Kontakt links {yl:.0f} / rechts {yr:.0f} px -> {winkel:+.2f} Grad um {piv[0]:.0f},{piv[1]:.0f}")
    if kw["kipp"] == "bild":
        # zusätzlich je Bild: das andere Ende (Füße) so weit herunterdrehen, bis sein tiefster Punkt auf der Höhe des
        # Drehpunkt-Endes (Hände) liegt – nur nach unten, nie anheben (Bergsteiger: Quelle hüpft beim Beinwechsel)
        hand_rechts = piv[0] == xr
        wk = []
        for i in loop:
            a = imgs[i][:, :, 3] > 40
            w35 = int((xb - xa) * 0.35)
            hs = a[:, xb - w35:xb + 1] if hand_rechts else a[:, xa:xa + w35 + 1]
            fs = a[:, xa:xb - w35] if hand_rechts else a[:, xa + w35:xb + 1]
            rh, rf = np.where(hs.any(1))[0], np.where(fs.any(1))[0]
            if not len(rh) or not len(rf):
                wk.append(0.0); continue
            yh, yf = int(rh.max()), int(rf.max())
            xs_h = np.where(hs[yh])[0] + (xb - w35 if hand_rechts else xa)
            xs_f = np.where(fs[yf])[0] + (xa if hand_rechts else xa + w35)
            xh, xf = float(xs_h.mean()), float(xs_f.mean())
            if yf >= yh:
                wk.append(0.0); continue
            w_ = float(np.degrees(np.arctan2(yh - yf, abs(xh - xf)))) * (1 if hand_rechts else -1)
            wk.append(w_)
            M = cv2.getRotationMatrix2D((xh, yh), w_, 1.0)
            imgs[i] = cv2.warpAffine(imgs[i], M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
        print(f"Kippen je Bild: {min(wk):+.2f} … {max(wk):+.2f} Grad")
alpha =[imgs[i][:, :, 3] > 40 for i in loop]
bottoms, heights = [], []
for a in alpha:
    ys, xs = np.nonzero(a)
    bottoms.append(ys.max())
floor = int(max(bottoms)) if boden == "max" else int(np.percentile(bottoms, 4)) if boden == "min" else int(round(np.median(bottoms)))
if boden == "pin":
    for i, b in zip(loop, bottoms):
        dy = floor - int(b)
        if dy:
            im = np.zeros_like(imgs[i])
            if dy > 0:
                im[dy:] = imgs[i][:-dy]
            else:
                im[:dy] = imgs[i][-dy:]
            imgs[i] = im
    alpha = [imgs[i][:, :, 3] > 40 for i in loop]
if boden == "pin_glatt":
    from scipy.ndimage import maximum_filter1d, uniform_filter1d

    gap = np.maximum(0, floor - np.asarray(bottoms, float))
    rand = "wrap" if mode == "loop" else "nearest"
    glatt = uniform_filter1d(maximum_filter1d(gap, 9, mode=rand), 9, mode=rand)
    for i, dy in zip(loop, np.round(glatt).astype(int)):
        if dy > 0:
            im = np.zeros_like(imgs[i])
            im[dy:] = imgs[i][:-dy]
            imgs[i] = im
    print(f"Boden glatt: Verschiebung bis {glatt.max():.0f} px")
    alpha = [imgs[i][:, :, 3] > 40 for i in loop]
    bottoms = [int(np.nonzero(a)[0].max()) for a in alpha]
over = [(floor - b) for b in bottoms if b < floor]
print(f"Boden {boden}: Linie {floor}, über der Linie in {len(over)}/{len(bottoms)} Bildern"
      f"{f', max {max(over)} px' if over and boden != 'pin' else ''}")
for a in alpha:
    ys, xs = np.nonzero(a)
    heights.append(floor - ys.min())
stand_px = float(np.percentile(heights, 20))
if stand_mode.replace(".", "").isdigit():
    # fest vorgegeben (z. B. aus den Stehbildern eines Ausfallschritt-Clips gemessen)
    stand_px = float(stand_mode)
    print(f"Standhöhe fest: {stand_px:.0f} px")
elif stand_mode == "pose":
    sys.path.insert(0, os.path.dirname(__file__))
    from standhoehe_pose import standhoehe

    stand_px = standhoehe([files[i] for i in loop])
    print(f"Standhöhe aus Pose: {stand_px:.0f} px (Figurhöhe 20 %: {np.percentile(heights, 20):.0f} px)")
# Fußmitte = Mitte zwischen äußerstem linkem und rechtem Fußpixel (je Bild, Median); der Median aller Fußpixel
# rutscht bei Grätsche/Ausfallschritt zum Fuß mit mehr Bodenkontakt und bläht den Ring einseitig auf.
# Fußband 4 % der Standhöhe: ein Fuß auf der Spitze steht sonst über dem Band und fehlt.
band = max(12.0, 0.04 * stand_px)
if stand_mode == "pose":
    # liegend/stützend: Hände und Füße wechseln sich am Boden ab (Mountain Climber) – Mitte des ganzen unteren
    # Körperdrittels, sonst rutscht die Mitte zu den Händen und der Ring wird eine Körperlänge groß
    band = stand_px / 3
mids = []
for a in alpha:
    ys, xs = np.nonzero(a)
    low = xs[ys >= floor - band]
    if len(low):
        mids.append((low.min() + low.max()) / 2)
anchor_x = float(np.median(mids)) if mids else W / 2
if kw.get("mitte") == "huelle":
    # Burpee, Beinheben: Körper liegt nur zeitweise lang – Mitte der ganzen Hülle, sonst wird der Ring einseitig riesig
    # und der Trainer im Hochformat dadurch klein
    lows = [xs[ys >= floor - stand_px / 3] for ys, xs in map(np.nonzero, alpha)]
    lows = [x for x in lows if len(x)]
    anchor_x = float(np.percentile([x.min() for x in lows], 2) + np.percentile([x.max() for x in lows], 98)) / 2
# Ring: größte seitliche Entfernung der Beine (alles im unteren Drittel der Standhöhe über der Fußlinie, also auch
# ein gehobenes/schwingendes Bein und bei Bodenübungen der ganze liegende Körper) von der Fußmitte
reach = []
for a in alpha:
    ys, xs = np.nonzero(a)
    low = xs[ys >= floor - stand_px / 3]
    if len(low):
        reach.append(np.abs(low - anchor_x).max())
ring_px = float(np.percentile(reach, 98)) * 1.1 + 0.03 * stand_px

union = np.zeros((H, W), bool)
for i in loop:
    union |= imgs[i][:, :, 3] > 5
ys, xs = np.nonzero(union)
pad = 16
y0, y1 = max(0, ys.min() - pad), min(H, ys.max() + pad)
x0, x1 = max(0, xs.min() - pad), min(W, xs.max() + pad)
scale = min(1.0, 760 / stand_px)
size = [round((x1 - x0) * scale), round((y1 - y0) * scale)]
meta = {
    "frames": list(range(L)),
    "size": size,
    "feetY": round((floor - y0) * scale, 1),
    "standPx": round(stand_px * scale, 1),
    "anchorX": round((anchor_x - x0) * scale, 1),
    "mode": mode,
    "cycle": round(cycle, 3),
    "ringPx": round(ring_px * scale, 1),
    "source": "video",
}
os.makedirs(dst, exist_ok=True)
for old in glob.glob(os.path.join(dst, "f_*.webp")):
    os.remove(old)
total = 0
for k, i in enumerate(loop):
    crop = imgs[i][y0:y1, x0:x1]
    if scale < 1:
        crop = cv2.resize(crop, (size[0], size[1]), interpolation=cv2.INTER_AREA)
    out = os.path.join(dst, f"f_{k:02d}.webp")
    cv2.imwrite(out, crop, [cv2.IMWRITE_WEBP_QUALITY, 84])
    total += os.path.getsize(out)
json.dump(meta, open(os.path.join(dst, "meta.json"), "w"), indent=1)
print(dst, meta, f"{total / 1e6:.2f} MB")
