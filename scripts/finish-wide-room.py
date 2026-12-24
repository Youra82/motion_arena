"""Breites Raumbild schärfen (Real-ESRGAN) und samt Vorschaubild ablegen.
Aufruf: python scripts/finish-wide-room.py <weights.pth> <bild.png> <Ordner concepts> <Nummer>"""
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
weights, source, concepts, nr = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4]
ck = torch.load(weights, map_location="cpu", weights_only=True)
model = upscale.RoomUpsampler()
model.load_state_dict(ck.get("params_ema", ck.get("params")))
model.eval().cuda().half()
rgb = torch.from_numpy(np.array(Image.open(source).convert("RGB"))).permute(2, 0, 1)[None].cuda().half().div_(255)
with torch.inference_mode():
    big = model(F.pad(rgb, (10,) * 4, mode="reflect"))[0, :, 40:-40, 40:-40].float().clamp(0, 1)
im = Image.fromarray(big.permute(1, 2, 0).mul(255).round().byte().cpu().numpy())
im.resize((2304, 1208), Image.LANCZOS).save(concepts / ("ocean-deck.webp" if nr == "10" else f"live/{nr}.webp"), quality=82, method=6)
thumb = concepts / "rooms" / f"{nr}.webp"
im.resize(Image.open(thumb).size, Image.LANCZOS).save(thumb, quality=88, method=6)
print("breit", nr, flush=True)
