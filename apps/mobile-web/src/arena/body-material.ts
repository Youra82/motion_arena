import { LM } from "@motion-arena/shared";
import type { LoadLevel, ZoneId } from "@motion-arena/motion-scoring";
import { Color, Matrix4, MeshStandardMaterial, Vector3, type SkinnedMesh } from "three";
import type { ArenaFrame } from "./arena-scene";

const segments: ReadonlyArray<readonly [ZoneId, number, number]> = [
  ["wadeL", LM.LEFT_KNEE, LM.LEFT_ANKLE], ["wadeR", LM.RIGHT_KNEE, LM.RIGHT_ANKLE],
  ["oberschenkelL", LM.LEFT_HIP, LM.LEFT_KNEE], ["oberschenkelR", LM.RIGHT_HIP, LM.RIGHT_KNEE],
  ["gesaessL", LM.LEFT_HIP, LM.LEFT_HIP], ["gesaessR", LM.RIGHT_HIP, LM.RIGHT_HIP],
  ["rumpf", LM.LEFT_HIP, LM.RIGHT_SHOULDER],
  ["schulterL", LM.LEFT_SHOULDER, LM.LEFT_ELBOW], ["schulterR", LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW],
  ["armL", LM.LEFT_ELBOW, LM.LEFT_WRIST], ["armR", LM.RIGHT_ELBOW, LM.RIGHT_WRIST],
];
/** Gegenseite je Segment (für das Spiegelbild). */
const OTHER_SIDE = [1, 0, 3, 2, 5, 4, 6, 8, 7, 10, 9];

/** Zone ohne Belastungsanzeige (Hände, Finger, Füße, Kopf) bzw. Gesäß, das sich nach der Körperseite teilt. */
const NEUTRAL = 11;
const GLUTE = 12;
/** Schlüsselbein-Knochen: trägt Brust/oberen Rücken (→ Rumpf) und zum Arm hin die Schulter. */
const CLAVICLE = 13;
const MAX_BONES = 96;

/**
 * Belastungszone eines Knochens (Index in `segments`). Hände, Finger, Füße und Kopf tragen keine Muskelbelastung
 * der Übungen – sie bleiben neutral (früher färbten sich die Handflächen mit dem Unterarm, weil die Zonen nach
 * der Raumposition im Ruhezustand eingeteilt wurden).
 */
export function boneZone(name: string): number {
  const side = /^Left/.test(name) ? 0 : /^Right/.test(name) ? 1 : -1;
  if (/Hand|Thumb|Index|Middle|Ring|Pinky|Finger|Foot|Toe|Head|Neck|Eye|Jaw/i.test(name)) return NEUTRAL;
  if (side >= 0 && /UpLeg$/.test(name)) return 2 + side;
  if (side >= 0 && /Leg$/.test(name)) return side;
  if (side >= 0 && /ForeArm$/.test(name)) return 9 + side;
  if (side >= 0 && /(Arm|Shoulder)$/.test(name)) return 7 + side;
  if (name === "Hips") return GLUTE;
  if (/Spine/i.test(name)) return 6;
  return NEUTRAL;
}

const loadColors: Record<LoadLevel, Color> = {
  // gering = Hologramm mit einem Hauch Türkis, unsicher = schwarz: dort bleibt nur das blaue Hologramm
  gering: new Color("#0e4642"), mittel: new Color("#ffb01c"), hoch: new Color("#ff3218"), unsicher: new Color(0, 0, 0),
};
const still = new Color("#00baab");
const active = new Color("#acec26");
const brisk = new Color("#ffac17");
const fast = new Color("#ff3d22");

export class BodyMaterial extends MeshStandardMaterial {
  private readonly colors = segments.map(() => new Color());
  private readonly mode = { value: 0 };
  /** Knochen → Zone der gebundenen Figur. */
  private readonly zones = { value: new Float32Array(MAX_BONES).fill(NEUTRAL) };

  /** Ruhehaltung der Figur: Hüfthöhe, Übergangsbreite, Schultergelenk-Abstand von der Mitte. */
  private readonly build = { value: new Vector3(1, 0.05, 0.18) };

