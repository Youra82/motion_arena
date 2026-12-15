"""Standhöhe einer Figur aus Körpersegmenten schätzen (für liegende Übungen, wo die Figurhöhe nichts über die Größe sagt).

Aufruf: python tools/figuren/standhoehe_pose.py <muster *.png> [faktor]
Gibt die geschätzte Standhöhe in Pixeln aus (Fußsohle bis Scheitel).

MediaPipe-Pose je Bild; Schulter–Hüfte, Hüfte–Knie, Knie–Knöchel je Seite. Pro Segment das 90-%-Quantil über alle Bilder
und beide Seiten (Verkürzung durch Schrägansicht macht Segmente nur kürzer, nie länger). Summe / FAKTOR = Standhöhe;
FAKTOR ist an stehenden Clips mit bekannter Höhe geeicht.
"""

import glob
import os
import sys

import numpy as np
from PIL import Image

import mediapipe as mp

MODELL = os.path.join(os.path.dirname(__file__), "../../apps/mobile-web/public/models/pose_landmarker_full.task")
FAKTOR = 0.75  # geeicht 15.12.: march 0.729, jumping-jack 0.755, arm-circles 0.763, high-knees 0.757
SEG = [(11, 23), (12, 24), (23, 25), (24, 26), (25, 27), (26, 28)]


def segmente(files: list[str]) -> np.ndarray:
    opts = mp.tasks.vision.PoseLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=MODELL),
        running_mode=mp.tasks.vision.RunningMode.IMAGE,
    )
    rows = []
    with mp.tasks.vision.PoseLandmarker.create_from_options(opts) as lm:
        for f in files:
            im = Image.open(f).convert("RGBA")
            bg = Image.new("RGBA", im.size, (128, 128, 128, 255))
            bg.alpha_composite(im)
            arr = np.asarray(bg.convert("RGB"))
            res = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=arr))
            if not res.pose_landmarks:
                continue
            p = res.pose_landmarks[0]
            w, h = im.size
            xy = np.array([[q.x * w, q.y * h] for q in p])
            rows.append([np.linalg.norm(xy[a] - xy[b]) for a, b in SEG])
    return np.array(rows)


def standhoehe(files: list[str], faktor: float = FAKTOR) -> float:
    s = segmente(files)
    if len(s) == 0:
        raise SystemExit("keine Pose erkannt")
    torso = np.percentile(s[:, 0:2], 90)
    thigh = np.percentile(s[:, 2:4], 90)
    shin = np.percentile(s[:, 4:6], 90)
    return float((torso + thigh + shin) / faktor)


if __name__ == "__main__":
    files = sorted(glob.glob(sys.argv[1]))
    f = float(sys.argv[2]) if len(sys.argv) > 2 else FAKTOR
    print(f"{standhoehe(files, f):.1f}")
