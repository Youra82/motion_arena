import * as THREE from "three";
import { noteTrainerLeft } from "../render/beside-layout";
import { SQUAT_CLIP, WIDEST_CLIP, WIDEST_SHARE, clipFile, clipIndex, groundAt, type ClipMeta } from "../render/trainer-clips";
import { RING_LINE, ringImage, ringRadius } from "../render/trainer-ring";

/** Ein Bildsatz (Kniebeuge oder eine Übung) mit eigener Tafel-Geometrie (Fußmitte im Ursprung). */
interface PhotoSet {
  meta: ClipMeta | null;
  textures: THREE.Texture[];
  loaded: number;
  geometry: THREE.PlaneGeometry | null;
  failed: boolean;
  /** Bildzeile, auf der die Figur tatsächlich aufliegt (gemessen, sobald alle Bilder da sind) */
  contactY?: number;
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
  /** Spiegelbild im Boden (Stärke je Raum) und Kontaktschatten genau dort, wo Füße, Knie oder Hände aufliegen */
  private readonly mirror: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly look = { rim: { value: new THREE.Color(0xffffff) }, texel: { value: new THREE.Vector2() } };
  /** Bildtafel + Ring + Spiegelbild – das kommt in die Szene */
  readonly object = new THREE.Group();
  /** Breite der aktuellen Übung am Boden (m) – liegend etwa eine Körperlänge; für den Kontaktschatten */
  span = 0;
  /** Spiegelung des Bodens im aktuellen Raum (0 = matt) */
  reflect = 0;
  /** Sichtbarkeit beim Seitenwechsel (1 = ganz) */
  fade = 1;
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
    // Kantenlicht in der Raumfarbe: Der Trainer wirkt vom Raum beleuchtet statt ausgeschnitten
    this.mesh.material.customProgramCacheKey = () => "trainer-photo-rim";
    this.mesh.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.look);
      shader.fragmentShader = `uniform vec3 rim; uniform vec2 texel;\n${shader.fragmentShader}`.replace("#include <map_fragment>", `
        #include <map_fragment>
        float inside = min(min(texture2D(map, vMapUv + texel * vec2(5., 0.)).a, texture2D(map, vMapUv - texel * vec2(5., 0.)).a),
          texture2D(map, vMapUv + texel * vec2(0., 5.)).a);
        diffuseColor.rgb += rim * (1. - inside) * .34;`);
    };
    this.mirror = new THREE.Mesh(this.mesh.geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      uniforms: { map: { value: null }, texel: this.look.texel, feet: { value: 0 }, perStand: { value: 1 }, strength: { value: 0 }, fade: { value: 1 } },
      vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      // Je weiter vom Fuß entfernt, desto unschärfer und schwächer – wie auf poliertem Beton
      fragmentShader: `uniform sampler2D map; uniform vec2 texel; uniform float feet; uniform float perStand; uniform float strength; uniform float fade; varying vec2 at;
        void main() {
          float d = max(0., (at.y - feet) * perStand);
          vec2 r = texel * (1.5 + 26. * d);
          vec4 sum = vec4(0.);
          for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
            vec4 c = texture2D(map, at + r * vec2(float(x) * .5, float(y)));
            sum += vec4(c.rgb * c.a, c.a);
          }
          sum /= 25.;
          float mirror = sum.a * strength * exp(-2.6 * d) * (1. - smoothstep(.55, 1., d));
          // nahe der Fußlinie steht nur die Silhouette der aufliegenden Körperteile → dunkler Kontakt
          float contact = sum.a * .85 * (1. - smoothstep(0., .075, d));
          float a = contact + mirror * (1. - contact);
          gl_FragColor = vec4(sum.rgb / max(sum.a, .001) * mirror * (1. - contact) / max(a, .001), a * fade);
          #include <colorspace_fragment>
        }`,
    }));
    this.mirror.visible = false;
    this.mirror.renderOrder = 2;
    this.object.add(this.mirror, this.ring, this.mesh);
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
  updateClip(clip: string, ms: number, ground: THREE.Vector3, standHeight: number, camera: THREE.Camera, light?: THREE.Color, flip = false, leftBound?: number, back = false): boolean {
    const set = this.set(clip);
    if (!TrainerPhoto.isReady(set)) return false;
    this.show(set, clipIndex(set.meta, ms, back), ground, standHeight, camera, light, flip, leftBound);
    return true;
  }

  private shown: ReadySet | null = null;
  /** Bodenpunkt unter ihm (auf dem Weg wandert er vom Stand zur Übung) */
  readonly ground = new THREE.Vector3();

  private show(set: ReadySet, index: number, ground: THREE.Vector3, standHeight: number, camera: THREE.Camera, light: THREE.Color | undefined, flip: boolean, leftBound?: number): void {
    const material = this.mesh.material;
    if (this.shown !== set) {
      // Grafikspeicher der vorigen Übung freigeben (eine Übung belegt bis zu ~150 MB); die Bilder selbst bleiben geladen
      for (const t of this.shown?.textures ?? []) t.dispose();
      this.shown = set;
    }
    if (this.mesh.geometry !== set.geometry) this.mesh.geometry = set.geometry;
    if (material.map !== set.textures[index]) {
      material.map = set.textures[index]!;
      material.needsUpdate = true;
    }
    const { size, standPx } = set.meta;
    const metres = standHeight / standPx;
    // flip: gespiegelt (um die Fußmitte), damit Trainer und Spieler in dieselbe Richtung schauen
    // Weg Stand → Ausgangslage: aufstellen wie die Übung selbst (deren Maße), damit er dabei nicht zur Seite rückt
    const place = set.meta.place ?? set.meta;
    const placeMetres = standHeight / place.standPx;
    const side = flip ? -1 : 1;
    this.mesh.scale.set(place.size[0] * placeMetres * side, place.size[1] * placeMetres, 1);
    const under = groundAt(set.meta, index);
    // Kontaktschatten: über die Körperlänge der Übung selbst (nicht über die Aufstellung samt Weg)
    this.span = ringRadius(place, under.p) * standHeight * 2 * 0.9;
    this.mesh.position.copy(ground);
    // parallel zur Bildebene der Kamera stellen (nur um die Hochachse – die Figur bleibt aufrecht). Zur Kamera-*Position*
    // gedreht lag das von der Bildmitte abgewandte Tafelende tiefer im Raum, also höher im Bild: bei liegenden Übungen
    // hingen Füße bzw. Knie sichtbar über dem Boden.
    facePlane(this.mesh, camera);
    this.keepInView(place, camera, leftBound);
    this.mesh.scale.set(size[0] * metres * side, size[1] * metres, 1);
    // Ring unter die Fußmitte (nach dem seitlichen Einpassen), knapp über dem Boden
    this.ground.copy(this.mesh.position).addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(this.mesh.quaternion), under.x * standHeight * side);
    const d = (ringRadius(place, under.p) * standHeight * 2) / RING_LINE;
    this.ring.scale.set(d, 1, d);
    this.ring.position.set(this.ground.x, ground.y + 0.012, this.ground.z);
    this.ring.visible = !!this.ring.material.map;
    material.color.set(0xffffff);
    material.opacity = this.fade;
    if (light) material.color.lerp(light, 0.12);
    this.look.rim.value.set(light ?? 0xffffff);
    this.look.texel.value.set(1 / size[0], 1 / size[1]);
    this.mesh.visible = true;
    const u = this.mirror.material.uniforms;
    this.mirror.geometry = set.geometry;
    // gespiegelt wird an der echten Auflagelinie – liegt sie über der Fußlinie, bliebe sonst eine Lücke (wirkt schwebend)
    set.contactY ??= contactLine(set.textures.map((t) => t.image as CanvasImageSource), set.meta);
    this.mirror.position.copy(this.mesh.position);
    this.mirror.position.y += 2 * (set.meta.feetY - set.contactY) * metres;
    this.mirror.rotation.copy(this.mesh.rotation);
    this.mirror.scale.set(this.mesh.scale.x, -this.mesh.scale.y, 1);
    u.map!.value = set.textures[index]!;
    u.feet!.value = 1 - set.contactY / size[1];
    u.perStand!.value = size[1] / standPx;
    u.strength!.value = this.reflect;
    u.fade!.value = this.fade;
    this.mirror.visible = true;
  }

  /**
   * Einheitliche Körpergröße: Der Trainer steht für jede Übung gleich weit hinten – so weit, dass auch die breiteste
   * Übung (WIDEST_CLIP) neben den Spieler passt. Danach rückt die Tafel nur noch seitlich, bis die Hülle aller Bilder
   * der Übung (= meta.size) und der Leuchtring im Bild liegen. Gleiche Hülle für alle Bilder → kein Ruckeln.
   * `leftBound` = Bildschirm-x (−1…1), links davon steht der Spieler.
   */
  private keepInView(meta: NonNullable<ClipMeta["place"]>, camera: THREE.Camera, leftBound?: number): void {
    const limit = 0.96;
    const m = this.mesh;
    const x0 = -meta.anchorX / meta.size[0];
    // Tafelkoordinaten: Fußlinie bei y = 0, oberer Bildrand bei feetY/h → Höhe etwa der Körpermitte
    const y = 0.4 * (meta.feetY / meta.size[1]);
    // Ringradius in Tafelbreiten (Tafel = size[0] px, Ring = ringRadius Standhöhen = ringRadius·standPx px)
    const r = (ringRadius(meta) * 1.08 * meta.standPx) / meta.size[0]; // +8 % für den Schein außerhalb der Linie
    const at = (x: number, yy: number) => m.localToWorld(new THREE.Vector3(x, yy, 0));
    const ndc = (p: THREE.Vector3) => p.clone().project(camera).x;
    // Hochformat: fester Anteil der Bildbreite (liegend reicht er dann bis hinter den Spieler), quer: rechts neben ihm
    const portrait = camera instanceof THREE.PerspectiveCamera && camera.aspect < 1;
    const span = portrait ? 2 * WIDEST_SHARE : limit - (leftBound ?? -limit);
    const widest = (WIDEST_CLIP * meta.standPx) / meta.size[0]; // in Tafelbreiten
    for (let i = 0; i < 3; i++) {
      m.updateMatrixWorld();
      const k = Math.abs(ndc(at(widest / 2, 0)) - ndc(at(-widest / 2, 0))) / span;
      if (k <= 1 + 1e-3) break;
      const cam = new THREE.Vector3(camera.position.x, m.position.y, camera.position.z);
      m.position.sub(cam).multiplyScalar(k).add(cam);
      facePlane(m, camera);
    }
    m.updateMatrixWorld();
    const pts = [at(x0, y), at(x0 + 1, y), at(-r, 0), at(r, 0)].map((p) => ({ p, n: ndc(p) })).sort((u, v) => u.n - v.n);
    const lo = pts[0]!.p, hi = pts[pts.length - 1]!.p, nlo = pts[0]!.n, nhi = pts[pts.length - 1]!.n;
    if (nhi - nlo >= 2 * limit) return; // breiter als das Bild – nichts zu retten
    const over = nhi > limit ? limit - nhi : nlo < -limit ? -limit - nlo : 0;
    const edge = Math.min(ndc(at(x0, y)), ndc(at(x0 + 1, y)));
    noteTrainerLeft((edge + over + 1) / 2);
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
    this.mirror.visible = false;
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
    this.mirror.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.map?.dispose();
    this.ring.material.dispose();
  }
}

