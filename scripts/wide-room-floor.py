"""Breite Raumbilder fotoecht und mit fester, freier Standfläche (statt Lava, Wasser oder Möbeln im Vordergrund): Boden vormalen, mit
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
    12: (0.72, (150, 98, 60), (92, 56, 36), "cozy alpine wooden lodge, burning stone fireplace at the left wall, timber roof with warm light, huge panoramic windows with snowy mountains at dusk, wide empty flat wooden plank floor filling the whole foreground, no furniture"),
    19: (0.70, (52, 92, 108), (22, 34, 42), "futuristic medical training lab, walls of glowing cyan holographic screens with charts, dark ceiling with light strips, wide empty flat dark matte tile floor filling the whole foreground"),
    18: (0.74, (92, 94, 104), (38, 38, 44), "dark martial arts gym with metal cage fence, white and red light strips, spotlights on the ceiling, hanging punching bags in the background, wide empty flat dark mat floor filling the whole foreground"),
    9: (None, None, None, "futuristic space station observation deck, huge window with planet earth and stars, white light strips, wide empty flat metal floor filling the whole foreground"),
    11: (None, None, None, "urban warehouse gym, wall with colorful abstract graffiti, neon light tubes, industrial windows, wide empty flat concrete floor filling the whole foreground"),
    7: (0.74, (150, 200, 230), (45, 88, 140), "futuristic ice cave training hall, giant glowing blue ice crystals, glowing ring on the icy ceiling, wide empty flat solid ice floor filling the whole foreground"),
    6: (None, None, None, "sunlit green forest, tall trees, sun rays through the leaves, wooden railing, wide empty flat wooden deck filling the whole foreground"),
    13: (None, None, None, "desert terrace at sunset, golden dunes, low sun, linen canopy above, wooden railing, lanterns, wide empty flat wooden deck filling the whole foreground"),
    20: (None, None, None, "seaside wooden deck at golden sunset, sun above the calm ocean, wooden pillars and linen canopy above, wooden railing, wide empty flat wooden deck filling the whole foreground"),
    3: (None, None, None, "tropical beach at sunset, tall palm trees, pink and orange evening sky, sun low above the sea, wooden railing, wide empty flat wooden deck filling the whole foreground"),
    15: (None, None, None, "huge futuristic sports arena at night, large glowing golden ring under the ceiling, floodlights, empty tribunes, wide empty flat floor with glowing circle line filling the whole foreground"),
    17: (0.72, (214, 224, 240), (150, 172, 208), "snowy winter forest at sunrise, tall snow covered fir trees, soft pink sky, low sun, wide empty flat packed snow clearing filling the whole foreground"),
}
src_dir, out_dir = map(Path, sys.argv[1:3])
wanted = [int(x) for x in sys.argv[3:]] or list(ROOMS)
STRENGTHS, SEEDS = (0.5, 0.6), (3,)
SOURCE = {10: "../ocean-deck"}
pipe = StableDiffusionXLImg2ImgPipeline.from_pretrained("stabilityai/stable-diffusion-xl-base-1.0", torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
pipe.enable_model_cpu_offload()
pipe.vae.enable_tiling()
pipe.set_progress_bar_config(disable=True)
for nr, (edge, far, near, prompt) in ((n, ROOMS[n]) for n in wanted):
    out = out_dir / f"{nr:02d}"
    out.mkdir(parents=True, exist_ok=True)
    img = np.asarray(Image.open(src_dir / f"{SOURCE.get(nr, f'{nr:02d}')}.webp").convert("RGB").resize((W, H), Image.LANCZOS), np.float32)
    if nr == 19:  # leuchtende Figur entfernen – sie wirkt wie ein zweites Hologramm neben der trainierenden Person
        x0, x1 = int(0.52 * W), int(0.76 * W)
        k = np.linspace(0, 1, x1 - x0)[None, :, None]
        img[:, x0:x1] = img[:, x0 - 6:x0].mean(1, keepdims=True) * (1 - k) + img[:, x1:x1 + 6].mean(1, keepdims=True) * k
    y = np.linspace(0, 1, H)[:, None, None]
    if edge is None:  # Boden ist schon frei: nur fotoecht ausarbeiten
        edge, far, near = 2.0, (0, 0, 0), (0, 0, 0)
    t = np.clip((y - edge) / (1 - edge), 0, 1)
    floor = np.array(far, np.float32) * (1 - t) + np.array(near, np.float32) * t + np.random.default_rng(nr).normal(0, 7, (H, W, 1)).astype(np.float32)
    if nr in (4, 5, 10, 16):
        floor = art.platten(H, W, edge, far, near, nr)
    if nr == 12:  # Holzdielen zum Fluchtpunkt
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        d = np.maximum(yy - 0.6 * H, 1)
        u = (xx - W / 2) / d * 2.2
        tone = np.random.default_rng(nr).uniform(0.82, 1.14, 4001)[np.clip(np.floor(u).astype(int) + 2000, 0, 4000)]
        floor = floor * (tone * np.where(np.abs(u - np.round(u)) * d / 2.2 < 1.4, 0.55, 1))[..., None]
    mix = np.clip((y - edge) / 0.03, 0, 1)
    base = Image.fromarray((img * (1 - mix) + floor * mix).clip(0, 255).astype(np.uint8))
    for s in STRENGTHS:
        for seed in SEEDS:
            f = out / f"q{int(s * 100)}_{seed}.png"
            if f.exists():
                continue
            pipe(prompt=f"{prompt}, {art.STYLE.replace('vertical ', '')}", negative_prompt=art.NEG, image=base, strength=s, guidance_scale=6.5, num_inference_steps=36,
                 generator=torch.Generator("cpu").manual_seed(seed)).images[0].save(f)
    print("Quer", nr, "fertig", flush=True)
