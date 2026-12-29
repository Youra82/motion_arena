"""Weg Stand → Ausgangslage (Wan-Animate nach Skelettfolge, freigestellt) für die App packen.

Aufruf: python tools/figuren/pack_weg.py übung,übung [faktor=1.5]   („-“ statt Übungen: nur die Aufstellung neu rechnen)
Quellen (COMFY=D:/tools/ComfyUI): input/ue_<übung>/meta.json (Maßstab), output/frei/ue_<übung>/*.png (RGBA, 16 Bilder/s)
Ziel: arena/renders/lukas/auf/<übung>/ (f_NN.webp + meta.json, mode once, place = Maße der Übung).
- Anfang und Ende gleiten (RIFE) in das Standbild (erstes Bild vom Raupengang) bzw. das erste Bild der Übung:
  gleiche Haltung, so gibt es an den Nahtstellen keinen sichtbaren Wechsel.
- Boden: Kontaktlinie am Anfang und Ende wie bei Standbild und Übung, dazwischen gleitend (nie schwebend).
- RIFE erzeugt Zwischenbilder (faktor-mal so viele), abgespielt wird 1,2-mal so schnell wie gerendert.
"""
import glob
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

os.environ.setdefault("GERAET", "cuda")
namen = [n for n in sys.argv[1].split(",") if n != "-"]
faktor = float(sys.argv[2]) if len(sys.argv) > 2 else 1.5
sys.argv = ["zwischenbilder.py", "-", "-", ""]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import zwischenbilder as zb  # noqa: E402

COMFY = os.environ.get("COMFY", "D:/tools/ComfyUI")
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/mobile-web/public/arena/renders/lukas")
TEMPO = 1.2 * 16
NAHT = 7  # Ende: die Skelettfolge hält dort schon still
NAHT_STAND = 3


def rgba(pfad):
    a = cv2.imread(pfad, cv2.IMREAD_UNCHANGED)[..., [2, 1, 0, 3]].astype(np.float32) / 255
    a[..., :3] *= a[..., 3:]
    return a


def einpassen(bild, m, ziel, wh):
    """Bild (Maße m) auf den Maßstab und die Bodenlinie des Wegs (Maße ziel) bringen."""
    s = ziel["standPx"] / m["standPx"]
    M = np.float32([[s, 0, ziel["anchorX"] - m["anchorX"] * s], [0, s, ziel["feetY"] - m["feetY"] * s]])
    return cv2.warpAffine(bild, M, wh, flags=cv2.INTER_AREA if s < 0.6 else cv2.INTER_LINEAR)


def unten(a):
    r = np.where((a[..., 3] > 0.3).sum(1) > 2)[0]
    return int(r.max())


def mitte_x(a, u):
    """Waagerechte Mitte der Auflage (unterste 8 % Standhöhe)."""
    x = np.where((a[max(0, u - 40):u + 1, :, 3] > 0.3).any(0))[0]
    return (x.min() + x.max()) / 2


def zwischen(a, b, u):
    """Bild zwischen zwei fast gleichen Haltungen: RIFE verschiebt die Umrisse, statt beide durchscheinend zu zeigen."""
    if u < 0.02 or u > 0.98:
        return a if u < 0.5 else b
    t = [zb.torch.from_numpy(np.ascontiguousarray(x)).float().permute(2, 0, 1)[None].to(zb.GERAET) for x in (a, b)]
    return zb.mitte(*t, u)[0].permute(1, 2, 0).cpu().numpy()


