/**
 * NUR ENTWICKLUNG (nicht im App-Bundle): rendert die Lichtfigur der Arena freigestellt als Vorschaubild je Ansicht –
 * dieselbe 3D-Figur und dieselben Materialien wie im Training. Aufruf über scripts/render-look-figures.cjs.
 */
import * as THREE from "three";
import { LM } from "@motion-arena/shared";
import { ArenaThree } from "../arena/arena-three";
import { trainedLevel } from "../program/muscles";
import { roomById } from "../render/rooms";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const ZONES = ["wadeL", "wadeR", "oberschenkelL", "oberschenkelR", "gesaessL", "gesaessR", "rumpf", "schulterL", "schulterR", "armL", "armR"] as const;
export const LOOK_IMAGES = ["hologramm", "muskel", "zonen", "gitter", "skelett"] as const;

export async function looks(id: string, width: number, height: number): Promise<Record<string, string>> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: true });
  if (!gl) throw new Error("kein WebGL2");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const a = new ArenaThree(canvas, gl) as any;
  a.loadFigure("player", id);
  const room = { room: "loft", studioRoom: roomById("core-studio") };
  for (let i = 0; i < 400; i++) {
    a.useRoom(room);
    if (a.environment.coreLightReady && a.trainer && a.player && a.figureId.player === id && !a.figureLoading.player) break;
    await wait(50);
  }
  if (a.figureId.player !== id) throw new Error(`Figur ${id} nicht geladen`);
  a.useRoom(room);
  const rig = a.player;
  rig.root.position.set(0, 0, 0);
  rig.root.rotation.y = 0.32;
  rig.pose(0);
  if (a.playerHair) a.playerHair.visible = false;
  rig.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rig.root);
  const centre = box.getCenter(new THREE.Vector3());
  const tall = box.max.y - box.min.y;
  const camera: THREE.PerspectiveCamera = a.camera;
  camera.fov = 24;
  camera.aspect = width / height;
  camera.position.set(centre.x, centre.y + tall * 0.08, centre.z + (tall * 0.56) / Math.tan(THREE.MathUtils.degToRad(12)));
  camera.lookAt(centre);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const renderer: THREE.WebGLRenderer = a.renderer;
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);

  const pixels = (color: string) => {
    a.scene.background = new THREE.Color(color);
    for (const child of a.scene.children as THREE.Object3D[]) {
      if (child !== rig.root && !(child instanceof THREE.Light)) child.visible = false;
    }
    renderer.render(a.scene, camera);
    const copy = document.createElement("canvas");
    copy.width = width;
    copy.height = height;
    const ctx = copy.getContext("2d")!;
    ctx.drawImage(canvas, 0, 0);
    return ctx.getImageData(0, 0, width, height);
  };

  const speeds = new Map<number, number>([
    [LM.LEFT_KNEE, 1.7], [LM.RIGHT_KNEE, 1.7], [LM.LEFT_HIP, 1], [LM.RIGHT_HIP, 1], [LM.LEFT_ANKLE, 0.2], [LM.RIGHT_ANKLE, 0.2],
    [LM.LEFT_SHOULDER, 0.7], [LM.RIGHT_SHOULDER, 0.7], [LM.LEFT_ELBOW, 0.5], [LM.RIGHT_ELBOW, 0.5], [LM.LEFT_WRIST, 0.3], [LM.RIGHT_WRIST, 0.3],
  ]);
  const out: Record<string, string> = {};
  for (const mode of LOOK_IMAGES) {
    const analytic = mode === "muskel" || mode === "zonen" || mode === "gitter";
    if (analytic) a.analysisMaterial.update({ mode, v: { mirror: false }, speeds, bodyLoad: { zones: Object.fromEntries(ZONES.map((zone) => [zone, { level: trainedLevel("squat", zone) }])) } });
    for (const part of a.playerParts) part.mesh.material = analytic ? a.analysisMaterial : mode === "skelett" ? a.green : part.hologram;
    for (const shoe of a.playerShoes) for (const part of shoe.children) {
      if (part instanceof THREE.Mesh) part.material = mode === "skelett" || mode === "gitter" ? a.green : a.shoeHologram;
    }
    // Vor Schwarz und vor Weiß gezeichnet ergibt die genaue Durchsichtigkeit
    const black = pixels("#000000");
    const white = pixels("#ffffff");
    for (let i = 0; i < black.data.length; i += 4) {
      const alpha = 1 - Math.max(0, white.data[i]! - black.data[i]!, white.data[i + 1]! - black.data[i + 1]!, white.data[i + 2]! - black.data[i + 2]!) / 255;
      for (let c = 0; c < 3; c++) black.data[i + c] = alpha > 0.004 ? Math.min(255, black.data[i + c]! / alpha) : 0;
      black.data[i + 3] = alpha * 255;
    }
    const cut = document.createElement("canvas");
    cut.width = width;
    cut.height = height;
    const ctx = cut.getContext("2d")!;
    ctx.putImageData(black, 0, 0);
    if (mode === "skelett") a.drawRigSkeleton(ctx, rig, width, height);
    out[mode] = cut.toDataURL("image/webp", 0.86);
  }
  a.dispose();
  return out;
}
