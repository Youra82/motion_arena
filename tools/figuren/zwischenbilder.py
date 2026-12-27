"""Zwischenbilder für die Übungs-Schleifen des Foto-Trainers (16 → 32 Bilder/s), damit er flüssig vormacht.

Aufruf: python tools/figuren/zwischenbilder.py <renders-ordner> <ziel-ordner> [übung,übung]
RIFE (MIT-Lizenz, Gewichte + Netz aus ComfyUI: COMFY=D:/tools/ComfyUI) schätzt die Bewegung zwischen zwei Bildern auf
grauem Grund; dieselbe Verschiebung wird auf das vormultiplizierte RGBA-Bild angewandt, damit Kante und Farbe
zusammenpassen. Vorhandene Bilder bleiben unverändert (nur neu nummeriert), Ablaufdauer und Maße ebenso.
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
def mitte(a, b):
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
    netz(a[:, :3] + 0.5 * (1 - a[:, 3:]), b[:, :3] + 0.5 * (1 - b[:, 3:]), timestep=0.5)
    haken.remove()
    del netz.warp
    m = torch.sigmoid(masken[-1])
    out = torch.lerp(netz.warp(b, fest[-1]), netz.warp(a, fest[-2]), m)
    return out[:, :, rand:rand + h, rand:rand + w]


def speichere(a, pfad):
    al = a[..., 3:]
    rgb = np.where(al > 1 / 255, a[..., :3] / np.maximum(al, 1 / 255), 0)
    Image.fromarray((np.concatenate([rgb.clip(0, 1), al], -1) * 255 + 0.5).astype(np.uint8), "RGBA").save(pfad, "WEBP", quality=82, method=4)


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
