import * as THREE from "three";

const COUNT = 54;

/** Schwebender Staub im Raumlicht und eine leichte Randabdunklung wie bei einer Filmkamera. */
export class Atmosphere {
  readonly object = new THREE.Group();
  private readonly dust: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly vignette: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor() {
    const seeds = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      seeds[i * 3] = (i * 0.61803) % 1;
      seeds[i * 3 + 1] = (i * 0.75488) % 1;
      seeds[i * 3 + 2] = (i * 0.56984) % 1;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
    this.dust = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, tint: { value: new THREE.Color("#ffd9b0") }, unit: { value: 1 } },
      // Bildschirm-Koordinaten: Staub bleibt bei jedem Bildformat gleichmäßig verteilt
      vertexShader: `uniform float time; uniform float unit; varying float glow;
        void main() {
          vec2 p = vec2(position.x + .035 * sin(time * .21 + position.z * 40.) , fract(position.y + time * (.004 + .007 * position.z)));
          glow = (.35 + .65 * position.z) * (.6 + .4 * sin(time * (.4 + position.x) + position.y * 30.))
            * smoothstep(0., .15, p.y) * smoothstep(1., .8, p.y);
          gl_Position = vec4(p * 2. - 1., 0., 1.);
          gl_PointSize = unit * (.0035 + .0075 * position.z * position.z);
        }`,
      fragmentShader: `uniform vec3 tint; varying float glow;
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(tint, .42 * glow * exp(-4. * d * d) * smoothstep(1., .7, d));
          #include <colorspace_fragment>
        }`,
    }));
    this.dust.renderOrder = 20;
    this.vignette = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: "varying vec2 p; void main() { gl_FragColor = vec4(.01, .015, .025, .46 * smoothstep(.62, 1.5, length(p * vec2(1., .92)))); }",
    }));
    this.vignette.renderOrder = 1; // nur der Raum wird dunkler, Trainer und Spieler bleiben klar
    for (const node of [this.dust, this.vignette]) node.frustumCulled = false;
    this.object.add(this.vignette, this.dust);
  }

  update(seconds: number, light: THREE.ColorRepresentation, heightPx: number): void {
    const u = this.dust.material.uniforms;
    u.time!.value = seconds;
    (u.tint!.value as THREE.Color).set(light).lerp(WHITE, 0.35);
    u.unit!.value = heightPx;
  }
}

const WHITE = new THREE.Color(0xffffff);
