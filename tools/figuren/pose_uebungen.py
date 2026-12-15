"""Übungen für die Trainer-Renders: jede Übung als Bewegungsschleife, in Blender gestellt.

Jede Übung ist eine Funktion phase → Haltung. Die Haltung wird im Körperraum der Figur beschrieben (Ruhehaltung:
Z oben, Blick nach −Y, links = +X): Becken (Verschiebung/Drehung), Wirbelsäule (Beugen, Seitneigen, Drehen),
Schlüsselbeine, Kopf und für jedes Glied Richtungen (Vorwärtskinematik im Rumpf-/Beckenrahmen) oder ein Zielpunkt
(Zwei-Glied-Rechnung). Danach wird die ganze Figur starr gedreht (Bodenübungen liegen seitlich zur Kamera) und so
gesetzt, dass die Stützpunkte (Füße, Hände, Knie, Ellbogen …) genau auf dem Boden stehen – bei zwei Stützgruppen
auch geneigt (z. B. Unterarmstütz: Ellbogen und Zehen).

Gemeinsame Schnittstelle mit pose_squat.py: setup(rig) / apply(rig, ctl, phase). Auswahl über FIGUR_UEBUNG.
"""

import math
import os

import bpy
from mathutils import Matrix, Vector

L, R = "Left", "Right"
SIDES = ((L, 1), (R, -1))


def V(x, y, z):
    return Vector((x, y, z))


def nrm(x, y, z):
    return Vector((x, y, z)).normalized()


def rot(axis, deg):
    return Matrix.Rotation(math.radians(deg), 3, axis)


def sag(angle, s=1, abd=0.0, ad=0.0):
    """Richtung in der Körperebene: 0° = nach unten, 90° = nach vorn (−Y), 180° = nach oben; abd = seitlich
    abspreizen (Grad, zur Körperseite s), ad = zusätzlicher Seitenanteil ohne Normierung der Beuge."""
    a, b = math.radians(angle), math.radians(abd)
    return Vector((s * math.sin(b) + s * ad, -math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b))).normalized()


