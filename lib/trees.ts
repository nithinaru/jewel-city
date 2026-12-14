import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NOISE_GLSL, U, swayGLSL } from "./materials";

// shared tree shapes. vertex colored, soft "fluffy" normals so crowns light like foliage, not faceted rocks

let s = 7;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const hashN = (x: number, y: number, z: number) => { const v = Math.sin(x * 12.99 + y * 78.23 + z * 37.72) * 43758.55; return v - Math.floor(v); };
function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const h = (a: number, b: number, c: number) => hashN(ix + a, iy + b, iz + c);
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
}

function paint(g: THREE.BufferGeometry, fn: (p: THREE.Vector3) => THREE.Color) {
  const p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const c = fn(v.fromBufferAttribute(p, i)); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

// a broadleaf crown: 7-10 lumpy lobes on an ellipsoid, normals bent toward the crown's center → soft light
export function leafyTree(opts: { h?: number; r?: number; green?: string; seed?: number; detail?: number; lobes?: number } = {}) {
  const H = opts.h ?? 7, R = opts.r ?? 2.6;
  s = opts.seed ?? 7;
  const base = new THREE.Color(opts.green ?? "#5f7f3c");
  const cy = H - R * 0.85, center = new THREE.Vector3(0, cy, 0);
  const lobes: THREE.BufferGeometry[] = [];
  const n = (opts.lobes ?? 8) + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.6, up = i === 0 ? 1 : (rnd() - 0.35) * 1.1;
    const r = R * (0.3 + rnd() * 0.14) * (n > 9 ? 1 : 1.35);
    const ring = 0.5 + rnd() * 0.18;
    const off = i === 0 ? new THREE.Vector3(0, R * 0.45, 0) : new THREE.Vector3(Math.cos(a) * R * ring, up * R * 0.42, Math.sin(a) * R * ring);
    const ico = new THREE.IcosahedronGeometry(r, opts.detail ?? 2);
    ico.deleteAttribute("normal"); ico.deleteAttribute("uv");
    const g = mergeVertices(ico); // shared vertices → smooth normals, not facets
    const p = g.attributes.position, v = new THREE.Vector3(), nrm = new THREE.Vector3();
    const tint = 0.86 + rnd() * 0.24;
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      const d = vnoise(v.x * 2.2 + i * 7, v.y * 2.2, v.z * 2.2) * 0.32 + vnoise(v.x * 5.5, v.y * 5.5 + i, v.z * 5.5) * 0.14;
      v.multiplyScalar(1 + d - 0.2).add(off).add(center);
      p.setXYZ(k, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const nn = g.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      nrm.fromBufferAttribute(nn, k).lerp(v.clone().sub(center).normalize(), 0.65).normalize();
      nn.setXYZ(k, nrm.x, nrm.y, nrm.z);
    }
    paint(g, (q) => {
      const hgt = (q.y - (cy - R)) / (2 * R); // lighter on top where the sun hits, deeper underneath
      const speck = vnoise(q.x * 3.1, q.y * 3.1, q.z * 3.1);
      return base.clone().multiplyScalar(tint * (0.62 + 0.55 * hgt) * (0.85 + 0.3 * speck)).offsetHSL((speck - 0.5) * 0.03, 0, 0);
    });
    lobes.push(g.toNonIndexed());
  }
  const crown = mergeGeometries(lobes)!;
  // trunk + two limbs reaching into the crown
  const bark = new THREE.Color("#5e4c3a");
  const parts: THREE.BufferGeometry[] = [];
  const t = new THREE.CylinderGeometry(R * 0.07, R * 0.11, cy + 0.3, 7); t.translate(0, (cy + 0.3) / 2, 0); parts.push(t);
  for (const a of [0.7, 2.9]) {
    const l = new THREE.CylinderGeometry(R * 0.035, R * 0.06, R * 0.9, 5);
    l.translate(0, R * 0.45, 0); l.rotateZ(0.7); l.rotateY(a); l.translate(0, cy - R * 0.35, 0); parts.push(l);
  }
  const trunk = paint(mergeGeometries(parts.map((g) => g.toNonIndexed()))!, (q) => bark.clone().multiplyScalar(0.8 + 0.25 * vnoise(q.x * 4, q.y * 4, q.z * 4)));
  return { crown, trunk };
}