  constructor() {
    super({ color: "#117575", roughness: 0.31, transparent: true, opacity: 0.92 });
    this.onBeforeCompile = (shader) => {
      shader.uniforms.zoneColors = { value: this.colors };
      shader.uniforms.displayMode = this.mode;
      shader.uniforms.boneZones = this.zones;
      shader.uniforms.build = this.build;
      // Zonenfarbe aus den Hautgewichten: jeder Knochen trägt die Farbe seiner Zone, Übergänge folgen der Haut.
      shader.vertexShader = `varying vec3 rigPoint;
        varying vec3 zoneSignal;
        uniform vec3 zoneColors[11];
        uniform float boneZones[${MAX_BONES}];
        uniform vec3 build;
        vec3 zoneOf(float bone, vec3 at) {
          float x = at.x;
          int z = int(boneZones[int(bone)] + .5);
          if (z == ${NEUTRAL}) return vec3(0.);
          if (z == ${GLUTE}) return mix(mix(zoneColors[5], zoneColors[4], smoothstep(-.025,.025,x)), zoneColors[6], smoothstep(build.x, build.x + build.y, at.y));
          if (z >= ${CLAVICLE}) return mix(zoneColors[6], zoneColors[z - ${CLAVICLE} + 7], smoothstep(build.z * .62, build.z * .92, abs(x)));
          return zoneColors[z];
        }
        ${shader.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
        rigPoint = position;
        #ifdef USE_SKINNING
          zoneSignal = zoneOf(skinIndex.x, position) * skinWeight.x + zoneOf(skinIndex.y, position) * skinWeight.y
                     + zoneOf(skinIndex.z, position) * skinWeight.z + zoneOf(skinIndex.w, position) * skinWeight.w;
        #else
          zoneSignal = vec3(0.);
        #endif`);
      shader.fragmentShader = `varying vec3 rigPoint; varying vec3 zoneSignal; uniform float displayMode;\n${shader.fragmentShader}`
        .replace("#include <opaque_fragment>", `
          float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.8);
          vec3 grid = abs(fract(rigPoint * vec3(28.,26.,29.) + .5) - .5);
          float bands = 1. - smoothstep(.018,.065,min(grid.y,min(grid.x,grid.z)));
          if (displayMode > 1.5) {
            outgoingLight = outgoingLight * .45 + vec3(.25,.88,.025) * (rim * .62 + bands * .75);
          } else {
            // Hologramm wie in der Arena; beanspruchte Muskeln glühen darin in ihrer Stufenfarbe
            float line = .72 + .28 * sin(gl_FragCoord.y * 2.06);
            vec3 glass = outgoingLight * .53 + vec3(.014,.10,.22) * line + vec3(.10,1.02,1.94) * rim;
            float load = clamp(max(zoneSignal.r, zoneSignal.g) * 1.25, 0., 1.);
            float relief = .45 + .75 * clamp(dot(outgoingLight, vec3(.33)) * 2.4, 0., 1.);
            vec3 lit = zoneSignal * (.75 * relief * line + .55 * rim);
            outgoingLight = mix(glass, lit, load);
            diffuseColor.a = mix(diffuseColor.a * (.80 + rim * .20), 1., load * .8);
          }
          #include <opaque_fragment>
        `);
    };
  }

  /** Knochen-Zonen der Figur übernehmen, die dieses Material trägt. */
  bind(mesh: SkinnedMesh): void {
    this.zones.value.fill(NEUTRAL);
    const rest = new Map<string, Vector3>();
    mesh.skeleton.bones.slice(0, MAX_BONES).forEach((bone, i) => {
      const clavicle = /^(Left|Right)Shoulder$/.exec(bone.name);
      this.zones.value[i] = clavicle ? CLAVICLE + (clavicle[1] === "Left" ? 0 : 1) : boneZone(bone.name);
      // Gelenkpunkt in den Koordinaten der ungebeugten Haut
      const inverse = mesh.skeleton.boneInverses[i];
      if (inverse) rest.set(bone.name, new Vector3().applyMatrix4(new Matrix4().copy(inverse).invert()).applyMatrix4(mesh.bindMatrixInverse));
    });
    const [hips, thigh, arm] = [rest.get("Hips"), rest.get("LeftUpLeg"), rest.get("LeftArm")];
    if (hips && thigh && arm) {
      const torso = arm.y - thigh.y;
      this.build.value.set(Math.max(hips.y, thigh.y) + torso * 0.06, torso * 0.12, Math.abs(arm.x));
    }
  }

  update(frame: ArenaFrame): void {
    this.mode.value = frame.mode === "gitter" ? 2 : 0;
    if (this.mode.value === 2) return;
    // Spiegelbild: die Figur bewegt ihre rechte Seite mit deiner linken – die Farben der Seiten tauschen mit
    const mirror = frame.v.mirror;
    segments.forEach(([zone, a, b], index) => {
      const color = this.colors[mirror ? OTHER_SIDE[index]! : index]!;
      if (frame.mode === "muskel") {
        color.copy(loadColors[frame.bodyLoad?.zones[zone]?.level ?? "unsicher"]);
        return;
      }
      const first = frame.speeds?.get(a);
      const second = frame.speeds?.get(b);
      if (first === undefined && second === undefined) {
        color.copy(loadColors.unsicher);
        return;
      }
      const strength = Math.min(1, ((first ?? second!) + (second ?? first!)) / 4);
      if (strength < 0.33) color.copy(still).lerp(active, strength / 0.33);
      else if (strength < 0.66) color.copy(active).lerp(brisk, (strength - 0.33) / 0.33);
      else color.copy(brisk).lerp(fast, (strength - 0.66) / 0.34);
    });
  }
}
