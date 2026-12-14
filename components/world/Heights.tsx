"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { finish, NOISE_GLSL, U } from "@/lib/materials";
import { tagEra } from "@/lib/era";
import { STATS } from "@/lib/stats";

// the city behind the fair: pacific heights + cow hollow climbing south, russian / nob / telegraph hill to the
// east, the presidio's forest to the west, twin peaks at the back. positions come from the same lat/lon fit as
// world.json (see scripts/build-world.mjs), so e.g. the transamerica pyramid sits where it really is.
// the walkable world ends ~800 m out (BORDER), so all of this is backdrop: houses are instanced boxes + roofs.

const HILLS: [number, number, number, number][] = [
  // x, z, height, radius
  [1926, 376, 88, 520], // russian hill
  [2053, 1322, 110, 560], // nob hill
  [3085, 401, 82, 330], // telegraph hill
  [-1248, 5224, 280, 1500], // twin peaks
  [-1682, 5079, 250, 700], // mount sutro
  [-2248, 1052, 105, 1100], // presidio high ground
  [-3400, 600, 90, 900], // presidio west / lincoln park ridge
];
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hash(n: number) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

// terrain height in meters. flat (under the fair's ground plane) inside the playable world
export function heightAt(x: number, z: number) {
  // pacific heights ridge along broadway (~z 1100), dipping toward van ness in the east
  const east = smooth(700, 1600, x);
  let h = smooth(620, 1150, z) * (112 - 50 * east) * (1 - 0.15 * smooth(1150, 1900, z));
  for (const [hx, hz, hh, r] of HILLS) {
    const d = Math.hypot(x - hx, z - hz) / r;
    h = Math.max(h, hh * Math.exp(-d * d * 2.2));
  }
  // the presidio rises straight from crissy field west of the fair
  h = Math.max(h, smooth(-950, -1500, x) * smooth(-250, 300, z) * 75);
  // keep the fair + marina flat
  const inFair = smooth(820, 640, z) * smooth(-1050, -900, x) * smooth(1000, 880, x);
  h *= 1 - inFair;
  // a little roll
  h += (Math.sin(x * 0.004) * Math.cos(z * 0.005) * 6 + Math.sin(x * 0.011 + z * 0.007) * 3) * smooth(5, 40, h);
  return h;
}

function terrain() {
  const W = 12000, D = 9000, nx = 240, nz = 180;
  const g = new THREE.PlaneGeometry(W, D, nx, nz);
  g.rotateX(-Math.PI / 2);
  g.translate(-500, 0, 400 + D / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, heightAt(x, z) - 0.4);
  }
  g.computeVertexNormals();
  return g;
}

// the street grid out here runs ~2.4° off the fair's axis (measured from the real road centerlines)
const ROT = -0.042, CR = Math.cos(ROT), SR = Math.sin(ROT);
const rot = (x: number, z: number) => [x * CR - z * SR, x * SR + z * CR] as const;
const BLOCK_X = 125, BLOCK_Z = 84, STREET = 20;

