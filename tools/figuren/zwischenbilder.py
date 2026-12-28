"""Zwischenbilder für die Übungs-Schleifen des Foto-Trainers (16 → 32 Bilder/s), damit er flüssig vormacht.

Aufruf: python tools/figuren/zwischenbilder.py <renders-ordner> <ziel-ordner> [übung,übung]
RIFE (MIT-Lizenz, Gewichte + Netz aus ComfyUI: COMFY=D:/tools/ComfyUI) schätzt die Bewegung zwischen zwei Bildern auf
grauem Grund; dieselbe Verschiebung wird auf das vormultiplizierte RGBA-Bild angewandt, damit Kante und Farbe
zusammenpassen. Vorhandene Bilder bleiben unverändert (nur neu nummeriert), Ablaufdauer und Maße ebenso.

GLEICH=56: statt zu verdoppeln so viele Bilder mit gleich großer Bewegung von Bild zu Bild erzeugen (nur hin und
zurück, frisch gepackt). Gleicht Ruckeln der Vorlage aus; An- und Abfahren macht die App beim Abspielen.
"""
import glob
import json
import os
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import torch
from PIL import Image

GERAET = os.environ.get("GERAET", "cuda")  # GERAET=cpu, wenn die Grafikkarte belegt ist
quelle, ziel = sys.argv[1], sys.argv[2]
nur = sys.argv[3].split(",") if len(sys.argv) > 3 else None
sys.argv = sys.argv[:1]
COMFY = os.environ.get("COMFY", "D:/tools/ComfyUI")
sys.path.insert(0, COMFY)
from comfy_extras.nodes_frame_interpolation import FrameInterpolationModelLoader  # noqa: E402
import comfy.utils  # noqa: E402

gewichte = sorted(glob.glob(f"{COMFY}/models/frame_interpolation/*rife*.safetensors"))[-1]
netz = FrameInterpolationModelLoader._detect_and_load(comfy.utils.load_torch_file(gewichte, safe_load=True)).eval().float().to(GERAET)


def lade(pfad):
    a = np.asarray(Image.open(pfad).convert("RGBA")).astype(np.float32) / 255
    a = a.copy()
    a[..., :3] *= a[..., 3:]
    return torch.from_numpy(a).permute(2, 0, 1)[None].to(GERAET)


@torch.no_grad()
def mitte(a, b, t=0.5):
    h, w = a.shape[2:]
    rand = 32
    H, W = (-(-(h + 2 * rand) // 64) * 64, -(-(w + 2 * rand) // 64) * 64)
    pad = (rand, W - w - rand, rand, H - h - rand)
    a, b = (torch.nn.functional.pad(x, pad) for x in (a, b))
    fest = []
    warp = netz.warp

    # die letzten beiden Verschiebungen (Bild 0 und 1) und die Maske des Netzes auf RGBA anwenden
    def merken(img, flow):
        fest.append(flow)
        return warp(img, flow)

    netz.warp = merken
    masken = []
    haken = netz.blocks[-1].register_forward_hook(lambda _m, _i, o: masken.append(o[1]))
    netz(a[:, :3] + 0.5 * (1 - a[:, 3:]), b[:, :3] + 0.5 * (1 - b[:, 3:]), timestep=t)
    haken.remove()
    del netz.warp
    m = torch.sigmoid(masken[-1])
    out = torch.lerp(netz.warp(b, fest[-1]), netz.warp(a, fest[-2]), m)
    return out[:, :, rand:rand + h, rand:rand + w]


def speichere(a, pfad):
    al = a[..., 3:]
    rgb = np.where(al > 1 / 255, a[..., :3] / np.maximum(al, 1 / 255), 0)
    Image.fromarray((np.concatenate([rgb.clip(0, 1), al], -1) * 255 + 0.5).astype(np.uint8), "RGBA").save(pfad, "WEBP", quality=82, method=4)


def weg(bilder):
    """Zurückgelegter Weg bis zu jedem Bild: wie weit sich die schnellsten Körperteile bewegen (optischer Fluss)."""
    import cv2
    grau = [cv2.cvtColor((x[0, :3] + 0.5 * (1 - x[0, 3:])).permute(1, 2, 0).cpu().numpy(), cv2.COLOR_RGB2GRAY) for x in bilder]
    grau = [(g * 255).astype(np.uint8) for g in grau]
    s = [0.0]
    for a, b in zip(grau, grau[1:]):
        f = cv2.calcOpticalFlowFarneback(a, b, None, 0.5, 4, 25, 3, 5, 1.1, 0)
        s.append(s[-1] + float(np.percentile(np.linalg.norm(f, axis=2), 97)))
    return np.array(s)


schreiber = ThreadPoolExecutor(4)
for ordner in sorted(glob.glob(f"{quelle}/*/meta.json")):
    ordner = os.path.dirname(ordner)
    name = os.path.basename(ordner)
    meta = json.load(open(f"{ordner}/meta.json", encoding="utf8"))
    n = len(meta["frames"])
    if (nur and name not in nur) or meta.get("mode") == "hold" or n < 2:
        continue
    dauer = meta["cycle"] / (2 if meta["mode"] == "pingpong" else 1)
    if n / dauer > 20 and not os.environ.get("ERNEUT"):  # ERNEUT=1: noch einmal verdoppeln (kurze, langsam gespielte Bewegung)
        print(name, "hat schon Zwischenbilder")
        continue
    dst = f"{ziel}/{name}"
    os.makedirs(dst, exist_ok=True)
    pfade = [f"{ordner}/f_{f:02d}.webp" for f in meta["frames"]]
    bilder = [lade(p) for p in pfade]
    jobs = []
    if os.environ.get("GLEICH"):
        assert meta["mode"] == "pingpong", name
        zahl = int(os.environ["GLEICH"])
        s = weg(bilder)
        stellen = np.interp(np.linspace(0, s[-1], zahl), s, np.arange(n))
        for k, x in enumerate(stellen):
            i = min(n - 2, int(x))
            t = float(x - i)
            b = bilder[i] if t < 0.02 else bilder[i + 1] if t > 0.98 else mitte(bilder[i], bilder[i + 1], t)
            speichere(b[0].permute(1, 2, 0).clamp(0, 1).cpu().numpy(), f"{dst}/f_{k:02d}.webp")
        meta["frames"] = list(range(zahl))
        json.dump(meta, open(f"{dst}/meta.json", "w", encoding="utf8"))
        print(f"{name}: {n} -> {zahl} Bilder, gleichmäßig", flush=True)
        continue
    for i, p in enumerate(pfade):
        shutil.copyfile(p, f"{dst}/f_{2 * i:02d}.webp")
        if i + 1 < n or meta["mode"] == "loop":
            bild = mitte(bilder[i], bilder[(i + 1) % n])[0].permute(1, 2, 0).clamp(0, 1).cpu().numpy()
            jobs.append(schreiber.submit(speichere, bild, f"{dst}/f_{2 * i + 1:02d}.webp"))
    for j in jobs:
        j.result()
    meta["frames"] = list(range(2 * n if meta["mode"] == "loop" else 2 * n - 1))
    json.dump(meta, open(f"{dst}/meta.json", "w", encoding="utf8"))
    kb = sum(os.path.getsize(f) for f in glob.glob(f"{dst}/*")) // 1024
    print(f"{name}: {n} -> {len(meta['frames'])} Bilder, {kb} KB", flush=True)
