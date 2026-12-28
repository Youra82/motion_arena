"""Takt der Schleifen setzen (nach zwischenbilder.py): Dauer einer Wiederholung und Haltezeit in der
Endstellung. Aufruf: python tools/figuren/takt.py  (ändert cycle/hold in den meta.json, Bilder bleiben)"""
import json
import os

R = os.path.join(os.path.dirname(__file__), "../../apps/mobile-web/public/arena/renders/lukas")
TAKT = {  # Übung: (Dauer s, davon Halten s)
    "half-squat": (3.0, 0.3), "glute-bridge": (5.0, 1.2), "single-leg-bridge": (4.2, 0.6), "side-plank": (4.5, 0),
    "fire-hydrant": (3.4, 0.2), "v-up": (3.8, 0.2), "greatest-stretch": (6.0, 1.0),
    "hollow-hold": (12, 8.5), "down-dog": (12, 7), "inchworm": (8, 0.3), "cat-cow": (5, 1.0),
    "heel-touch": (3.6, 0),  # Rundlauf: links und rechts
}
YOGA = """mountain-pose warrior-one warrior-two triangle-pose side-angle tree-pose chair-pose goddess boat-pose pigeon-pose
seated-twist camel-pose seated-fold dancer-pose garland-pose child-pose""".split()
TAKT.update({u: (15, 8) for u in YOGA})
# Blick von schräg oben: Bodenlinie zwischen vorderem Fuß und Hüfte (Clip-Pixel), sonst scheint der Trainer zu schweben
LINIE = {"heel-touch": 352}
# Ausgangslage: Rundläufe beginnen mit diesem Bild (Nummer der Datei) – hier wird die Seite gewechselt
BEGINN = {"leg-swings": 5, "lateral-lunge": 64, "standing-scale": 90}
for u, bild in BEGINN.items():
    p = f"{R}/{u}/meta.json"
    m = json.load(open(p, encoding="utf8"))
    i = m["frames"].index(bild)
    m["frames"] = m["frames"][i:] + m["frames"][:i]
    json.dump(m, open(p, "w", encoding="utf8"))
    print(f"{u}: beginnt mit Bild {bild}")
for u, (cycle, hold) in TAKT.items():
    p = f"{R}/{u}/meta.json"
    if not os.path.exists(p):
        print("fehlt", u)
        continue
    m = json.load(open(p, encoding="utf8"))
    if m["mode"] != "pingpong" and hold:
        print("keine Hin-und-zurück-Schleife", u)
        continue
    m["cycle"] = cycle
    if u in LINIE:
        m["feetY"] = LINIE[u]
    m.pop("hold", None)
    if hold:
        m["hold"] = hold
    json.dump(m, open(p, "w", encoding="utf8"))
    print(f"{u}: {len(m['frames'])} Bilder, {cycle} s, hält {hold} s")
