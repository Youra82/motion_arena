"""Ausgewähltes Hochformat-Raumbild schärfen (Real-ESRGAN) und als WebP ablegen.
Aufruf: python scripts/finish-portrait-room.py <realesr-general-x4v3.pth> <bild.png> <ziel.webp>"""
import sys
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torch.nn import functional as F

spec = spec_from_file_location("upscale", Path(__file__).with_name("upscale-room-art.py"))
upscale = module_from_spec(spec)
spec.loader.exec_module(upscale)

weights, source, target = map(Path, sys.argv[1:4])
ck = torch.load(weights, map_location="cpu", weights_only=True)
model = upscale.RoomUpsampler()
model.load_state_dict(ck.get("params_ema", ck.get("params")))
model.eval().cuda().half()
rgb = torch.from_numpy(np.array(Image.open(source).convert("RGB"))).permute(2, 0, 1)[None].cuda().half().div_(255)
with torch.inference_mode():
    big = model(F.pad(rgb, (10,) * 4, mode="reflect"))[0, :, 40:-40, 40:-40].float().clamp(0, 1)
im = Image.fromarray(big.permute(1, 2, 0).mul(255).round().byte().cpu().numpy())
# 1280 x 2560: mehr als jedes Handy im Training zeichnet
im = im.resize((1280, 2560), Image.LANCZOS)
target.parent.mkdir(parents=True, exist_ok=True)
im.save(target, quality=82, method=6)
print(target, im.size, target.stat().st_size // 1024, "kB")
