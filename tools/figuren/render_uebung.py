"""Trainer-Übungen mit Cycles rendern: je Übung eine Bildfolge (Schleife) mit transparentem Hintergrund.

Aufruf: blender -b <figur-sss.blend> --python tools/figuren/render_uebung.py -- <hdr> <ausgabeordner> <ids|alle>
        [samples] [breite] [hoehe] [nur_bilder]
Kamera, Licht und Bildhöhe wie bei der Kniebeuge (render_squat.py) – gleicher Maßstab, gleiche Bodenlinie. Breiter
Ausschnitt (Standard 1620 px), damit liegende Übungen ganz ins Bild passen. Ausgabe: <ausgabeordner>/<id>/f_NN.png.
"""

import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pose_uebungen  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1 :]
hdr, out_dir, ids = args[0], args[1], args[2]
samples = int(args[3]) if len(args) > 3 else 128
width = int(args[4]) if len(args) > 4 else 1620
height = int(args[5]) if len(args) > 5 else 1080
only = [int(x) for x in args[6].split(",")] if len(args) > 6 and args[6] else None
ids = list(pose_uebungen.UEBUNGEN) if ids == "alle" else ids.split(",")

scene = bpy.context.scene
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for backend in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = backend
        prefs.get_devices()
        if any(d.type == backend for d in prefs.devices):
            break
    except TypeError:
        continue
for d in prefs.devices:
    d.use = d.type in ("OPTIX", "CUDA")
scene.cycles.device = os.environ.get("FIGUR_GERAET", "GPU")
scene.cycles.samples = samples
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = width, height
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"

world = scene.world or bpy.data.worlds.new("Studio")
scene.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
env = nt.nodes.new("ShaderNodeTexEnvironment")
env.image = bpy.data.images.load(hdr)
bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs["Strength"].default_value = 0.9
outn = nt.nodes.new("ShaderNodeOutputWorld")
nt.links.new(env.outputs["Color"], bg.inputs["Color"])
nt.links.new(bg.outputs["Background"], outn.inputs["Surface"])


def area(name, energy, size, loc, color):
    light = bpy.data.lights.new(name, "AREA")
    light.energy, light.size, light.color = energy, size, color
    obj = bpy.data.objects.new(name, light)
    obj.location = loc
    direction = Vector((0, 0, 0.9)) - Vector(loc)
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(obj)


area("Key", 420, 2.4, (-2.4, -2.6, 2.8), (1.0, 0.93, 0.85))
area("Rim", 260, 1.2, (1.8, 2.2, 2.4), (1.0, 0.62, 0.32))
area("Fill", 90, 3.0, (2.6, -2.4, 1.2), (0.85, 0.92, 1.0))

rig = next(o for o in scene.objects if o.type == "ARMATURE")

cam_data = bpy.data.cameras.new("Cam")
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
yaw = math.radians(24)
dist = 5.2
cam.location = (dist * math.sin(yaw), -dist * math.cos(yaw), 1.25)
cam.rotation_euler = (Vector((0, 0.05, 0.86)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
cam_data.sensor_fit = "VERTICAL"
cam_data.sensor_height = 24
cam_data.lens = 24 / (2 * math.tan(math.radians(29) / 2))  # 29° vertikal wie die Kniebeuge → gleicher Maßstab

for ex_id in ids:
    os.environ["FIGUR_UEBUNG"] = ex_id
    ex = pose_uebungen.UEBUNGEN[ex_id]
    ctl = pose_uebungen.setup(rig)
    target = os.path.join(out_dir, ex_id)
    os.makedirs(target, exist_ok=True)
    for i, ph in enumerate(pose_uebungen.phases(ex)):
        if only is not None and i not in only:
            continue
        pose_uebungen.apply(rig, ctl, ph)
        scene.render.filepath = os.path.join(target, f"f_{i:02d}.png")
        bpy.ops.render.render(write_still=True)
        print("BILD", scene.render.filepath)
    rig.matrix_world = ctl["orig"]
