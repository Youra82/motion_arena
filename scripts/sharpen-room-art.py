"""Raumbilder für die Arena verdoppeln (Real-ESRGAN general-x4v3 → auf 2x verkleinert), damit sie im Hochformat scharf bleiben.

Aufruf: python scripts/sharpen-room-art.py <realesr-general-x4v3.pth> <Quellordner concepts> <Zielordner concepts>
Quelle = Originale (nicht bereits verdoppelte Bilder), sonst wird doppelt vergrößert.
"""

from argparse import ArgumentParser
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torch.nn import functional as F

spec = spec_from_file_location("upscale", Path(__file__).with_name("upscale-room-art.py"))
upscale = module_from_spec(spec)
spec.loader.exec_module(upscale)

WIDE = ("core-studio", "mountain-arena", "ocean-deck", "neon-arena")
MAX_SOURCE_WIDTH = 1700


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("weights", type=Path)
    parser.add_argument("source", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    checkpoint = torch.load(args.weights, map_location="cpu", weights_only=True)
    model = upscale.RoomUpsampler()
    model.load_state_dict(checkpoint.get("params_ema", checkpoint.get("params")))
    model.eval().cuda().half()
    files = [Path(f"{n}.webp") for n in WIDE] + [Path("live") / p.name for p in sorted((args.source / "live").glob("*.webp"))]
    pad = 10
    with torch.inference_mode():
        for name in files:
            image = Image.open(args.source / name).convert("RGB")
            if image.width > MAX_SOURCE_WIDTH:
                raise SystemExit(f"{name}: {image.width} px breit – schon verdoppelt?")
            rgb = torch.from_numpy(np.array(image)).permute(2, 0, 1)[None].cuda().half().div_(255)
            big = model(F.pad(rgb, (pad,) * 4, mode="reflect"))[0, :, pad * 4 : -pad * 4, pad * 4 : -pad * 4]
            half = F.avg_pool2d(big.float()[None], 2)[0]
            pixels = half.clamp(0, 1).permute(1, 2, 0).mul(255).round().byte().cpu().numpy()
            (args.target / name).parent.mkdir(parents=True, exist_ok=True)
            Image.fromarray(pixels).save(args.target / name, quality=82, method=6)
            print(name, image.size, "->", pixels.shape[1::-1], flush=True)


if __name__ == "__main__":
    main()
