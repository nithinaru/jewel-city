import * as THREE from "three";

// the 1915 ↔ 2026 morph. one shared progress value; every era-tagged mesh sinks or rises in its vertex
// shader as a wave that spreads out from where you stood when you pressed E
export const ERA = {
  uEraT: { value: 1 }, // 1 = fully 1915, 0 = fully 2026 (same as G.eraT)
  uEraOrigin: { value: new THREE.Vector2(0, 100) },
  uEraTo: { value: 1 }, // where the morph is heading (1 = 1915), so the wave always runs outward from you
};
export type MorphEra = "1915" | "2026";
export const WAVE = 700; // meters the wave needs to reach full delay

// f = how much of this era's thing is up at a world xz (1 = standing, 0 = sunk). same math on the cpu below
export const ERA_GLSL = /* glsl */ `
uniform float uEraT; uniform vec2 uEraOrigin; uniform float uEraTo;
float jcEraUp(vec2 xz, float is2026){
  float d = clamp(length(xz - uEraOrigin) / ${WAVE.toFixed(1)}, 0.0, 1.0);
  float q = uEraTo > 0.5 ? uEraT : 1.0 - uEraT; // progress toward the target era
  float c = smoothstep(0.6 * d, 0.6 * d + 0.4, q); // has the wave passed this spot yet
  float up1915 = uEraTo > 0.5 ? c : 1.0 - c;
  return is2026 > 0.5 ? 1.0 - up1915 : up1915;
}`;
export function eraUp(x: number, z: number, era: MorphEra, eraT: number) {
  const d = Math.min(1, Math.hypot(x - ERA.uEraOrigin.value.x, z - ERA.uEraOrigin.value.y) / WAVE);
  const to1915 = ERA.uEraTo.value > 0.5, q = to1915 ? eraT : 1 - eraT;
  const t = Math.min(1, Math.max(0, (q - 0.6 * d) / 0.4)), c = t * t * (3 - 2 * t);
  const up1915 = to1915 ? c : 1 - c;
  return era === "2026" ? 1 - up1915 : up1915;
}

// squash toward the ground and drop a few meters under it. runs on `transformed`, before projection
const SINK = /* glsl */ `
  #ifdef USE_INSTANCING
    mat4 jcEraM = modelMatrix * instanceMatrix;
  #else
    mat4 jcEraM = modelMatrix;
  #endif
  vec3 jcEraW = (jcEraM * vec4(transformed, 1.0)).xyz;
  float jcEraF = jcEraUp(jcEraW.xz, JC_ERA);
  float jcEraDy = jcEraW.y * jcEraF - 5.0 * (1.0 - jcEraF) - jcEraW.y;
  transformed += inverse(mat3(jcEraM)) * vec3(0.0, jcEraDy, 0.0);`;

export function patchMorph(s: THREE.WebGLProgramParametersWithUniforms, era: MorphEra) {
  Object.assign(s.uniforms, ERA);
  s.vertexShader = s.vertexShader
    .replace("#include <common>", `#include <common>\n#define JC_ERA ${era === "2026" ? "1.0" : "0.0"}\n${ERA_GLSL}`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>\n${SINK}`);
}

// era copies of shared materials: the palace of fine arts uses the same stone as the 1915 palaces
const copies = new Map<THREE.Material, Map<MorphEra, THREE.Material>>();
export function eraMaterial<M extends THREE.Material>(m: M, era: MorphEra): M {
  let byEra = copies.get(m);
  if (!byEra) { byEra = new Map(); copies.set(m, byEra); }
  const hit = byEra.get(era);
  if (hit) return hit as M;
  // materials changed live (lamp globes, lit windows) are only used by one era: patch them in place
  const c = (m.userData.jcSolo ? m : m.clone()) as M;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  c.onBeforeCompile = (s, r) => { before.call(c, s, r); patchMorph(s, era); };
  c.customProgramCacheKey = () => `${key}|era${era}`;
  byEra.set(era, c);
  return c;
}

const depth = new Map<MorphEra, THREE.MeshDepthMaterial>();
function depthMaterial(era: MorphEra) {
  let d = depth.get(era);
  if (!d) {
    d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    d.onBeforeCompile = (s) => patchMorph(s, era);
    d.customProgramCacheKey = () => `jcEraDepth${era}`;
    depth.set(era, d);
  }
  return d;
}

// tag a built group: every mesh gets era materials and a shadow caster that sinks with it
export function tagEra(root: THREE.Object3D, era: MorphEra) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.jcEra) return;
    if ((mesh.material as THREE.Material).type === "ShaderMaterial") return; // custom shaders do their own
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => eraMaterial(m, era)) : eraMaterial(mesh.material, era);
    mesh.customDepthMaterial = depthMaterial(era);
    mesh.userData.jcEra = era;
  });
  root.userData.jcEra = era;
  return root;
}
