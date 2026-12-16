import * as THREE from "three";
import { SQUAT_CLIP, clipFile, clipIndex, type ClipMeta } from "../render/trainer-clips";
import { RING_LINE, ringImage, ringRadius } from "../render/trainer-ring";

/** Ein Bildsatz (Kniebeuge oder eine Übung) mit eigener Tafel-Geometrie (Fußmitte im Ursprung). */
interface PhotoSet {
  meta: ClipMeta | null;
  textures: THREE.Texture[];
  loaded: number;
  geometry: THREE.PlaneGeometry | null;
  failed: boolean;
}

type ReadySet = PhotoSet & { meta: ClipMeta; geometry: THREE.PlaneGeometry };

/**
 * Trainer in Fotoqualität: vorab gerenderte Bilder (Cycles + neuronales Nachzeichnen), als Bildtafel an die Stelle des
 * 3D-Trainers gestellt. Kniebeuge: Bild je Tiefe 0–100 % (synchron zu Anleitung und Demo). Übungen: Bildschleife je
 * Übung, erst bei Bedarf geladen. Maßstab: Standhöhe im Bild = Körperhöhe der 3D-Figur; Fußlinie und Fußmitte liegen
 * auf dem Bodenpunkt.
 */
export class TrainerPhoto {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Leuchtring auf dem Boden unter dem Trainer (Größe je Übung, Füße bleiben darin) */
  readonly ring: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Bildtafel + Ring – das kommt in die Szene */
  readonly object = new THREE.Group();
  /** Breite der aktuellen Übung am Boden (m) – liegend etwa eine Körperlänge; für den Kontaktschatten */
  span = 0;
  private readonly sets = new Map<string, PhotoSet>();
  private disposed = false;