type Lot = { x: number; z: number; y: number; w: number; d: number; h: number; ry: number; c: number; flat: boolean };
function lots() {
  const old: Lot[] = [], both: Lot[] = [], now: Lot[] = [];
  const pal = [0xf1ebe0, 0xe6dccb, 0xd9cdb6, 0xc9d2d6, 0xe8d9c4, 0xb9c4bc, 0xf4efe6, 0xd8c3b0, 0xc5b9a8, 0xe9e1d4];
  let id = 0;
  for (let bx = -8; bx <= 21; bx++) for (let bz = 7; bz <= 27; bz++) {
    for (const side of [-1, 1]) {
      const n = Math.floor((BLOCK_X - STREET) / 8.4);
      for (let k = 0; k < n; k++) {
        id++;
        const r = hash(id), r2 = hash(id * 1.37 + 5), r3 = hash(id * 2.11 + 9);
        const lx = bx * BLOCK_X + STREET / 2 + (k + 0.5) * ((BLOCK_X - STREET) / n) - BLOCK_X / 2;
        const depth = 14 + r2 * 8;
        const lz = bz * BLOCK_Z + side * (BLOCK_Z / 2 - STREET / 2 - depth / 2);
        const [x, z] = rot(lx, lz);
        if (z < 640 || (x > 820 && z < 700)) continue;
        if (x < -980) continue; // presidio
        if (x > 2900 && z < 1000) continue; // telegraph hill face + the waterfront
        const y = heightAt(x, z);
        if (y > 150) continue;
        // thins out with distance so the far slopes read as texture
        const far = Math.hypot(x, z - 600) / 3200;
        if (r3 < far * 0.55) continue;
        const lot: Lot = { x, z, y, w: 7.6 + r * 1.2, d: depth, h: 8 + Math.floor(r2 * 3) * 3.1, ry: ROT + (side < 0 ? Math.PI : 0), c: pal[Math.floor(r3 * pal.length)], flat: false };
        // 2026: about a fifth of the victorians are now 4-7 storey flat-roofed apartments (mostly lower down)
        if (hash(id * 3.7) < 0.24 * (1 - smooth(1000, 1500, z))) {
          old.push(lot);
          now.push({ ...lot, w: lot.w * 2.2, h: 13 + Math.floor(hash(id * 5.1) * 4) * 3.2, flat: true, c: [0xe9e4da, 0xcfc8bb, 0xb7b0a4, 0xded5c7][id % 4] });
        } else both.push(lot);
      }
    }
  }
  return { old, both, now };
}

// wall material: instance colors, a window grid from world position, lit windows at night
function wallMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos; varying vec3 vWN; varying float vSeed;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 jw = vec4(transformed, 1.0);
        vec3 jn = objectNormal;
        #ifdef USE_INSTANCING
          jw = instanceMatrix * jw; jn = mat3(instanceMatrix) * jn;
          vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071);
        #endif
        vWPos = (modelMatrix * jw).xyz; vWN = normalize(mat3(modelMatrix) * jn);`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWPos; varying vec3 vWN; varying float vSeed; uniform float uFlood; float jcWin = 0.0, jcLit = 0.0;
        ${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        if (abs(vWN.y) < 0.5) {
          vec3 t = normalize(vec3(-vWN.z, 0.0, vWN.x));
          float u = dot(vWPos, t), v = vWPos.y;
          vec2 cell = vec2(floor(u / 2.4), floor(v / 3.1));
          vec2 f = vec2(fract(u / 2.4), fract(v / 3.1));
          jcWin = step(0.28, f.x) * step(f.x, 0.72) * step(0.32, f.y) * step(f.y, 0.82);
          // skip the ground floor band and the cornice line
          float hsh = jcHash(vec3(cell, vSeed * 91.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.17, 0.19), jcWin * 0.85);
          jcLit = jcWin * step(0.58, hsh);
        }
        diffuseColor.rgb *= mix(0.86, 1.06, jcNoise(vWPos * 0.05));`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.25, jcWin);")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * jcLit * uFlood * 1.6;`);
  };
  m.customProgramCacheKey = () => "jcHouseWalls";
  return m;
}

