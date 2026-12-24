"""Ausgewählte Hochformat-Entwürfe verfeinern (SDXL, wenig Veränderung), schärfen (Real-ESRGAN) und als WebP ablegen.
Aufruf: python scripts/portrait-room-finish-batch.py <weights.pth> <Entwurfsordner> <Zielordner> 01=s50_2 02=s57_1 …"""
import subprocess
import sys
from pathlib import Path

import torch
from diffusers import StableDiffusionXLImg2ImgPipeline
from PIL import Image

import importlib.util

spec = importlib.util.spec_from_file_location("art", Path(__file__).with_name("portrait-room-art.py"))
art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)

weights, drafts, target = map(Path, sys.argv[1:4])
picks = dict(x.split("=") for x in sys.argv[4:])
TEXT = {}
src = Path(__file__).with_name("portrait-room-batch.py").read_text(encoding="utf8")
exec(src[src.index("FREE ="):src.index("# Räume, in denen")], TEXT)  # dieselben Beschreibungen wie bei den Entwürfen
pipe = StableDiffusionXLImg2ImgPipeline.from_pretrained("stabilityai/stable-diffusion-xl-base-1.0", torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
pipe.enable_model_cpu_offload()
pipe.vae.enable_tiling()
pipe.set_progress_bar_config(disable=True)
for nr, name in picks.items():
    im = Image.open(drafts / nr / f"{name}.png").convert("RGB").resize((1024, 2048), Image.LANCZOS)
    pipe(prompt=f"{TEXT['ROOMS'][int(nr)][5]}, photorealistic, ultra detailed, sharp focus", negative_prompt=art.NEG, image=im, strength=0.18 if nr == "01" else 0.3,
         guidance_scale=6, num_inference_steps=40, generator=torch.Generator("cpu").manual_seed(7)).images[0].save(drafts / nr / "fein.png")
    print("fein", nr, flush=True)
del pipe
torch.cuda.empty_cache()
for nr in picks:
    subprocess.run([sys.executable, str(Path(__file__).with_name("finish-portrait-room.py")), str(weights), str(drafts / nr / "fein.png"), str(target / f"{nr}.webp")], check=True)
