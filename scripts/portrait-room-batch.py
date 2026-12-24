"""Hochformat-Entwürfe für alle Räume (siehe portrait-room-art.py), Modell nur einmal geladen. Vorhandene Bilder bleiben.
Aufruf: python scripts/portrait-room-batch.py <Ordner concepts> <Zielordner> [Nummern …] [--seeds 1 2]"""
import sys
from argparse import ArgumentParser, Namespace
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import torch
from diffusers import StableDiffusionXLImg2ImgPipeline
from PIL import Image

spec = spec_from_file_location("art", Path(__file__).with_name("portrait-room-art.py"))
art = module_from_spec(spec)
spec.loader.exec_module(art)
WIDE = {1: "core-studio", 2: "mountain-arena", 10: "ocean-deck", 14: "neon-arena"}
FREE = "wide empty flat floor filling the whole foreground"
# links, breite, kante (Boden hinten), licht (quer, hoch), staerken, prompt
ROOMS = {
    1: (0.28, 0.56, 0.72, (0.3, 0.3), (0.5, 0.62), f"modern dark industrial fitness studio, concrete walls, warm orange LED light strips on the high ceiling, large black framed windows with forest view, {FREE}, polished concrete"),
    2: (0.10, 0.56, 0.79, (0.3, 0.28), (0.58, 0.68), f"high mountain training hall, huge floor to ceiling windows with snowy mountain peaks at dusk, warm orange light strips, {FREE}, polished reflecting floor"),
    3: (0.42, 0.55, 0.79, (0.57, 0.42), (0.6, 0.7), "tropical beach at sunset, tall palm trees reaching high into a pink and orange evening sky, sun low above the sea, wooden railing, wide empty flat wooden deck filling the whole foreground"),
    4: (0.30, 0.55, 0.76, (0.35, 0.33), (0.6, 0.7), "city rooftop terrace at night, glowing skyscraper skyline, deep blue evening sky, modern pergola with warm light strips, small lanterns along the wall, wide empty flat terrace floor filling the whole foreground, slightly wet reflections"),
    5: (0.14, 0.66, 0.72, (0.3, 0.3), (0.6, 0.7), "japanese zen studio, pink cherry blossom tree, large opening to a lush garden with a waterfall, round glowing lamp, high wooden ceiling, wide empty flat stone floor filling the whole foreground"),
    7: (0.35, 0.60, 0.77, (0.15, 0.17), (0.6, 0.7), "futuristic ice cave training hall, giant glowing blue ice crystals, glowing ring on the high icy ceiling, wide empty flat reflecting ice floor filling the whole foreground"),
    8: (0.20, 0.60, 0.72, (0.3, 0.3), (0.66, 0.78), "volcanic lava cave, glowing lava falls and rivers in the background, dark basalt walls reaching high, wide empty flat solid dark stone platform filling the whole foreground, warm red glow"),
    9: (0.20, 0.60, 0.82, (0.35, 0.33), (0.6, 0.7), "futuristic space station observation deck, huge tall window with planet earth and stars, white light strips, wide empty flat glossy metal floor filling the whole foreground"),
    10: (0.33, 0.60, 0.79, (0.25, 0.27), (0.58, 0.68), "underwater ocean observatory, huge glass wall, big whale and fish swimming high above in blue water with sun rays, corals, small lanterns, wide empty flat glossy floor filling the whole foreground"),
    11: (0.35, 0.52, 0.75, (0.3, 0.3), (0.58, 0.68), "urban warehouse gym, tall wall with colorful abstract graffiti, neon light tubes, high industrial windows, wide empty flat concrete floor filling the whole foreground"),
    12: (0.08, 0.62, 0.80, (0.3, 0.3), (0.58, 0.68), "cozy alpine wooden lodge, burning stone fireplace at the left wall, high timber roof, tall windows with snowy mountains, warm light, wide empty flat wooden floor filling the whole foreground"),
    13: (0.40, 0.55, 0.80, (0.56, 0.42), (0.6, 0.7), "desert terrace at sunset, golden dunes, low sun, linen canopy high above, wooden railing, lanterns, wide empty flat wooden deck filling the whole foreground"),
    14: (0.20, 0.60, 0.72, (0.3, 0.3), (0.58, 0.68), "cyberpunk neon hall, pink and cyan neon tubes on walls and high ceiling, symmetric perspective, wide empty flat glossy reflecting floor filling the whole foreground"),
    15: (0.20, 0.60, 0.72, (0.2, 0.2), (0.6, 0.7), "huge futuristic sports arena at night, large glowing golden ring under the high ceiling, floodlights, empty tribunes, wide empty flat glossy floor with glowing cyan circle line filling the whole foreground"),
    16: (0.15, 0.62, 0.72, (0.3, 0.3), (0.74, 0.84), "tall jungle waterfall falling into a turquoise pool in the background, lush tropical plants, sun rays from above, wide empty flat light stone platform filling the whole foreground, lantern"),
    17: (0.35, 0.55, 0.65, (0.45, 0.38), (0.6, 0.72), "snowy winter forest at sunrise, very tall snow covered fir trees, soft pink sky, low sun, wide empty flat packed snow clearing filling the whole foreground"),
    18: (0.20, 0.60, 0.72, (0.2, 0.2), (0.58, 0.68), "dark martial arts gym with metal cage fence, white and red light strips, spotlights on the high ceiling, hanging punching bags in the background, wide empty flat dark mat floor filling the whole foreground"),
    19: (0.02, 0.50, 0.75, (0.3, 0.3), (0.6, 0.7), "futuristic medical training lab, tall wall of glowing cyan holographic screens with charts, dark high ceiling with light strips, wide empty flat dark glossy floor with glowing cyan lines filling the whole foreground"),
    20: (0.32, 0.60, 0.80, (0.36, 0.33), (0.6, 0.7), "seaside wooden deck at golden sunset, sun above the calm ocean, wooden pillars and linen canopy high above, wooden railing, wide empty flat wooden deck filling the whole foreground"),
}

p = ArgumentParser(description=__doc__)
p.add_argument("quelle", type=Path)
p.add_argument("ziel", type=Path)
p.add_argument("nummern", type=int, nargs="*")
p.add_argument("--seeds", type=int, nargs="+", default=[1, 2])
a = p.parse_args()
pipe = StableDiffusionXLImg2ImgPipeline.from_pretrained("stabilityai/stable-diffusion-xl-base-1.0", torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
pipe.enable_model_cpu_offload()
pipe.vae.enable_tiling()
pipe.set_progress_bar_config(disable=True)
for nr in a.nummern or ROOMS:
    links, breite, kante, licht, staerken, prompt = ROOMS[nr]
    out = a.ziel / f"{nr:02d}"
    out.mkdir(parents=True, exist_ok=True)
    src = Image.open(a.quelle / (f"{WIDE[nr]}.webp" if nr in WIDE else f"live/{nr:02d}.webp")).convert("RGB")
    base = art.grundlage(src, Namespace(links=links, breite=breite, kante=kante, boden=0.58, licht=licht))
    base.save(out / "grundlage.png")
    for s in staerken:
        for seed in a.seeds:
            f = out / f"s{int(s * 100)}_{seed}.png"
            if f.exists():
                continue
            pipe(prompt=f"{prompt}, {art.STYLE}", negative_prompt=art.NEG, image=base, strength=s, guidance_scale=6.5, num_inference_steps=36,
                 generator=torch.Generator("cpu").manual_seed(seed)).images[0].save(f)
    print("Raum", nr, "fertig", flush=True)
