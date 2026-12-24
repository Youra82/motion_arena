"""Raumbilder im Hochformat (Handy hochkant): Der Ausschnitt des Querbilds wird nach oben und unten grob verlängert und
mit SDXL zu einem durchgehenden Bild ausgearbeitet – derselbe Ort, nur hochkant.

Aufruf: python scripts/portrait-room-art.py <Querbild> <Zielordner> --links 0 --breite 0.68 --kante 0.74 --prompt "..."
  --kante  Höhe im Querbild (0–1), an der der Boden hinten beginnt; sie landet im Hochbild auf --boden
"""

from argparse import ArgumentParser
from pathlib import Path

import numpy as np
import torch
from diffusers import StableDiffusionXLImg2ImgPipeline
from PIL import Image

W, H = 768, 1536
STYLE = "photorealistic, ultra detailed, sharp focus, cinematic light, depth, wide angle vertical photograph, empty scene"
NEG = "people, person, human, animal, text, watermark, logo, blurry, low quality, painting, cartoon, frame, border, split image, collage, duplicate horizon"


def grundlage(src: Image.Image, a) -> Image.Image:
    """Ausschnitt ohne Naht aufs Hochformat ziehen: oben (Kronen, Himmel, Decke) und unten (Boden) stärker als in der Mitte."""
    x0 = round(a.links * src.width)
    crop = np.asarray(src.crop((x0, 0, x0 + round(a.breite * src.width), src.height)).resize((W, src.height), Image.LANCZOS), np.float32)
    # Hochbild-Höhe -> Höhe im Querbild
    y = np.interp(np.linspace(0, 1, H), [0, a.licht[1], a.boden, 1], [0, a.licht[0], a.kante, 0.98])
    k = np.ones(81) / 81
    y = np.convolve(np.pad(y, 40, mode="edge"), k, mode="valid") * (src.height - 1)
    lo = np.floor(y).astype(int)
    hi = np.minimum(lo + 1, src.height - 1)
    t = (y - lo)[:, None, None]
    return Image.fromarray((crop[lo] * (1 - t) + crop[hi] * t).round().astype(np.uint8))


def platten(h: int, w: int, kante: float, hinten, vorne, seed: int) -> np.ndarray:
    """Trockener Plattenboden mit Fugen, perspektivisch zum Horizont (Vorlage für klar erkennbaren Steinboden)."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.maximum(yy - (kante - 0.11) * h, 1)
    u = (xx - w / 2) / d * 1.5
    v = 0.42 * h / d * 1.5
    rng = np.random.default_rng(seed)
    tone = rng.uniform(0.86, 1.1, (400, 400))[np.clip(np.floor(v).astype(int), 0, 399), np.clip(np.floor(u).astype(int) + 200, 0, 399)]
    fuge = (np.abs(u - np.round(u)) * d / 1.5 < 0.0035 * h) | (np.abs(v - np.round(v)) * d * d / (0.42 * h * 1.5) < 0.0022 * h)
    t = np.clip((yy / h - kante) / (1 - kante), 0, 1)[..., None]
    farbe = np.array(hinten, np.float32) * (1 - t) + np.array(vorne, np.float32) * t
    return (farbe + rng.normal(0, 4, (h, w, 1)).astype(np.float32)) * (tone * np.where(fuge, 0.6, 1))[..., None]


def main():
    p = ArgumentParser(description=__doc__)
    p.add_argument("quelle", type=Path)
    p.add_argument("ziel", type=Path)
    p.add_argument("--links", type=float, default=0.16)
    p.add_argument("--breite", type=float, default=0.68)
    p.add_argument("--kante", type=float, default=0.74)
    p.add_argument("--boden", type=float, default=0.58)
    p.add_argument("--licht", type=float, nargs=2, default=[0.25, 0.27], help="Höhe der Lichtquelle im Querbild und im Hochbild")
    p.add_argument("--prompt", required=True)
    p.add_argument("--staerke", type=float, nargs="+", default=[0.6, 0.75])
    p.add_argument("--seeds", type=int, nargs="+", default=[1, 2])
    a = p.parse_args()
    a.ziel.mkdir(parents=True, exist_ok=True)
    base = grundlage(Image.open(a.quelle).convert("RGB"), a)
    base.save(a.ziel / "grundlage.png")
    pipe = StableDiffusionXLImg2ImgPipeline.from_pretrained("stabilityai/stable-diffusion-xl-base-1.0", torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
    pipe.enable_model_cpu_offload()
    pipe.vae.enable_tiling()
    for s in a.staerke:
        for seed in a.seeds:
            g = torch.Generator("cpu").manual_seed(seed)
            im = pipe(prompt=f"{a.prompt}, {STYLE}", negative_prompt=NEG, image=base, strength=s, guidance_scale=6.5, num_inference_steps=36, generator=g).images[0]
            if np.array(im).mean() < 2:
                raise SystemExit("Bild ist schwarz (VAE-Überlauf)")
            im.save(a.ziel / f"s{int(s * 100)}_{seed}.png")
            print("fertig", s, seed, flush=True)


if __name__ == "__main__":
    main()