// italian cypress: a tall flame. short trunk on the ground, fullest a third of the way up, tapering to a point,
// with vertical tufts so it reads as foliage
export function cypress(H = 12, R = 1.15) {
  const prof: [number, number][] = [
    [0, 0], [0.2 * R, 0], [0.18 * R, 0.45], [0.55 * R, 0.6], [0.85 * R, 0.12 * H], [R, 0.3 * H], [0.95 * R, 0.48 * H],
    [0.75 * R, 0.68 * H], [0.45 * R, 0.86 * H], [0.16 * R, 0.97 * H], [0, H],
  ];
  const curve = new THREE.SplineCurve(prof.map(([r, h]) => new THREE.Vector2(r, h)));
  const pts = curve.getPoints(40);
  pts[0].set(0, 0); pts[pts.length - 1].set(0, H);
  const g = new THREE.LatheGeometry(pts, 22).toNonIndexed();
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k);
    if (v.y < 0.5) continue; // keep the trunk round
    const a = Math.atan2(v.z, v.x);
    const tuft = vnoise(Math.cos(a) * 2.6 + 9, v.y * 0.9, Math.sin(a) * 2.6) * 0.34 + vnoise(Math.cos(a) * 6, v.y * 2.4, Math.sin(a) * 6) * 0.16;
    const k2 = 1 + tuft - 0.22;
    p.setXYZ(k, v.x * k2, v.y, v.z * k2);
  }
  g.computeVertexNormals();
  const nn = g.attributes.normal, nrm = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) { // soften toward the axis normal so it doesn't look carved
    v.fromBufferAttribute(p, k);
    nrm.fromBufferAttribute(nn, k).lerp(new THREE.Vector3(v.x, 0.15, v.z).normalize(), 0.45).normalize();
    nn.setXYZ(k, nrm.x, nrm.y, nrm.z);
  }
  const green = new THREE.Color("#2c4a2c"), bark = new THREE.Color("#4e3f30");
  return paint(g, (q) => q.y < 0.55 ? bark : green.clone().multiplyScalar((0.72 + 0.4 * (q.y / H)) * (0.82 + 0.36 * vnoise(Math.atan2(q.z, q.x) * 3, q.y * 1.7, 0.5))));
}

// foliage material: vertex color + fine leaf speckle, slightly glossy so the low sun glints on it
const mats = new Map<string, THREE.MeshStandardMaterial>();
export function leafMaterial(kind: "leaf" | "bark" = "leaf") {
  const hit = mats.get(kind);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === "leaf" ? 0.78 : 0.95 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLP; uniform float uTime;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLP = position;\n" + (kind === "leaf" ? swayGLSL(0.012) : ""));
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vLP;\n${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        ${kind === "leaf" ? `float jcL = jcNoise(vLP * 9.0) * 0.6 + jcNoise(vLP * 23.0) * 0.4;
        diffuseColor.rgb *= mix(0.7, 1.2, jcL);` : `diffuseColor.rgb *= mix(0.85, 1.1, jcNoise(vLP * vec3(14.0, 2.0, 14.0)));`}`);
    // leaf clumps: wobble the normal at clump scale so light breaks up like foliage
    if (kind === "leaf") sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 jcP = vLP * 3.2;
        normal = normalize(normal + (vec3(jcNoise(jcP), jcNoise(jcP + 7.1), jcNoise(jcP + 3.3)) - 0.5) * 1.1);`);
  };
  m.customProgramCacheKey = () => `jcLeaf-${kind}`;
  mats.set(kind, m);
  return m;
}
