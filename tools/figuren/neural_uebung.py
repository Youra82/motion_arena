"""Neuronales Rendern der Übungs-Bildfolgen (wie neural_trainer.py, aber je Übung mit eigenem Ausschnitt und Text).

Aufruf (venv mit torch+diffusers): python tools/figuren/neural_uebung.py <render-ordner> <porträt.png> <ziel-ordner>
                                    "<beschreibung>" <ids|alle> [stärke]
<render-ordner>/<id>/f_NN.png (Cycles, transparent) → <ziel-ordner>/<id>/f_NN.png. Ausschnitt: gemeinsame Hülle aller
Bilder einer Übung (gleich für alle Bilder → ruhige Folge), auf die passende SDXL-Größe gebracht; gleicher Startwert für
alle Bilder. Umriss und Transparenz kommen aus dem Render. Fertige Bilder werden übersprungen (fortsetzbar).
"""

import glob
import json
import os
import sys
import time

import cv2
import numpy as np
import torch
from diffusers import StableDiffusionXLImg2ImgPipeline
from diffusers.pipelines.stable_diffusion_xl.pipeline_stable_diffusion_xl_img2img import retrieve_timesteps
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# SDXL-Größen (≈1 MP) – die zum Ausschnitt passende wird gewählt
BUCKETS = [(640, 1536), (768, 1344), (832, 1216), (896, 1152), (1024, 1024), (1152, 896), (1216, 832),
           (1344, 768), (1536, 640)]

TEXTE = None


def texts():
    global TEXTE
    if TEXTE is None:
        TEXTE = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "uebungen_texte.json"), encoding="utf-8"))
    return TEXTE


def prompt(desc, ex):
    action = texts().get(ex, ex)
    return (f"professional fitness photo of {desc}, {action}, full body, photorealistic, natural skin texture, "
            "sharp focus, soft studio lighting, dark studio background, 50mm photo")


class GpuPipe(StableDiffusionXLImg2ImgPipeline):
    """Rechnet immer auf der GPU, auch wenn gerade nur das UNet dort liegt (die VAE wartet derweil im RAM)."""

    @property
    def _execution_device(self):
        return torch.device("cuda")


def bucket_crop(imgs):
    """Gemeinsamer Ausschnitt aller Bilder einer Übung, auf das Seitenverhältnis einer SDXL-Größe erweitert."""
    union = np.zeros(next(iter(imgs.values())).shape[:2], bool)
    for im in imgs.values():
        union |= im[:, :, 3] > 5
    ys, xs = np.nonzero(union)
    H0, W0 = union.shape
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    pad = int(0.06 * max(y1 - y0, x1 - x0))
    y0, y1, x0, x1 = max(0, y0 - pad), min(H0, y1 + pad), max(0, x0 - pad), min(W0, x1 + pad)
    aspect = (x1 - x0) / (y1 - y0)
    W, H = min(BUCKETS, key=lambda b: abs(np.log(b[0] / b[1]) - np.log(aspect)))
    cw, ch = x1 - x0, y1 - y0
    if cw / ch < W / H:
        ncw = int(round(ch * W / H))
        cx = (x0 + x1) // 2
        x0, x1 = cx - ncw // 2, cx - ncw // 2 + ncw
    else:
        nch = int(round(cw * H / W))
        cy = (y0 + y1) // 2
        y0, y1 = cy - nch // 2, cy - nch // 2 + nch
    return (H0, W0), (y0, y1, x0, x1), (W, H)


