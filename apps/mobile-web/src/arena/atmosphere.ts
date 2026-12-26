import * as THREE from "three";

/** Leichte Randabdunklung des Raums wie bei einer Filmkamera; Trainer und Spieler bleiben klar. */
export function createVignette(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const vignette = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: "varying vec2 p; void main() { gl_FragColor = vec4(.01, .015, .025, .46 * smoothstep(.62, 1.5, length(p * vec2(1., .92)))); }",
  }));
  vignette.renderOrder = 1;
  vignette.frustumCulled = false;
  return vignette;
}