function houses(list: Lot[], walls: THREE.Material, roofs: THREE.Material) {
  const grp = new THREE.Group();
  if (!list.length) return grp;
  const body = new THREE.BoxGeometry(1, 1, 1); body.translate(0, 0.5, 0);
  // gable roof prism, ridge along the depth (victorians face the street with the gable)
  const gable = new THREE.BufferGeometry();
  const P = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0, 1, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0, 1, 0.5];
  gable.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  gable.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4]);
  const gableFlat = gable.toNonIndexed(); gableFlat.computeVertexNormals();
  const wm = new THREE.InstancedMesh(body, walls, list.length);
  const pitched = list.filter((l) => !l.flat);
  const rm = new THREE.InstancedMesh(gableFlat, roofs, Math.max(1, pitched.length));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  let ri = 0;
  list.forEach((l, i) => {
    const sink = 7; // goes into the slope so nothing floats on the downhill side
    Q.setFromAxisAngle(up, l.ry);
    M.compose(T.set(l.x, l.y - sink, l.z), Q, S.set(l.w - 0.3, l.h + sink, l.d)); wm.setMatrixAt(i, M);
    wm.setColorAt(i, col.setHex(l.c));
    if (!l.flat) {
      M.compose(T.set(l.x, l.y + l.h, l.z), Q, S.set(l.w + 0.2, 2.6 + (l.w % 1) * 1.2, l.d + 0.4)); rm.setMatrixAt(ri, M);
      rm.setColorAt(ri, col.setHex([0x6a4a3c, 0x55504a, 0x7a5a48, 0x4c4f55][ri % 4]));
      ri++;
    }
  });
  rm.count = ri;
  for (const m of [wm, rm]) { m.computeBoundingSphere(); m.castShadow = false; m.receiveShadow = false; m.userData.noSolid = true; grp.add(m); }
  if (!ri) grp.remove(rm);
  return grp;
}

// presidio forest: monterey cypress + eucalyptus as dark instanced blobs on the hillside
function forest() {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = finish({ color: "#2f3d26", roughness: 1, grain: 0.3, grainScale: 0.2, contact: 0 });
  const N = 2600, m = new THREE.InstancedMesh(geo, mat, N);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3(), col = new THREE.Color();
  let n = 0;
  for (let i = 0; i < N * 3 && n < N; i++) {
    const x = -1000 - hash(i * 1.1) * 3200, z = -200 + hash(i * 2.3 + 1) * 2600;
    if (hash(Math.floor(x / 140) * 7.1 + Math.floor(z / 140) * 3.3) < 0.25) continue; // clearings
    const y = heightAt(x, z);
    if (y < 4) continue;
    const r = 6 + hash(i * 4.7) * 7;
    M.compose(T.set(x, y + r * 0.9, z), Q.identity(), S.set(r, r * (1.1 + hash(i) * 0.8), r));
    m.setMatrixAt(n, M); m.setColorAt(n, col.setHSL(0.24 + hash(i * 9) * 0.06, 0.25, 0.16 + hash(i * 3) * 0.08));
    n++;
  }
  m.count = n; m.computeBoundingSphere(); m.userData.noSolid = true;
  return m;
}