  /** `base` = Ordner der Kniebeuge (…/renders/<trainer>/); Übungen liegen in Unterordnern. */
  constructor(private readonly base: string) {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.02, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
    const ringTex = ringImage();
    const tex = ringTex ? new THREE.CanvasTexture(ringTex) : null;
    if (tex) tex.colorSpace = THREE.SRGBColorSpace;
    // Bodenebene: flach hinlegen; Kantenlänge 1 = Ringlinie bei RING_LINE/2 → Skalierung = Radius·2/RING_LINE
    this.ring = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    );
    this.ring.visible = false;
    this.ring.renderOrder = 3;
    this.object.add(this.ring, this.mesh);
    this.set(SQUAT_CLIP);
  }

  private set(clip: string): PhotoSet {
    const known = this.sets.get(clip);
    if (known) return known;
    const set: PhotoSet = { meta: null, textures: [], loaded: 0, geometry: null, failed: false };
    this.sets.set(clip, set);
    const folder = clip === SQUAT_CLIP ? this.base : `${this.base}${clip}/`;
    void fetch(`${folder}meta.json`).then((r) => {
      if (!r.ok) throw new Error(`Trainer-Bilder fehlen (${clip}: ${r.status})`);
      return r.json() as Promise<ClipMeta>;
    }).then((meta) => {
      if (this.disposed) return;
      const loader = new THREE.TextureLoader();
      set.textures = meta.frames.map((f) => loader.load(`${folder}${clipFile(clip, f)}`, () => { set.loaded++; }));
      for (const t of set.textures) {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
      }
      // Tafel so verschieben, dass die Fußmitte im Ursprung steht (Ursprung = Bodenpunkt des Trainers).
      // Bild-y zählt von oben: Fußlinie liegt in Tafelkoordinaten bei 0,5 − feetY/h → um das Gegenteil verschieben
      const [w, h] = meta.size;
      set.geometry = new THREE.PlaneGeometry(1, 1).translate(0.5 - meta.anchorX / w, meta.feetY / h - 0.5, 0);
      set.meta = meta;
    }).catch((error: unknown) => {
      set.failed = true;
      if (clip === SQUAT_CLIP) console.warn("Arena: Trainer-Bilder nicht ladbar – 3D-Trainer bleibt", error);
    });
    return set;
  }

  private static isReady(set: PhotoSet | undefined): set is ReadySet {
    return !!set?.meta && !!set.geometry && set.loaded === set.textures.length && set.textures.length > 0;
  }

  /** Übung (bzw. Kniebeuge) vorladen; true, sobald sie gezeigt werden kann – oder feststeht, dass es sie nicht gibt. */
  prepare(clip: string): boolean {
    const set = this.set(clip);
    return set.failed || TrainerPhoto.isReady(set);
  }

  /** Bereit, sobald die Kniebeuge geladen ist (vorher bleibt der 3D-Trainer sichtbar). */
  get ready(): boolean {
    return TrainerPhoto.isReady(this.sets.get(SQUAT_CLIP));
  }

  /**
   * Kniebeuge-Bild zur Tiefe zeigen und aufstellen. `ground` = Bodenpunkt des Trainers, `standHeight` = Körperhöhe (m),
   * `light` = Raumfarbe für eine leichte Anpassung an andere Räume als das Core Studio.
   */
  update(flex: number, ground: THREE.Vector3, standHeight: number, camera: THREE.Camera, light?: THREE.Color, flip = false, leftBound?: number): void {
    const set = this.sets.get(SQUAT_CLIP);
    if (!TrainerPhoto.isReady(set)) return;
    const { frames } = set.meta;
    const target = Math.max(0, Math.min(100, flex));
    let best = 0;
    for (let i = 1; i < frames.length; i++) if (Math.abs(frames[i]! - target) < Math.abs(frames[best]! - target)) best = i;
    this.show(set, best, ground, standHeight, camera, light, flip, leftBound);
  }

  /** Übungs-Schleife zur Bewegungszeit `ms` zeigen (lädt sie beim ersten Mal); false, solange die Bilder fehlen. */
  updateClip(clip: string, ms: number, ground: THREE.Vector3, standHeight: number, camera: THREE.Camera, light?: THREE.Color, flip = false, leftBound?: number): boolean {
    const set = this.set(clip);
    if (!TrainerPhoto.isReady(set)) return false;
    this.show(set, clipIndex(set.meta, ms), ground, standHeight, camera, light, flip, leftBound);
    return true;
  }

  private show(set: ReadySet, index: number, ground: THREE.Vector3, standHeight: number, camera: THREE.Camera, light: THREE.Color | undefined, flip: boolean, leftBound?: number): void {
    const material = this.mesh.material;
    if (this.mesh.geometry !== set.geometry) this.mesh.geometry = set.geometry;
    if (material.map !== set.textures[index]) {
      material.map = set.textures[index]!;
      material.needsUpdate = true;
    }
    const { size, standPx } = set.meta;
    const metres = standHeight / standPx;
    // flip: gespiegelt (um die Fußmitte), damit Trainer und Spieler in dieselbe Richtung schauen
    this.mesh.scale.set(size[0] * metres * (flip ? -1 : 1), size[1] * metres, 1);
    this.span = size[0] * metres * 0.9;
    this.mesh.position.copy(ground);
    // parallel zur Bildebene der Kamera stellen (nur um die Hochachse – die Figur bleibt aufrecht). Zur Kamera-*Position*
    // gedreht lag das von der Bildmitte abgewandte Tafelende tiefer im Raum, also höher im Bild: bei liegenden Übungen
    // hingen Füße bzw. Knie sichtbar über dem Boden.
    facePlane(this.mesh, camera);
    this.keepInView(set.meta, camera, leftBound);
    // Ring unter die Fußmitte (nach dem seitlichen Einpassen), knapp über dem Boden
    const d = (ringRadius(set.meta) * standHeight * 2) / RING_LINE;
    this.ring.scale.set(d, 1, d);
    this.ring.position.set(this.mesh.position.x, ground.y + 0.012, this.mesh.position.z);
    this.ring.visible = !!this.ring.material.map;
    material.color.set(0xffffff);
    if (light) material.color.lerp(light, 0.12);
    this.mesh.visible = true;
  }

  /**
   * Breite Übungen (liegend, Ausfallschritt) ragen sonst über den Bildrand: Tafel seitlich verschieben, bis die
   * Hülle aller Bilder der Übung (= meta.size) und der Leuchtring darunter im Bild liegen. Gleiche Hülle für alle
   * Bilder → kein Ruckeln. `leftBound` = Bildschirm-x (−1…1), links davon steht der Spieler.
   */
  private keepInView(meta: ClipMeta, camera: THREE.Camera, leftBound?: number): void {
    const limit = 0.96;
    const m = this.mesh;
    const x0 = -meta.anchorX / meta.size[0];
    // Tafelkoordinaten: Fußlinie bei y = 0, oberer Bildrand bei feetY/h → Höhe etwa der Körpermitte
    const y = 0.4 * (meta.feetY / meta.size[1]);
    // Ringradius in Tafelbreiten (Tafel = size[0] px, Ring = ringRadius Standhöhen = ringRadius·standPx px)
    const r = (ringRadius(meta) * 1.1 * meta.standPx) / meta.size[0]; // +10 % für den Schein außerhalb der Linie
    const at = (x: number, yy: number) => m.localToWorld(new THREE.Vector3(x, yy, 0));
    const ndc = (p: THREE.Vector3) => p.clone().project(camera).x;
    const extent = () => {
      m.updateMatrixWorld();
      const pts = [at(x0, y), at(x0 + 1, y), at(-r, 0), at(r, 0)].map((p) => ({ p, n: ndc(p) }));
      pts.sort((u, v) => u.n - v.n);
      return { lo: pts[0]!.p, hi: pts[pts.length - 1]!.p, nlo: pts[0]!.n, nhi: pts[pts.length - 1]!.n };
    };
    let { lo, hi, nlo, nhi } = extent();
    // Platz rechts neben dem Spieler zu schmal (liegende Übungen im Hochformat): auf dem Boden nach hinten rücken, bis
    // Figur und Ring hineinpassen – weiter weg wirkt sie kleiner, statt seitlich in den Spieler zu ragen
    const left = leftBound ?? -limit;
    for (let i = 0; i < 3 && nhi - nlo > limit - left + 1e-3; i++) {
      const k = (nhi - nlo) / (limit - left);
      const cam = new THREE.Vector3(camera.position.x, m.position.y, camera.position.z);
      m.position.sub(cam).multiplyScalar(k).add(cam);
      facePlane(m, camera);
      ({ lo, hi, nlo, nhi } = extent());
    }
    if (nhi - nlo >= limit - left + 0.05) return; // immer noch zu breit – nichts zu retten
    const over = nhi > limit ? limit - nhi : nlo < left ? left - nlo : 0;
    if (!over) return;
    // Bildschirm-x je Meter entlang der Tafel-Waagerechten (lo/hi können auf verschiedener Höhe liegen: nur waagerecht
    // verschieben), ausgerichtet zur Seite steigender Bildschirm-x
    const side = at(1, 0).sub(at(0, 0)).setY(0).normalize();
    if (ndc(at(0, 0).add(side)) < ndc(at(0, 0))) side.negate();
    const probe = over < 0 ? hi : lo;
    const perMetre = ndc(probe.clone().add(side)) - ndc(probe);
    if (!(Math.abs(perMetre) > 1e-6)) return;
    m.position.addScaledVector(side, over / perMetre);
  }

  hide(): void {
    this.mesh.visible = false;
    this.ring.visible = false;
  }

  dispose(): void {
    this.disposed = true;
    const own = new Set<THREE.BufferGeometry>([this.mesh.geometry]);
    for (const set of this.sets.values()) {
      set.textures.forEach((t) => t.dispose());
      if (set.geometry) own.add(set.geometry);
    }
    own.forEach((g) => g.dispose());
    this.mesh.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.map?.dispose();
    this.ring.material.dispose();
  }
}

const viewDir = new THREE.Vector3();

/** Tafel um die Hochachse so drehen, dass sie parallel zur Bildebene steht (Normale = Gegenrichtung der Blickrichtung). */
function facePlane(mesh: THREE.Object3D, camera: THREE.Camera): void {
  camera.getWorldDirection(viewDir);
  mesh.rotation.set(0, Math.atan2(-viewDir.x, -viewDir.z), 0);
}