def packen(n):
    z = json.load(open(f"{COMFY}/input/ue_{n}/meta.json"))
    bilder = [rgba(f) for f in sorted(glob.glob(f"{COMFY}/output/frei/ue_{n}/*.png"))]
    h, w = bilder[0].shape[:2]
    ex = json.load(open(f"{R}/{n}/meta.json"))
    ende = einpassen(rgba(f"{R}/{n}/f_00.webp"), ex, z, (w, h))
    st = json.load(open(f"{R}/inchworm/meta.json"))
    stand = einpassen(rgba(f"{R}/inchworm/f_00.webp"), st, z, (w, h))
    stand = np.roll(stand, int(round(mitte_x(bilder[0], unten(bilder[0])) - mitte_x(stand, unten(stand)))), 1)
    # Boden ausgleichen: Versatz am Anfang/Ende messen, dazwischen linear
    da, de = unten(stand) - unten(bilder[0]), unten(ende) - unten(bilder[-1])
    k = len(bilder) - 1
    bilder = [cv2.warpAffine(b, np.float32([[1, 0, 0], [0, 1, da + (de - da) * i / k]]), (w, h)) for i, b in enumerate(bilder)]
    # Anfang: im Stillstand vom Standbild hineingleiten (fast gleiche Haltung) und erst dann losgehen, sonst sieht man ihn kurz doppelt
    # (`links`: Übung schaut nach links, dann steht er spiegelbildlich da und beginnt mit seinem eigenen ersten Bild)
    vorn = [] if z.get("links") else [zwischen(stand, bilder[0], i / NAHT_STAND) for i in range(NAHT_STAND)]
    for i in range(NAHT):
        u = 1 - (i / NAHT) ** 1.2
        bilder[k - i] = zwischen(bilder[k - i], ende, u)
    bilder = vorn + bilder
    k = len(bilder) - 1
    t = [zb.torch.from_numpy(b).permute(2, 0, 1)[None].to(zb.GERAET) for b in bilder]
    N = int(round(k * faktor))
    out = []
    for i in range(N + 1):
        q = i * k / N
        j = min(int(q), k - 1)
        r = q - j
        out.append(t[j] if r < 0.02 else t[j + 1] if r > 0.98 else zb.mitte(t[j], t[j + 1], r))
    out = [x[0].permute(1, 2, 0).cpu().numpy() for x in out]
    a = np.max([o[..., 3] for o in out], 0) > 0.05
    ys, xs = np.where(a)
    x0, x1, y0, y1 = max(0, xs.min() - 4), min(w, xs.max() + 5), max(0, ys.min() - 4), min(h, ys.max() + 5)
    ziel = f"{R}/auf/{n}"
    os.makedirs(ziel, exist_ok=True)
    for f in glob.glob(ziel + "/*"):
        os.remove(f)
    for i, o in enumerate(out):
        zb.speichere(o[y0:y1, x0:x1], f"{ziel}/f_{i:02d}.webp")
    meta = dict(frames=list(range(len(out))), size=[int(x1 - x0), int(y1 - y0)], feetY=round(float(z["feetY"] - y0), 1), standPx=round(float(z["standPx"]), 1),
                anchorX=round(float(z["anchorX"] - x0), 1), mode="once", cycle=round(k / TEMPO, 3), source="video")
    json.dump(meta, open(ziel + "/meta.json", "w"))
    kb = sum(os.path.getsize(f) for f in glob.glob(ziel + "/*")) // 1024
    abw = np.abs(bilder[k - NAHT] - ende)[..., 3].mean() / max(1e-6, ende[..., 3].mean())
    print(f"{n}: {k + 1} -> {len(out)} Bilder, {meta['cycle']} s, {meta['size']}, Boden {da:+d}/{de:+d}, Naht {abw:.2f}, {kb} KB", flush=True)


def plaetze():
    """Übung und ihr Weg bekommen dieselbe Aufstellung (`place` = Hülle von beiden): So steht er auch vor und nach dem
    Satz ganz im Bild und rückt beim Übergang nicht zur Seite. `standX` = wo er im Stand steht (Körperhöhen neben der
    Fußmitte der Übung) – dort liegt dann der Leuchtring."""
    for f in sorted(glob.glob(f"{R}/auf/*/meta.json")):
        n = os.path.basename(os.path.dirname(f))
        weg, ex = json.load(open(f)), json.load(open(f"{R}/{n}/meta.json"))
        a = rgba(f"{R}/auf/{n}/f_00.webp")
        weg["standX"] = round(float((mitte_x(a, unten(a)) - weg["anchorX"]) / weg["standPx"]), 3)
        s = ex["standPx"]
        rand = 0.3  # Leuchtring im Stand (RING_MIN + Schein)
        li = max(rand - weg["standX"], *(m["anchorX"] / m["standPx"] for m in (weg, ex))) * s
        re_ = max(rand + weg["standX"], *((m["size"][0] - m["anchorX"]) / m["standPx"] for m in (weg, ex))) * s
        place = dict(size=[round(li + re_, 1), ex["size"][1]], feetY=ex["feetY"], standPx=s, anchorX=round(li, 1))
        if "ringPx" in ex:
            place["ringPx"] = ex["ringPx"]
        weg["place"] = ex["place"] = place
        json.dump(weg, open(f, "w"))
        json.dump(ex, open(f"{R}/{n}/meta.json", "w"))
        print(f"{n}: Breite {(li + re_) / s:.2f} Körperhöhen, Stand {weg['standX']:+.2f}")


for n in namen:
    if n:
        packen(n)
if not os.environ.get("NUR_PACKEN"):  # mehrere Läufe gleichzeitig: Aufstellung zum Schluss einmal mit „-“
    plaetze()
