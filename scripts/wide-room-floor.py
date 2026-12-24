"""Breite Raumbilder mit fester, freier Standfläche (statt Lava, Wasser oder Möbeln im Vordergrund): Boden vormalen, mit
SDXL ausarbeiten. Aufruf: python scripts/wide-room-floor.py <Ordner live> <Zielordner> [Nummer …]"""
import sys
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import numpy as np
import torch
from diffusers import StableDiffusionXLImg2ImgPipeline
from PIL import Image

spec = spec_from_file_location("art", Path(__file__).with_name("portrait-room-art.py"))
art = module_from_spec(spec)
spec.loader.exec_module(art)
W, H = 1344, 704
# Bodenkante hinten, Farbe hinten, Farbe vorne, Beschreibung
ROOMS = {
    4: (0.70, (112, 114, 128), (62, 64, 78), "city rooftop terrace at night, glowing skyscraper skyline, deep blue evening sky, modern pergola with warm light strips, small lanterns along the wall, dry matte grey concrete terrace of large square paving slabs with joints filling the whole foreground, no furniture"),
    10: (0.70, (92, 118, 124), (48, 64, 72), "underwater ocean observatory, huge glass wall, fish swimming in blue water with sun rays, corals, plants, small lanterns along the glass, dry matte dark stone tile floor with visible joints filling the whole foreground, no furniture"),
    5: (0.64, (128, 120, 110), (62, 56, 52), "japanese zen studio, pink cherry blossom tree on the left, large opening to a lush garden with a waterfall, round glowing lamp on the right wall, wide empty flat dark stone tile floor filling the whole foreground, no furniture"),
    8: (0.62, (90, 66, 60), (40, 31, 33), "volcanic lava cave, glowing lava falls and a lava river in the background, dark basalt walls, wide empty flat solid dark basalt stone platform filling the whole foreground, warm red glow on the stone"),
    16: (0.66, (196, 182, 150), (140, 126, 102), "tall jungle waterfall falling into a small turquoise pool in the background, lush tropical plants left and right, sun rays, dry matte light sandstone terrace of large square paving slabs with joints filling the whole foreground"),
}
src_dir, out_dir = map(Path, sys.argv[1:3])
wanted = [int(x) for x in sys.argv[3:]] or list(ROOMS)
SOURCE = {10: "../ocean-deck"}
pipe = StableDiffusionXLImg2ImgPipeline.from_pretrained("stabilityai/stable-diffusion-xl-base-1.0", torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
pipe.enable_model_cpu_offload()
pipe.vae.enable_tiling()
pipe.set_progress_bar_config(disable=True)
for nr, (edge, far, near, prompt) in ((n, ROOMS[n]) for n in wanted):
    out = out_dir / f"{nr:02d}"
    out.mkdir(parents=True, exist_ok=True)
    img = np.asarray(Image.open(src_dir / f"{SOURCE.get(nr, f'{nr:02d}')}.webp").convert("RGB").resize((W, H), Image.LANCZOS), np.float32)
    y = np.linspace(0, 1, H)[:, None, None]
    t = np.clip((y - edge) / (1 - edge), 0, 1)
    floor = np.array(far, np.float32) * (1 - t) + np.array(near, np.float32) * t + np.random.default_rng(nr).normal(0, 7, (H, W, 1)).astype(np.float32)
    if nr in (4, 5, 10, 16):
        floor = art.platten(H, W, edge, far, near, nr)
    mix = np.clip((y - edge) / 0.03, 0, 1)
    base = Image.fromarray((img * (1 - mix) + floor * mix).clip(0, 255).astype(np.uint8))
    for s in (0.55, 0.68):
        for seed in (3, 4):
            pipe(prompt=f"{prompt}, {art.STYLE.replace('vertical ', '')}", negative_prompt=art.NEG, image=base, strength=s, guidance_scale=6.5, num_inference_steps=36,
                 generator=torch.Generator("cpu").manual_seed(seed)).images[0].save(out / f"q{int(s * 100)}_{seed}.png")
    print("Quer", nr, "fertig", flush=True)