// downtown, 4 km off to the east-southeast
function skyline() {
  const old = new THREE.Group(), now = new THREE.Group(), both = new THREE.Group();
  const walls = wallMaterial();
  const glass = finish({ color: "#9aa3a8", roughness: 0.35, metalness: 0.4, grain: 0.04 });
  const white = finish({ color: "#e8e2d6", roughness: 0.7, grain: 0.06 });
  const steelRed = finish({ color: "#b8382c", roughness: 0.6, emissive: "#b8382c", emissiveIntensity: 0.05 });
  const lot = (cx: number, cz: number, n: number, minH: number, maxH: number, seed: number, out: Lot[]) => {
    for (let i = 0; i < n; i++) {
      const a = hash(seed + i * 3.1) * Math.PI * 2, r = Math.sqrt(hash(seed + i * 5.3)) * 420;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.8;
      const h = minH + Math.pow(hash(seed + i * 7.7), 2.2) * (maxH - minH);
      out.push({ x, z, y: heightAt(x, z), w: 22 + hash(seed + i) * 26, d: 22 + hash(seed + i * 2) * 26, h, ry: ROT, c: [0xd8d2c6, 0xbfc3c4, 0xa9adb0, 0xe2dccf, 0x8e959a][i % 5], flat: true });
    }
  };
  const towers: Lot[] = [], oldTown: Lot[] = [];
  lot(3600, 1500, 46, 50, 210, 11, towers);
  lot(3400, 1350, 40, 14, 45, 23, oldTown);
  now.add(houses(towers, walls, walls));
  both.add(houses(oldTown, walls, walls));
  const b = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, out: THREE.Group) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.userData.noSolid = true; out.add(m); return m; };
  // transamerica pyramid (1972): 260 m, a four-sided spire
  b(new THREE.ConeGeometry(34, 260, 4, 1).rotateY(Math.PI / 4 + ROT).translate(0, 130, 0), white, 3245, heightAt(3245, 1229), 1229, now);
  // salesforce tower (2018): 326 m, rounded and tapering, a lit crown
  const sf = new THREE.CylinderGeometry(19, 26, 300, 24).translate(0, 150, 0);
  b(sf, glass, 3656, heightAt(3656, 1897), 1897, now);
  b(new THREE.CylinderGeometry(15, 19, 26, 24, 1, true).translate(0, 313, 0), walls, 3656, heightAt(3656, 1897), 1897, now);
  // coit tower (1933) on telegraph hill
  b(new THREE.CylinderGeometry(4.6, 5.2, 64, 20).translate(0, 32, 0), white, 3085, heightAt(3085, 401), 401, now);
  // sutro tower (1973): 298 m red + white mast on mount sutro, three legs
  const sx = -1682, sz = 5079, sy = heightAt(sx, sz);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2, leg = new THREE.CylinderGeometry(1.5, 3, 298, 6).translate(0, 149, 0);
    const m = b(leg, k ? steelRed : white, sx + Math.cos(a) * 22, sy, sz + Math.sin(a) * 22, now);
    m.rotation.set(Math.sin(a) * 0.07, 0, -Math.cos(a) * 0.07);
  }
  b(new THREE.BoxGeometry(70, 4, 6).translate(0, 230, 0), steelRed, sx, sy, sz, now);
  b(new THREE.BoxGeometry(60, 4, 6).translate(0, 170, 0), white, sx, sy, sz, now);
  // ferry building (1898): 75 m clock tower at the foot of market street, both eras
  const fy = heightAt(4043, 1297);
  b(new THREE.BoxGeometry(200, 14, 30).rotateY(ROT + 0.7), white, 4043, fy + 7, 1297, both);
  b(new THREE.BoxGeometry(11, 52, 11).translate(0, 26, 0), white, 4043, fy, 1297, both);
  b(new THREE.BoxGeometry(8, 14, 8).translate(0, 59, 0), white, 4043, fy, 1297, both);
  b(new THREE.ConeGeometry(4.5, 10, 4).rotateY(Math.PI / 4).translate(0, 71, 0), white, 4043, fy, 1297, both);
  // 1915: the call building (1898, 96 m domed) and a few early high-rises
  b(new THREE.BoxGeometry(23, 82, 23).translate(0, 41, 0), white, 3720, heightAt(3720, 1720), 1720, old);
  b(new THREE.SphereGeometry(12, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.3, 1).translate(0, 82, 0), white, 3720, heightAt(3720, 1720), 1720, old);
  tagEra(now, "2026"); tagEra(old, "1915");
  const g = new THREE.Group(); g.add(both, now, old);
  return g;
}

let heightsGroup: THREE.Group | null = null;
export function getHeights() {
  if (heightsGroup) return heightsGroup;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(terrain(), finish({ color: "#8d8a5e", roughness: 1, tex: "grass", texScale: 9, texAmt: 0.55, texN: 0.5, grain: 0.15, grainScale: 0.01, contact: 0 }));
  ground.receiveShadow = false; ground.userData.noSolid = true;
  g.add(ground);
  const walls = wallMaterial();
  const roofs = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 });
  const { old, both, now } = lots();
  STATS.houses = both.length + Math.max(old.length, now.length);
  g.add(houses(both, walls, roofs));
  g.add(tagEra(houses(old, walls, roofs), "1915"));
  g.add(tagEra(houses(now, walls, roofs), "2026"));
  g.add(forest());
  g.add(skyline());
  return (heightsGroup = g);
}

export default function Heights() {
  const group = useMemo(() => getHeights(), []);
  return <primitive object={group} />;
}

// for the glide camera + film: terrain under a point (0 inside the fair)
export function terrainAt(x: number, z: number) { return Math.max(0, heightAt(x, z)); }