def smooth(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def lerp(a, b, t):
    return a + (b - a) * t


# ---------------------------------------------------------------------------------------------------------------
# Rig
# ---------------------------------------------------------------------------------------------------------------

def setup(rig):
    bones = rig.data.bones
    head = lambda n: bones[n].head_local.copy()  # noqa: E731
    tail = lambda n: bones[n].tail_local.copy()  # noqa: E731
    rest = {n: head(n) for n in ("Hips", "Spine2", "Neck", "Head", "LeftUpLeg", "RightUpLeg", "LeftFoot", "RightFoot",
                                 "LeftArm", "RightArm", "LeftLeg", "RightLeg")}
    D = {
        "thigh": (head("LeftLeg") - head("LeftUpLeg")).length,
        "shin": (head("LeftFoot") - head("LeftLeg")).length,
        "upper": (head("LeftForeArm") - head("LeftArm")).length,
        "fore": (head("LeftHand") - head("LeftForeArm")).length,
        "ankle": head("LeftFoot").z,
        "toe": tail("LeftToeBase").z,
        "height": tail("Head").z,
        "pelvis": head("Hips").z,
        "hipw": head("LeftUpLeg").x,
        "shoulder": head("LeftArm").z,
        "rest": rest,
        "foot": {s: (tail(f"{s}Foot") - head(f"{s}Foot")).normalized() for s in (L, R)},
        "toes": {s: (tail(f"{s}ToeBase") - head(f"{s}ToeBase")).normalized() for s in (L, R)},
    }
    name = os.environ["FIGUR_UEBUNG"]
    return {"D": D, "ex": UEBUNGEN[name], "name": name, "orig": rig.matrix_world.copy()}


def _upd():
    bpy.context.view_layer.update()


def _rotate(rig, name, q3):
    """Knochen (samt Kindern) um seinen Kopf drehen – q3 im Armaturraum."""
    pb = rig.pose.bones[name]
    m = pb.matrix.copy()
    h = m.translation.copy()
    n = (q3 @ m.to_3x3()).to_4x4()
    n.translation = h
    pb.matrix = n
    _upd()


def _aim(rig, name, direction):
    pb = rig.pose.bones[name]
    cur = pb.tail - pb.head
    if cur.length < 1e-6 or direction.length < 1e-6:
        return
    _rotate(rig, name, cur.normalized().rotation_difference(direction.normalized()).to_matrix())


def _two_bone(start, end, a, b, bend):
    d = end - start
    dist = min(max(d.length, 1e-4), a + b - 1e-4)
    d = d.normalized()
    along = (a * a - b * b + dist * dist) / (2 * dist)
    side = bend - d * bend.dot(d)
    if side.length < 1e-6:
        side = Vector((0, -1, 0)) - d * Vector((0, -1, 0)).dot(d)
    side.normalize()
    return start + d * along + side * math.sqrt(max(0.0, a * a - along * along))


def joints(rig):
    p = rig.pose.bones
    j = {"Pelvis": p["Hips"].head.copy(), "Chest": p["Spine2"].head.copy(), "Neck": p["Neck"].head.copy(),
         "Head": p["Head"].tail.copy()}
    for s in (L, R):
        j[f"{s}Shoulder"] = p[f"{s}Arm"].head.copy()
        j[f"{s}Elbow"] = p[f"{s}ForeArm"].head.copy()
        j[f"{s}Wrist"] = p[f"{s}Hand"].head.copy()
        j[f"{s}HandTip"] = p[f"{s}Hand"].tail.copy()
        j[f"{s}Hip"] = p[f"{s}UpLeg"].head.copy()
        j[f"{s}Knee"] = p[f"{s}Leg"].head.copy()
        j[f"{s}Ankle"] = p[f"{s}Foot"].head.copy()
        j[f"{s}Ball"] = p[f"{s}ToeBase"].head.copy()
        j[f"{s}Toe"] = p[f"{s}ToeBase"].tail.copy()
    return j


def _group_points(group, j):
    pts = []
    for name, clear in group:
        if ":" in name:
            side, n = name.split(":")
            pts.append((j[("Left" if side == "L" else "Right") + n], clear))
        elif name in j:
            pts.append((j[name], clear))
        else:
            pts += [(j[L + name], clear), (j[R + name], clear)]
    return pts


def _place(spec, j):
    """Starre Lage der Figur: Grunddrehung, dann Neigung (zwei Stützgruppen) und Höhe so, dass die Stützpunkte den
    Boden berühren. Liefert die 4×4-Matrix (Armatur → Welt)."""
    m0 = (rot("Z", spec.get("yaw", 0)) @ spec.get("base", Matrix.Identity(3))).to_4x4()
    groups = spec.get("contacts", [])
    fit = Matrix.Identity(4)
    if len(groups) >= 2 and spec.get("fit_rot", True):
        for _ in range(4):
            reps = []
            for g in groups[:2]:
                pts = [((fit @ m0) @ p, c) for p, c in _group_points(g, j)]
                reps.append(max(pts, key=lambda pc: pc[1] - pc[0].z))
            (pa, ca), (pb, cb) = reps
            # Drehung um die Welt-Y-Achse (Bodenübungen liegen entlang X): Höhenunterschied der Stützpunkte angleichen
            A, B, C = pa.z - pb.z, -(pa.x - pb.x), ca - cb
            rr = math.hypot(A, B)
            if rr < 1e-6:
                break
            base_ang = math.atan2(B, A)
            delta = math.acos(max(-1.0, min(1.0, C / rr)))
            phi = min((base_ang + delta, base_ang - delta), key=lambda x: abs(math.remainder(x, 2 * math.pi)))
            phi = math.remainder(phi, 2 * math.pi)
            if abs(phi) < 1e-5:
                break
            fit = Matrix.Rotation(phi, 4, "Y") @ fit
    m = fit @ m0
    dz = -1e9
    for g in groups:
        for p, c in _group_points(g, j):
            dz = max(dz, c - (m @ p).z)
    if dz < -1e8:
        dz = 0.0
    t = Vector((0, 0, dz + spec.get("lift", 0.0)))
    if spec.get("center_x") is not None:
        t.x = spec["center_x"] - (m @ j["Pelvis"]).x
    return Matrix.Translation(t) @ m


def apply(rig, ctl, phase):
    D = ctl["D"]
    spec = ctl["ex"]["pose"](phase, D)
    rig.matrix_world = ctl["orig"]
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    _upd()
    rest = D["rest"]
    # Becken
    tilt, side, turn = spec.get("prot", (0, 0, 0))
    fp = rot("Z", turn) @ rot("Y", side) @ rot("X", tilt)
    hips = rig.pose.bones["Hips"]
    m = (fp @ hips.matrix.to_3x3()).to_4x4()
    m.translation = rest["Hips"] + spec.get("pelvis", V(0, 0, 0))
    hips.matrix = m
    _upd()
    # Wirbelsäule: Beugen/Seitneigen/Drehen verteilt, Rahmen mitführen
    f = fp.copy()
    flex, sbend, twist = spec.get("spine", (0, 0, 0))
    for bone, part in (("Spine", 0.3), ("Spine1", 0.35), ("Spine2", 0.35)):
        q = f @ rot("Z", twist * part) @ rot("Y", sbend * part) @ rot("X", flex * part) @ f.inverted()
        _rotate(rig, bone, q)
        f = q @ f
    chest = f
    # Schlüsselbeine (heben, vor/zurück)
    for s, sg in SIDES:
        elev, prot_ = spec.get("clav", {}).get(s, (0, 0))
        if elev or prot_:
            q = chest @ rot("Z", -sg * prot_) @ rot("Y", -sg * elev) @ chest.inverted()
            _rotate(rig, f"{s}Shoulder", q)
    # Hals und Kopf
    nflex, nside, ntwist = spec.get("neck", (0, 0, 0))
    hf = chest.copy()
    for bone, part in (("Neck", 0.5), ("Head", 0.5)):
        q = hf @ rot("Z", ntwist * part) @ rot("Y", nside * part) @ rot("X", nflex * part) @ hf.inverted()
        _rotate(rig, bone, q)
        hf = q @ hf
    j = joints(rig)
    frames = {"chest": chest, "pelvis": fp}
    # Arme
    for s, sg in SIDES:
        a = spec.get("arm", {}).get(s)
        if a is None:
            a = ("fk", sag(4, sg, abd=8), sag(18, sg, abd=4))
        if a[0] == "fk":
            _aim(rig, f"{s}Arm", chest @ a[1])
            _aim(rig, f"{s}ForeArm", chest @ a[2])
            lower = chest @ a[2]
        else:
            target = a[1](j, frames) if callable(a[1]) else a[1]
            sh = rig.pose.bones[f"{s}Arm"].head
            el = _two_bone(sh, target, D["upper"], D["fore"], chest @ a[2])
            _aim(rig, f"{s}Arm", el - sh)
            _aim(rig, f"{s}ForeArm", target - el)
            lower = target - el
        hd = spec.get("hand", {}).get(s)
        _aim(rig, f"{s}Hand", chest @ hd if hd is not None else lower)
    # Beine
    for s, sg in SIDES:
        g = spec.get("leg", {}).get(s)
        if g is None:
            g = ("ik", rest[f"{s}Foot"].copy(), V(0, -1, 0))
        if g[0] == "fk":
            _aim(rig, f"{s}UpLeg", fp @ g[1])
            _aim(rig, f"{s}Leg", fp @ g[2])
        else:
            target = g[1](j, frames) if callable(g[1]) else g[1]
            hp = rig.pose.bones[f"{s}UpLeg"].head
            kn = _two_bone(hp, target, D["thigh"], D["shin"], fp @ g[2])
            _aim(rig, f"{s}UpLeg", kn - hp)
            _aim(rig, f"{s}Leg", target - kn)
        ft = spec.get("foot", {}).get(s)
        _aim(rig, f"{s}Foot", fp @ ft if ft is not None else D["foot"][s])
        tt = spec.get("toes", {}).get(s)
        if tt is not None:
            _aim(rig, f"{s}ToeBase", fp @ tt)
    j = joints(rig)
    world = _place(spec, j)
    # Füße flach auf den Boden (in der Endlage): nur die Fußrichtung nachstellen, dann neu aufsetzen
    flat = spec.get("foot_flat", ())
    if flat:
        inv = world.to_3x3().inverted()
        for s in flat:
            pb = rig.pose.bones[f"{s}Foot"]
            w = world.to_3x3() @ (pb.tail - pb.head)
            hz = Vector((w.x, w.y, 0))
            if hz.length > 1e-4:
                want = hz.normalized() * 0.96 + Vector((0, 0, -0.28))
                _aim(rig, f"{s}Foot", inv @ want)
                tb = rig.pose.bones[f"{s}ToeBase"]
                _aim(rig, f"{s}ToeBase", inv @ (hz.normalized() * 0.97 + Vector((0, 0, -0.24))))
        j = joints(rig)
        world = _place(spec, j)
    rig.matrix_world = world @ ctl["orig"]
    _upd()


# ---------------------------------------------------------------------------------------------------------------
# Haltungs-Bausteine
# ---------------------------------------------------------------------------------------------------------------

SOLE = [("Ankle", None), ("Toe", None)]
PRONE = rot("Z", -90) @ rot("X", 90)      # Bauch nach unten, Kopf nach −X (Profil zur Kamera)
SUPINE = rot("Z", 90) @ rot("X", -90)     # Rücken am Boden, Kopf nach −X
SIDE_R = rot("Y", -90)                    # auf der rechten Seite, Bauch zur Kamera, Kopf nach −X


def sole(D, side=None):
    pre = "" if side is None else ("L:" if side == L else "R:")
    return [(pre + "Ankle", D["ankle"]), (pre + "Toe", D["toe"])]


def stand_legs(D, wide=0.0, bend=V(0, -1, 0)):
    return {s: ("ik", D["rest"][f"{s}Foot"] + V(sg * wide, 0, 0), bend) for s, sg in SIDES}


def hands_on_hips(sg):
    def target(j, fr, sg=sg):
        side = L if sg > 0 else R
        return j[f"{side}Hip"] + fr["pelvis"] @ V(sg * 0.05, 0.02, 0.09)
    return ("ik", target, V(sg * 1.0, 0.9, 0))


def hip_hands():
    return {s: hands_on_hips(sg) for s, sg in SIDES}


def base_stand(D, **kw):
    spec = {"leg": stand_legs(D), "contacts": [sole(D)]}
    spec.update(kw)
    return spec


# ---------------------------------------------------------------------------------------------------------------
# Übungen (phase 0..1; Modus: loop = ganze Schleife, pingpong = hin, zurück gespielt, hold = Standbild)
# ---------------------------------------------------------------------------------------------------------------

def march(p, D, lift=72, arm=38, lean=0, bounce=0.0):
    a = math.sin(2 * math.pi * p)
    leg, arm_ = {}, {}
    for s, sg in SIDES:
        k = max(0.0, a if s == L else -a)
        k = smooth(k)
        h = lift * k
        knee = (lift + 18) * k
        if k > 0.02:
            leg[s] = ("fk", sag(h, sg, abd=2), sag(h - knee, sg, abd=1))
        al = -arm * (a if s == R else -a)  # Arm gegengleich zum Bein
        up = sag(al, sg, abd=8)
        # Unterarm vorn höchstens waagerecht – höher gehobene Hand wirkt von schräg vorn wie Winken
        arm_[s] = ("fk", up, sag(min(al + 60, 90 if arm < 50 else 105), sg, abd=4))
    legs = stand_legs(D)
    legs.update(leg)
    foot = {s: sag(58, 1) for s in leg}
    return {"leg": legs, "arm": arm_, "foot": foot, "spine": (lean, 0, 0), "contacts": [sole(D)],
            "lift": bounce * abs(a)}


def high_knees(p, D):
    return march(p, D, lift=92, arm=55, lean=6, bounce=0.03)


def arm_circles(p, D):
    ph = 2 * math.pi * p
    arms = {}
    for s, sg in SIDES:
        d = Vector((sg, 0, 0)) + Vector((0, -math.sin(ph), math.cos(ph))) * 0.28
        d.normalize()
        arms[s] = ("fk", d, d)
    return base_stand(D, arm=arms, hand={s: Vector((sg, 0, -0.15)).normalized() for s, sg in SIDES})


def torso_twist(p, D):
    tw = -42 + 84 * p
    arms = {s: ("fk", nrm(sg * 0.55, -0.45, -0.7), nrm(-sg * 0.65, -0.75, 0.05)) for s, sg in SIDES}
    return base_stand(D, leg=stand_legs(D, wide=0.07), spine=(4, 0, tw), prot=(0, 0, tw * 0.25), arm=arms,
                      neck=(0, 0, tw * 0.2))


def leg_swings(p, D):
    th = -28 + 86 * smooth(p)
    legs = stand_legs(D)
    legs[R] = ("fk", sag(th, -1, abd=2), sag(th - 10, -1, abd=2))
    arms = {s: ("fk", sag(10, sg, abd=62), sag(10, sg, abd=72)) for s, sg in SIDES}
    return {"leg": legs, "arm": arms, "foot": {R: sag(80 + th * 0.3, -1)}, "contacts": [sole(D, L)],
            "spine": (-th * 0.08, 0, 0)}


def lunge(p, D):
    t = smooth(p)
    pz = lerp(0.86, 0.56, t) * D["pelvis"] / 1.016
    front = V(0.11, -0.50, D["ankle"])
    back = V(-0.11, 0.50, D["ankle"] + 0.05)
    legs = {L: ("ik", front, V(0, -1, 0)), R: ("ik", back, V(0, -1, -0.4))}
    return {"yaw": -62, "pelvis": V(0, 0.0, pz - D["pelvis"]), "leg": legs, "arm": hip_hands(), "spine": (-3, 0, 0),
            "foot": {R: nrm(0, -0.5, -0.86)}, "toes": {R: nrm(0, -1, 0.05)},
            "contacts": [[("L:Ankle", D["ankle"]), ("L:Toe", D["toe"]), ("R:Toe", D["toe"])]]}


def side_leg_raise(p, D):
    th = 4 + 34 * smooth(p)
    legs = stand_legs(D)
    legs[R] = ("fk", sag(0, -1, abd=th), sag(0, -1, abd=th))
    return {"leg": legs, "arm": hip_hands(), "spine": (0, th * 0.18, 0), "prot": (0, th * 0.12, 0),
            "foot": {R: sag(78, -1, abd=th * 0.6)}, "contacts": [sole(D, L)]}


def glute_bridge(p, D):
    t = smooth(p)
    h = lerp(62, 6, t)       # Hüftbeugung (Oberschenkel zum Bauch)
    k = lerp(112, 96, t)     # Kniebeugung
    legs = {s: ("fk", sag(h, sg, abd=4), sag(h - k, sg, abd=2)) for s, sg in SIDES}
    arms = {s: ("fk", sag(-12, sg, abd=14), sag(-6, sg, abd=10)) for s, sg in SIDES}
    return {"base": SUPINE, "leg": legs, "arm": arms, "neck": (12, 0, 0), "foot_flat": (L, R),
            "contacts": [[("Shoulder", 0.075)], sole(D), [("Pelvis", 0.105), ("Elbow", 0.04), ("Wrist", 0.03)]],
            "center_x": 0.05}


def plank(p, D):
    arms = {s: ("fk", sag(88, sg, abd=4), sag(178, sg, ad=-0.22)) for s, sg in SIDES}
    legs = {s: ("fk", sag(0, sg, abd=3), sag(0, sg, abd=2)) for s, sg in SIDES}
    return {"base": PRONE, "arm": arms, "leg": legs, "hand": {s: sag(176, sg, ad=-0.3) for s, sg in SIDES},
            "foot": {s: nrm(0, -0.97, 0.22) for s in (L, R)}, "toes": {s: nrm(0, -0.2, 1) for s in (L, R)},
            "neck": (8, 0, 0), "contacts": [[("Elbow", 0.05)], [("Toe", 0.02), ("Ball", 0.03)]], "center_x": 0.0}


def side_plank(p, D):
    arms = {R: ("fk", nrm(-1, 0, 0.05), nrm(-0.05, -1, 0.15)), L: hands_on_hips(1)}
    legs = {L: ("fk", nrm(0.02, -0.06, -1), nrm(0.02, -0.06, -1)), R: ("fk", nrm(-0.02, 0.06, -1), nrm(-0.02, 0.06, -1))}
    return {"base": SIDE_R, "arm": arms, "leg": legs, "hand": {R: nrm(0, -1, 0.3)},
            "foot": {s: nrm(0, -0.96, -0.28) for s in (L, R)}, "neck": (0, -6, 0),
            "contacts": [[("R:Elbow", 0.05)], [("R:Ankle", 0.055), ("R:Toe", 0.03)]], "center_x": 0.0}


def _all_fours(D, flex=0.0, neck=0.0):
    arms = {s: ("fk", sag(90 + flex, sg, abd=3), sag(90 + flex, sg, abd=3)) for s, sg in SIDES}
    legs = {s: ("fk", sag(90, sg, abd=3), sag(0, sg, ad=0.02)) for s, sg in SIDES}
    return {"base": PRONE, "arm": arms, "leg": legs, "hand": {s: sag(178 + flex, sg, ad=-0.15) for s, sg in SIDES},
            "foot": {s: nrm(0, 0.3, -1) for s in (L, R)}, "spine": (flex, 0, 0), "neck": (neck, 0, 0),
            "contacts": [[("Knee", 0.05)], [("Wrist", 0.045)]], "center_x": 0.05}


def bird_dog(p, D):
    a = math.sin(2 * math.pi * p)
    spec = _all_fours(D, neck=-4)
    for s, sg in SIDES:
        arm_k = smooth(max(0.0, a if s == L else -a))
        leg_k = smooth(max(0.0, -a if s == L else a))
        if arm_k > 0.01:
            ang = lerp(90, 178, arm_k)
            spec["arm"][s] = ("fk", sag(ang, sg, abd=3), sag(ang, sg, abd=3))
            spec["hand"][s] = sag(ang, sg)
        if leg_k > 0.01:
            h = lerp(90, -2, leg_k)
            spec["leg"][s] = ("fk", sag(h, sg, abd=2), sag(lerp(0, h, leg_k), sg, abd=2))
            spec["foot"][s] = sag(lerp(-30, h - 80, leg_k), sg)
    return spec


def cat_cow(p, D):
    t = smooth(p)
    flex = lerp(-22, 30, t)
    return _all_fours(D, flex=flex, neck=lerp(-28, 34, t))


def dead_bug(p, D):
    a = math.sin(2 * math.pi * p)
    arms, legs = {}, {}
    for s, sg in SIDES:
        arm_k = smooth(max(0.0, a if s == L else -a))
        leg_k = smooth(max(0.0, -a if s == L else a))
        ang = lerp(92, 172, arm_k)
        arms[s] = ("fk", sag(ang, sg, abd=6), sag(ang, sg, abd=6))
        h, k = lerp(90, 14, leg_k), lerp(90, 0, leg_k)
        legs[s] = ("fk", sag(h, sg, abd=4), sag(h - k, sg, abd=3))
    return {"base": SUPINE, "arm": arms, "leg": legs, "foot": {s: sag(150, 1) for s in (L, R)},
            "neck": (6, 0, 0), "contacts": [[("Shoulder", 0.075)], [("Pelvis", 0.105)]], "center_x": 0.0}


def knee_pushup(p, D):
    t = smooth(p)
    arms = {}
    for s, sg in SIDES:
        up = sag(lerp(88, 42, t), sg, abd=lerp(14, 48, t))
        lo = sag(lerp(88, 118, t), sg, abd=lerp(12, -8, t))
        arms[s] = ("fk", up, lo)
    legs = {s: ("fk", sag(8, sg, abd=3), sag(-62, sg, abd=2)) for s, sg in SIDES}
    return {"base": PRONE, "arm": arms, "leg": legs, "hand": {s: sag(178, sg, ad=-0.2) for s, sg in SIDES},
            "neck": (6, 0, 0), "foot": {s: sag(-150, 1) for s in (L, R)},
            "contacts": [[("Wrist", 0.045)], [("Knee", 0.05)]], "center_x": 0.0}


def wall_pushup(p, D):
    t = smooth(p)
    lean = lerp(18, 28, t)
    m = rot("X", lean)
    hand_w = {L: V(0.24, -0.95, 1.38), R: V(-0.24, -0.95, 1.38)}
    arms = {}
    for s, sg in SIDES:
        arms[s] = ("ik", m.inverted() @ (hand_w[s] * (D["shoulder"] / 1.439)), V(sg * 1.0, 0.4, -0.6))
    return {"yaw": -62, "base": m, "arm": arms, "hand": {s: nrm(sg * 0.1, -0.3, 1) for s, sg in SIDES},
            "foot": {s: nrm(0, -0.75, -0.66) for s in (L, R)}, "contacts": [sole(D)], "neck": (-6, 0, 0)}


def lateral_raise(p, D):
    th = lerp(14, 86, smooth(p))
    arms = {s: ("fk", sag(6, sg, abd=th), sag(14, sg, abd=th - 4)) for s, sg in SIDES}
    return base_stand(D, arm=arms, hand={s: sag(10, sg, abd=th - 6) for s, sg in SIDES})


def scap_squeeze(p, D):
    t = smooth(p)
    arms = {s: ("fk", nrm(sg * 0.45, lerp(-0.1, 0.55, t), -0.85), nrm(sg * 0.12, -1, 0.15)) for s, sg in SIDES}
    return base_stand(D, arm=arms, clav={s: (2 * t, -14 * t) for s in (L, R)}, spine=(-6 * t, 0, 0))


def jumping_jack(p, D):
    t = smooth(p)
    hop = 0.07 * math.sin(math.pi * p)
    th = lerp(14, 168, t)
    arms = {s: ("fk", sag(0, sg, abd=th), sag(0, sg, abd=min(178, th + 6))) for s, sg in SIDES}
    legs = {s: ("ik", D["rest"][f"{s}Foot"] + V(sg * lerp(-0.07, 0.2, t), 0, 0), V(sg * 0.3, -1, 0)) for s, sg in SIDES}
    return {"arm": arms, "leg": legs, "contacts": [sole(D)], "lift": hop,
            "foot": {s: sag(lerp(74, 96, hop / 0.07), 1) for s in (L, R)}}


def step_jack(p, D):
    a = math.sin(2 * math.pi * p)
    legs = stand_legs(D, wide=-0.05)
    k_all = abs(a)
    for s, sg in SIDES:
        k = smooth(max(0.0, a if s == L else -a))
        if k > 0.01:
            legs[s] = ("ik", D["rest"][f"{s}Foot"] + V(sg * lerp(-0.05, 0.28, k), 0, 0), V(sg * 0.3, -1, 0))
    th = lerp(14, 160, smooth(k_all))
    arms = {s: ("fk", sag(0, sg, abd=th), sag(0, sg, abd=min(176, th + 6))) for s, sg in SIDES}
    return {"arm": arms, "leg": legs, "contacts": [sole(D)]}


def shadow_boxing(p, D):
    jab = smooth(max(0.0, math.sin(2 * math.pi * p)))  # 0–0,5: links gerade
    cross = smooth(max(0.0, -math.sin(2 * math.pi * p)))  # 0,5–1: rechts gerade
    tw = -18 + 36 * cross - 6 * jab
    def fist(sg, out):
        def target(j, fr, sg=sg, out=out):
            side = L if sg > 0 else R
            guard = j["Neck"] + fr["chest"] @ V(sg * 0.11, -0.24, -0.06)
            reach = j[f"{side}Shoulder"] + fr["chest"] @ V(-sg * 0.06, -(D["upper"] + D["fore"]) * 0.97, 0.02)
            return guard.lerp(reach, out)
        return ("ik", target, V(sg * 1.0, 0.2, -0.8))
    legs = {L: ("ik", V(0.14, -0.24, D["ankle"]), V(0.3, -1, 0)), R: ("ik", V(-0.16, 0.26, D["ankle"]), V(-0.3, -1, 0))}
    return {"pelvis": V(0, 0, -0.05), "prot": (0, 0, -16 + tw * 0.4), "spine": (8, 0, tw), "neck": (6, 0, -tw * 0.5),
            "arm": {L: fist(1, jab), R: fist(-1, cross)}, "leg": legs, "contacts": [sole(D)],
            "foot": {R: sag(70, -1)}}


def skater_step(p, D):
    u = math.sin(2 * math.pi * p)
    ul, ur = smooth(max(0.0, u)), smooth(max(0.0, -u))
    pz = -0.13 * abs(u)
    px = 0.30 * u
    neutral = {L: V(0.12, 0, D["ankle"]), R: V(-0.12, 0, D["ankle"])}
    stance = {L: V(0.34, -0.02, D["ankle"]), R: V(-0.34, -0.02, D["ankle"])}
    trail = {L: V(-0.12, 0.42, D["ankle"] + 0.05), R: V(0.12, 0.42, D["ankle"] + 0.05)}
    legs, arms, foot = {}, {}, {}
    for s, sg in SIDES:
        on, off = (ul, ur) if s == L else (ur, ul)
        pos = neutral[s].lerp(stance[s], on).lerp(trail[s], off)
        legs[s] = ("ik", pos, V(sg * 0.2, -1, 0))
        if off > 0.3:
            foot[s] = nrm(0, -0.6, -0.8)
        swing = (u if s == R else -u) * 55  # Arm gegengleich, quer vor den Körper
        arms[s] = ("fk", sag(swing, sg, abd=10, ad=-0.25 * max(0.0, swing / 55)), sag(swing + 25, sg, abd=6))
    return {"pelvis": V(px, 0.05 * abs(u), pz), "spine": (24 * abs(u) + 6, -8 * u, 0), "leg": legs, "arm": arms,
            "foot": foot, "contacts": [[("Ankle", D["ankle"]), ("Toe", D["toe"])]]}


def burpee(p, D):
    """Stand → Hocke (Hände zum Boden) → Beine nach hinten in den Stütz → zurück in die Hocke → Stand."""
    if 0.2 <= p <= 0.8:
        q = (p - 0.2) / 0.6
        w = smooth(min(1.0, q / 0.34)) if q < 0.5 else smooth(min(1.0, (1 - q) / 0.34))  # 0 = Hocke, 1 = Stütz
        h, k = lerp(124, 2, w), lerp(138, 2, w)
        legs = {s: ("fk", sag(h, sg, abd=7), sag(h - k, sg, abd=4)) for s, sg in SIDES}
        arms = {s: ("fk", sag(80, sg, abd=6), sag(80, sg, abd=6)) for s, sg in SIDES}
        spec = {"base": PRONE, "arm": arms, "leg": legs, "hand": {s: sag(170, sg, ad=-0.15) for s, sg in SIDES},
                "spine": (lerp(18, 0, w), 0, 0), "neck": (lerp(-10, 4, w), 0, 0),
                "contacts": [[("Wrist", 0.045)], [("Toe", 0.02), ("Ankle", D["ankle"])]], "center_x": 0.0}
        if w > 0.55:
            spec["foot"] = {s: nrm(0, -0.97, 0.22) for s in (L, R)}
            spec["toes"] = {s: nrm(0, -0.2, 1) for s in (L, R)}
        else:
            spec["foot_flat"] = (L, R)
        return spec
    w = smooth(p / 0.2 if p < 0.2 else (1 - p) / 0.2)  # 0 = Stand, 1 = Hocke
    arms = {s: ("fk", sag(lerp(4, 68, w), sg, abd=8), sag(lerp(18, 74, w), sg, abd=6)) for s, sg in SIDES}
    return {"yaw": -90, "pelvis": V(0, 0.2 * w, -0.56 * w * D["pelvis"] / 1.016), "spine": (52 * w, 0, 0),
            "neck": (-20 * w, 0, 0), "arm": arms, "leg": stand_legs(D, bend=V(0, -1, 0)), "contacts": [sole(D)]}


def mountain_climber(p, D):
    a = math.sin(2 * math.pi * p)
    legs, foot = {}, {}
    for s, sg in SIDES:
        k = smooth(max(0.0, a if s == L else -a))
        h = lerp(2, 92, k)
        legs[s] = ("fk", sag(h, sg, abd=3), sag(lerp(2, -18, k), sg, abd=2))
        foot[s] = nrm(0, -0.97, 0.22) if k < 0.2 else sag(lerp(0, -70, k), 1)
    arms = {s: ("fk", sag(80, sg, abd=6), sag(80, sg, abd=6)) for s, sg in SIDES}
    return {"base": PRONE, "arm": arms, "leg": legs, "foot": foot, "hand": {s: sag(170, sg, ad=-0.15) for s, sg in SIDES},
            "toes": {s: nrm(0, -0.2, 1) for s in (L, R)}, "neck": (4, 0, 0),
            "contacts": [[("Wrist", 0.045)], [("Toe", 0.02)]], "center_x": 0.0}


def hip_circles(p, D):
    ph = 2 * math.pi * p
    off = V(0.075 * math.cos(ph), 0.06 * math.sin(ph), -0.03)
    return base_stand(D, pelvis=off, prot=(6 * math.sin(ph), -7 * math.cos(ph), 0),
                      spine=(-6 * math.sin(ph), 9 * math.cos(ph), 0), arm=hip_hands(),
                      leg=stand_legs(D, wide=0.05))


def shoulder_circles(p, D):
    ph = 2 * math.pi * p
    elev, prot_ = 14 * math.sin(ph), 12 * math.cos(ph)
    return base_stand(D, clav={s: (elev, prot_) for s in (L, R)})


# id → Bewegung, Modus, Bilder, Dauer einer Schleife (s), Bildausschnitt, Beschreibung für das neuronale Rendern
UEBUNGEN = {
    "march": {"pose": march, "mode": "loop", "frames": 12, "cycle": 1.2, "text": "marching in place, lifting one knee"},
    "high-knees": {"pose": high_knees, "mode": "loop", "frames": 10, "cycle": 0.8, "text": "doing high knees, running in place"},
    "arm-circles": {"pose": arm_circles, "mode": "loop", "frames": 12, "cycle": 1.6, "text": "doing arm circles with arms stretched out to the sides"},
    "torso-twist": {"pose": torso_twist, "mode": "pingpong", "frames": 7, "cycle": 2.4, "text": "doing standing torso twists"},
    "leg-swings": {"pose": leg_swings, "mode": "pingpong", "frames": 7, "cycle": 1.6, "text": "doing leg swings, arms out for balance"},
    "lunge": {"pose": lunge, "mode": "pingpong", "frames": 7, "cycle": 3.0, "text": "doing a lunge, hands on hips"},
    "side-leg-raise": {"pose": side_leg_raise, "mode": "pingpong", "frames": 6, "cycle": 3.0, "text": "doing a standing side leg raise, hands on hips"},
    "glute-bridge": {"pose": glute_bridge, "mode": "pingpong", "frames": 6, "cycle": 3.0, "text": "doing a glute bridge lying on the floor"},
    "plank": {"pose": plank, "mode": "hold", "frames": 1, "cycle": 1.0, "text": "holding a forearm plank on the floor"},
    "side-plank": {"pose": side_plank, "mode": "hold", "frames": 1, "cycle": 1.0, "text": "holding a side plank on the forearm"},
    "dead-bug": {"pose": dead_bug, "mode": "loop", "frames": 12, "cycle": 6.0, "text": "doing the dead bug exercise lying on the back"},
    "bird-dog": {"pose": bird_dog, "mode": "loop", "frames": 12, "cycle": 6.0, "text": "doing the bird dog exercise on hands and knees"},
    "knee-pushup": {"pose": knee_pushup, "mode": "pingpong", "frames": 6, "cycle": 3.0, "text": "doing a knee push-up on the floor"},
    "wall-pushup": {"pose": wall_pushup, "mode": "pingpong", "frames": 6, "cycle": 3.0, "text": "doing a wall push-up, leaning forward with hands at shoulder height"},
    "lateral-raise": {"pose": lateral_raise, "mode": "pingpong", "frames": 6, "cycle": 3.0, "text": "doing lateral arm raises"},
    "scap-squeeze": {"pose": scap_squeeze, "mode": "pingpong", "frames": 5, "cycle": 3.0, "text": "squeezing the shoulder blades together, elbows bent"},
    "jumping-jack": {"pose": jumping_jack, "mode": "pingpong", "frames": 6, "cycle": 1.0, "text": "doing jumping jacks"},
    "step-jack": {"pose": step_jack, "mode": "loop", "frames": 12, "cycle": 2.0, "text": "doing step jacks, stepping out with arms overhead"},
    "burpee-light": {"pose": burpee, "mode": "loop", "frames": 16, "cycle": 4.0, "text": "doing a step-back burpee"},
    "mountain-climber": {"pose": mountain_climber, "mode": "loop", "frames": 10, "cycle": 1.0, "text": "doing mountain climbers in a high plank"},
    "shadow-boxing": {"pose": shadow_boxing, "mode": "loop", "frames": 12, "cycle": 1.4, "text": "shadow boxing in a boxing stance with fists up"},
    "skater-step": {"pose": skater_step, "mode": "loop", "frames": 12, "cycle": 2.0, "text": "doing skater steps side to side"},
    "cat-cow": {"pose": cat_cow, "mode": "pingpong", "frames": 6, "cycle": 3.0, "text": "doing the cat-cow stretch on hands and knees"},
    "hip-circles": {"pose": hip_circles, "mode": "loop", "frames": 12, "cycle": 2.4, "text": "doing hip circles, hands on hips"},
    "shoulder-circles": {"pose": shoulder_circles, "mode": "loop", "frames": 8, "cycle": 1.6, "text": "doing shoulder rolls, arms relaxed"},
}


def phases(ex):
    n = ex["frames"]
    if ex["mode"] == "hold" or n == 1:
        return [0.0]
    if ex["mode"] == "pingpong":
        return [i / (n - 1) for i in range(n)]
    return [i / n for i in range(n)]