def main():
    src, portrait, dst, desc, ids = sys.argv[1:6]
    strength = float(sys.argv[6]) if len(sys.argv) > 6 else 0.40
    ids = sorted(os.listdir(src)) if ids == "alle" else ids.split(",")
    cuda = torch.device("cuda")
    pipe = GpuPipe.from_pretrained("stabilityai/stable-diffusion-xl-base-1.0", torch_dtype=torch.float16, variant="fp16",
                                   use_safetensors=True)
    pipe.load_ip_adapter("h94/IP-Adapter", subfolder="sdxl_models", weight_name="ip-adapter-plus-face_sdxl_vit-h.safetensors",
                         image_encoder_folder="models/image_encoder")
    pipe.set_ip_adapter_scale(0.68)
    pipe.set_progress_bar_config(disable=True)
    face = Image.open(portrait).convert("RGB")
    neg = ("cartoon, 3d render, cgi, plastic skin, doll, blurry, deformed hands, extra limbs, extra fingers, "
           "missing limbs, text, watermark, oversaturated, furniture, wall, equipment")
    # 8 GB reichen nicht für alle SDXL-Teile zugleich. Statt Modell-Auslagerung je Bild (schob ~8 GB pro Bild über die
    # PCIe-Anbindung, nur ~20 % der Zeit war Rechnen) in Phasen mit je einem Modell auf der GPU, über alle Übungen:
    # 1) Text- und Gesichtsmerkmale einmal, 2) alle Bilder VAE-kodieren, 3) alle entrauschen (UNet einmal laden),
    # 4) alle dekodieren.
    def only(*mods):
        for m in (pipe.text_encoder, pipe.text_encoder_2, pipe.image_encoder, pipe.unet, pipe.vae):
            if m not in mods:
                m.to("cpu")
        torch.cuda.empty_cache()
        for m in mods:
            m.to(cuda)

    todo_ids = []
    for ex in ids:
        files = sorted(glob.glob(os.path.join(src, ex, "f_*.png")))
        if any(not os.path.exists(os.path.join(dst, ex, os.path.basename(f))) for f in files):
            todo_ids.append(ex)
    if not todo_ids:
        return
    only(pipe.text_encoder, pipe.text_encoder_2, pipe.image_encoder)
    with torch.no_grad():
        face_emb = pipe.prepare_ip_adapter_image_embeds(face, None, cuda, 1, True)
        emb = {ex: pipe.encode_prompt(prompt(desc, ex), device=cuda, num_images_per_prompt=1,
                                      do_classifier_free_guidance=True, negative_prompt=neg) for ex in todo_ids}
    def crop_of(f, geo):
        (H0, W0), (y0, y1, x0, x1), _ = geo
        # auf einen großen Rand legen, damit der Ausschnitt auch über den Bildrand hinaus gelingt
        big = np.zeros((3 * H0, 3 * W0, 4), np.uint8)
        big[H0:2 * H0, W0:2 * W0] = cv2.imread(f, cv2.IMREAD_UNCHANGED)
        return big[y0 + H0:y1 + H0, x0 + W0:x1 + W0].copy()

    jobs = []  # (übung, datei, ausschnitt-geometrie)
    for ex in todo_ids:
        files = sorted(glob.glob(os.path.join(src, ex, "f_*.png")))
        geo = bucket_crop({f: cv2.imread(f, cv2.IMREAD_UNCHANGED) for f in files})
        os.makedirs(os.path.join(dst, ex), exist_ok=True)
        jobs += [(ex, f, geo) for f in files if not os.path.exists(os.path.join(dst, ex, os.path.basename(f)))]
    def run_block(block):
        t0 = time.time()
        # Kodieren und Dekodieren mit den Funktionen der Pipeline selbst (bitgleich zum normalen Aufruf – schon kleinste
        # Abweichungen beim Kodieren machten die Bilder glatter, mehr nach 3D-Render); nur die Reihenfolge ist anders.
        only(pipe.vae)
        lat = []
        with torch.no_grad():
            for ex, f, geo in block:
                W, H = geo[2]
                crop = crop_of(f, geo)
                alpha = crop[:, :, 3].astype(np.float32) / 255
                bg = np.full(crop.shape[:2] + (3,), (38, 34, 32), np.float32)
                comp = crop[:, :, :3] * alpha[..., None] + bg * (1 - alpha[..., None])
                comp_r = cv2.resize(comp.astype(np.uint8), (W, H), interpolation=cv2.INTER_CUBIC)
                img = pipe.image_processor.preprocess(Image.fromarray(comp_r[:, :, ::-1]))
                ts, n_steps = retrieve_timesteps(pipe.scheduler, 40, cuda)
                ts, n_steps = pipe.get_timesteps(n_steps, strength, cuda, denoising_start=None)
                gen = torch.Generator("cuda").manual_seed(1234)
                x_t = pipe.prepare_latents(img, ts[:1].repeat(1), 1, 1, torch.float16, cuda, gen, True)
                lat.append((x_t.cpu(), gen.get_state()))
        t1 = time.time()
        only(pipe.unet)
        t2 = time.time()
        out = []
        for (ex, f, geo), (x_t, state) in zip(block, lat):
            pe, npe, ppe, nppe = emb[ex]
            gen = torch.Generator("cuda")
            gen.set_state(state)
            x_t = x_t.to(cuda)
            out.append(pipe(prompt_embeds=pe, negative_prompt_embeds=npe, pooled_prompt_embeds=ppe,
                            negative_pooled_prompt_embeds=nppe, ip_adapter_image_embeds=face_emb, image=x_t, latents=x_t,
                            strength=strength, guidance_scale=5.5, num_inference_steps=40, generator=gen,
                            output_type="latent").images.cpu())
            print("ENTRAUSCHT", ex, os.path.basename(f), flush=True)
        t3 = time.time()
        only(pipe.vae)
        with torch.no_grad():
            for (ex, f, geo), z in zip(block, out):
                (H0, W0), (y0, y1, x0, x1), _ = geo
                pipe.upcast_vae()
                z = z.to(cuda, next(iter(pipe.vae.post_quant_conv.parameters())).dtype)
                img = pipe.vae.decode(z / pipe.vae.config.scaling_factor, return_dict=False)[0]
                pipe.vae.to(dtype=torch.float16)
                if pipe.watermark is not None:
                    img = pipe.watermark.apply_watermark(img)
                rgb = np.array(pipe.image_processor.postprocess(img, output_type="pil")[0])
                crop = crop_of(f, geo)
                res = cv2.resize(rgb[:, :, ::-1], (crop.shape[1], crop.shape[0]), interpolation=cv2.INTER_LANCZOS4)
                a = cv2.GaussianBlur(cv2.dilate(crop[:, :, 3], np.ones((3, 3), np.uint8)), (3, 3), 0)
                full = np.zeros((3 * H0, 3 * W0, 4), np.uint8)
                full[y0 + H0:y1 + H0, x0 + W0:x1 + W0] = np.dstack([res, a])
                cv2.imwrite(os.path.join(dst, ex, os.path.basename(f)), full[H0:2 * H0, W0:2 * W0])
                print("NEURAL", ex, os.path.basename(f), flush=True)
        t4 = time.time()
        n = max(1, len(block))
        print(f"ZEIT {len(block)} Bilder | kodieren {(t1 - t0) / n:.1f} s/Bild | UNet laden {t2 - t1:.1f} s | entrauschen "
              f"{(t3 - t2) / n:.1f} s/Bild | dekodieren {(t4 - t3) / n:.1f} s/Bild | gesamt {(t4 - t0) / n:.1f} s/Bild",
              flush=True)

    # In Blöcken rechnen und sofort speichern: ein Abbruch kostet höchstens einen Block. Endzeit (FIGUREN_BIS =
    # Unix-Sekunden): einen Block nur beginnen, wenn er vorher fertig wird.
    bis = float(os.environ.get("FIGUREN_BIS", "0") or 0)
    BLOCK = 40
    for k in range(0, len(jobs), BLOCK):
        block = jobs[k:k + BLOCK]
        if bis and time.time() + 60 + 20 * len(block) > bis:
            print(f"ENDZEIT – {len(jobs) - k} Bilder bleiben für den nächsten Lauf", flush=True)
            return
        run_block(block)


if __name__ == "__main__":
    main()