/** Median der tiefsten sichtbaren Bildzeile (Stichprobe), höchstens 4 % der Standhöhe über der Fußlinie (Sprünge zählen nicht). */
function contactLine(images: CanvasImageSource[], meta: ClipMeta): number {
  const [w, h] = meta.size;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return meta.feetY;
  const top = Math.max(0, Math.floor(meta.feetY - meta.standPx * 0.04));
  const rows = Math.min(h, Math.ceil(meta.feetY) + 1) - top;
  if (rows < 1) return meta.feetY;
  const found: number[] = [];
  const step = Math.max(1, Math.floor(images.length / 6));
  for (let i = 0; i < images.length; i += step) {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(images[i]!, 0, 0, w, h);
    const { data } = ctx.getImageData(0, top, w, rows);
    let row = rows - 1;
    for (; row > 0; row--) {
      let solid = 0;
      for (let x = 0; x < w; x++) if (data[(row * w + x) * 4 + 3]! > 128) solid++;
      if (solid > w * 0.012) break;
    }
    found.push(top + row + 1);
  }
  return Math.min(meta.feetY, found.sort((a, b) => a - b)[found.length >> 1]!);
}

const viewDir = new THREE.Vector3();

/** Tafel um die Hochachse so drehen, dass sie parallel zur Bildebene steht (Normale = Gegenrichtung der Blickrichtung). */
function facePlane(mesh: THREE.Object3D, camera: THREE.Camera): void {
  camera.getWorldDirection(viewDir);
  mesh.rotation.set(0, Math.atan2(-viewDir.x, -viewDir.z), 0);
}
