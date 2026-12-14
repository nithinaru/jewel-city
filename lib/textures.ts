import * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { STATS } from "./stats";

// cc0 pbr sets from poly haven, ktx2 (basis) so they stay compressed on the gpu. each set's albedo is used as
// a detail layer on top of the palette color (the guérin colors stay), plus its normal + roughness.
export const SETS = ["plaster", "blocks", "paving", "sand", "grass", "asphalt", "sidewalk"] as const;
export type TexSet = (typeof SETS)[number];
type Slot = { value: THREE.Texture };
export const TEX = {} as Record<TexSet, { diff: Slot; nor: Slot; rough: Slot }>;

// 1x1 stand-ins so shaders compile and look right before the real ones arrive (no recompiles on swap)
const flat = (r: number, g: number, b: number) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
const GREY = flat(128, 128, 128), NORMAL = flat(128, 128, 255), ROUGH = flat(200, 200, 200);
for (const s of SETS) TEX[s] = { diff: { value: GREY }, nor: { value: NORMAL }, rough: { value: ROUGH } };

let started = false;
export function loadTextures(gl: THREE.WebGLRenderer) {
  if (started) return;
  started = true;
  const loader = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(gl);
  for (const s of SETS) for (const k of ["diff", "nor", "rough"] as const) {
    loader.load(`/tex/${s}_${k}.ktx2`, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.colorSpace = k === "diff" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      TEX[s][k].value = t;
      STATS.tex++;
    }, undefined, (e) => console.warn(`[jc] texture ${s}_${k} failed`, e));
  }
}

// triplanar sampling for buildings: world-space projection, so no uvs needed and nothing stretches.
// the detail is the albedo divided by its own average, so it only adds grain + weathering, never hue
export const TRIPLANAR_GLSL = /* glsl */ `
vec3 jcTriW(vec3 n){ vec3 w = pow(abs(n), vec3(4.0)); return w / (w.x + w.y + w.z); }
vec3 jcTri(sampler2D t, vec3 p, vec3 w){
  // most faces look down one axis: skip the projections that add nothing
  vec3 c = vec3(0.0);
  if (w.x > 0.02) c += texture2D(t, p.zy).rgb * w.x;
  if (w.y > 0.02) c += texture2D(t, p.xz).rgb * w.y;
  if (w.z > 0.02) c += texture2D(t, p.xy).rgb * w.z;
  return c / max(w.x * step(0.02, w.x) + w.y * step(0.02, w.y) + w.z * step(0.02, w.z), 1e-3);
}
// whiteout-blended triplanar normal, returned in world space
vec3 jcTriN(sampler2D t, vec3 p, vec3 n, vec3 w, float k){
  vec3 r = vec3(0.0);
  if (w.x > 0.02) { vec3 tx = texture2D(t, p.zy).xyz * 2.0 - 1.0; tx.xy *= k; tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x); r += tx.zyx * w.x; }
  if (w.y > 0.02) { vec3 ty = texture2D(t, p.xz).xyz * 2.0 - 1.0; ty.xy *= k; ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y); r += ty.xzy * w.y; }
  if (w.z > 0.02) { vec3 tz = texture2D(t, p.xy).xyz * 2.0 - 1.0; tz.xy *= k; tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z); r += tz.xyz * w.z; }
  return normalize(r + n * 1e-4);
}
`;
