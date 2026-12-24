"""Hochformat-Raumbild größer und feiner ausarbeiten (SDXL, wenig Veränderung).
Aufruf: python scripts/refine-portrait-room.py <bild.png> <ziel.png> "<prompt>" """
import sys

import torch
from diffusers import StableDiffusionXLImg2ImgPipeline
from PIL import Image

src, dst, prompt = sys.argv[1:4]
im = Image.open(src).convert("RGB").resize((1024, 2048), Image.LANCZOS)
pipe = StableDiffusionXLImg2ImgPipeline.from_pretrained("stabilityai/stable-diffusion-xl-base-1.0", torch_dtype=torch.float16, variant="fp16", use_safetensors=True)
pipe.enable_model_cpu_offload()
pipe.vae.enable_tiling()
out = pipe(prompt=f"{prompt}, photorealistic, ultra detailed, sharp focus, crisp leaves, fine wood grain", negative_prompt="people, blurry, painting, cartoon, text", image=im,
           strength=0.32, guidance_scale=6, num_inference_steps=40, generator=torch.Generator("cpu").manual_seed(7)).images[0]
out.save(dst)
