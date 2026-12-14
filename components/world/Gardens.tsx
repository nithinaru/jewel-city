"use client";
import { useMemo } from "react";
import { ERA, ERA_GLSL, tagEra } from "@/lib/era";
import * as THREE from "three";
import { Builder } from "@/lib/builder";
import { addTrunks, trunksDone } from "@/lib/colliders";
import { registerSolid } from "@/lib/solid";
import { MAT, NOISE_GLSL, PAL, U } from "@/lib/materials";
import { cypress, leafMaterial, leafyTree } from "@/lib/trees";
import world from "@/lib/world.json";
import Water from "./Water";

// layout of the south gardens (official guide: ~900 x 500 ft; todd: two pools 300 x 85 ft east and west
// of the fountain of energy, mermaid fountains at their far ends, avenue of palms along the palaces)
const FZ = world.southFacadeZ; // south facade line of the palaces (~21 m)
export const GARDEN = {
  avenue: [FZ + 2, FZ + 34] as [number, number], // avenue of palms
  z0: FZ + 34, z1: FZ + 34 + world.southGardens.size[1],
  fountain: [0, FZ + 34 + world.southGardens.size[1] * 0.45] as [number, number],
  poolL: world.southGardens.pools[0], poolW: world.southGardens.pools[1],
};
const POOL_GAP = 30; // half-gap between the fountain center and the inner pool ends

// ground material map, painted on a canvas: r = lawn, g = cinnamon sand, b = asphalt, black = paving
const RECT = { x0: -900, z0: -900, w: 1800, h: 1500, px: 0.5 };

// pal/px: the minimap paints the same layout in its own colors
export const LAYOUT_RECT = RECT;
export function paintLayout(px = RECT.px, pal = { LAWN: "#ff0000", SAND: "#00ff00", ASPH: "#0000ff", PAVE: "#000000", BASE: "#8c7300" }, texture = true): THREE.CanvasTexture | HTMLCanvasElement {
  const RP = { ...RECT, px };
  const W = Math.round(RECT.w / RP.px), H = Math.round(RECT.h / RP.px);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const X = (x: number) => (x - RP.x0) / RP.px, Z = (z: number) => (z - RP.z0) / RP.px, S = (m: number) => m / RP.px;
  const rect = (col: string, x0: number, z0: number, x1: number, z1: number) => { g.fillStyle = col; g.fillRect(X(Math.min(x0, x1)), Z(Math.min(z0, z1)), S(Math.abs(x1 - x0)), S(Math.abs(z1 - z0))); };
  const { LAWN, SAND, ASPH, PAVE } = pal;
  // base: dusty grass + sand past the fair (it melts into the haze out there), lawns across the fair
  g.fillStyle = pal.BASE; g.fillRect(0, 0, W, H);
  rect(LAWN, -700, -520, 700, 330);
  // avenues around and between the palaces (paved with asphalt)
  rect(ASPH, -520, -400, 620, GARDEN.avenue[1]);
  // palace footprints get paving underneath
  for (const p of world.palaces) rect(PAVE, p.x - p.w / 2 - 3, p.z - p.d / 2 - 3, p.x + p.w / 2 + 3, p.z + p.d / 2 + 3);
  // court of the universe: sunken lawns
  g.fillStyle = LAWN; g.beginPath(); g.arc(X(world.court.x), Z(world.court.z), S(world.court.r * 0.8), 0, Math.PI * 2); g.fill();
  // south gardens: lawns cut by cinnamon paths
  const { z0, z1 } = GARDEN, [fx, fz] = GARDEN.fountain;
  rect(LAWN, -250, z0, 215, z1);
  rect(SAND, -250, z0, 215, z0 + 7); rect(SAND, -250, z1 - 9, 215, z1); // edge walks
  for (const x of [-180, -110, -40, 40, 110, 175]) rect(SAND, x - 2.5, z0, x + 2.5, z1);
  for (const z of [z0 + 34, z1 - 34]) rect(SAND, -250, z - 2.5, 215, z + 2.5);
  rect(SAND, -9, z0, 9, z1); // the main axis to the scott street gate
  // pool terraces + fountain plaza in paving
  rect(PAVE, fx - POOL_GAP - GARDEN.poolL - 10, fz - GARDEN.poolW / 2 - 9, fx + POOL_GAP + GARDEN.poolL + 10, fz + GARDEN.poolW / 2 + 9);
  g.fillStyle = PAVE; g.beginPath(); g.arc(X(fx), Z(fz), S(32), 0, Math.PI * 2); g.fill();
  // tower forecourt
  rect(PAVE, -40, FZ - 4, 40, GARDEN.avenue[1] + 4);
  // the esplanade along the marina
  rect(ASPH, -600, -440, 640, -410);
  if (!texture) return c;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  return tex;
}

function groundMaterial(layout: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, ERA, { uLayout: { value: layout }, uRect: { value: new THREE.Vector4(RECT.x0, RECT.z0, RECT.w, RECT.h) }, uPofa: { value: new THREE.Vector2(world.fineArts.rotunda[0], world.fineArts.rotunda[1]) } });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWPos; uniform sampler2D uLayout; uniform vec4 uRect; uniform float uFlood; uniform vec2 uPofa; float jcCity = 0.0;
        ${NOISE_GLSL}
        ${ERA_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 luv = (vWPos.xz - uRect.xy) / uRect.zw;
        vec3 w = texture2D(uLayout, luv).rgb;
        if (luv.x < 0.0 || luv.y < 0.0 || luv.x > 1.0 || luv.y > 1.0) w = vec3(0.0, 1.0, 0.0);
        // break up the edges a little
        float e = jcNoise(vWPos * 0.9) - 0.5;
        w = clamp(w + e * 0.25, 0.0, 1.0);
        float pave = clamp(1.0 - w.r - w.g - w.b, 0.0, 1.0);
        float n1 = jcFbm(vWPos * 0.35), n2 = jcNoise(vWPos * 7.0), n3 = jcFbm(vWPos * 0.04);
        vec3 lawn = ${hex(PAL.lawn)} * mix(0.78, 1.18, n1) * mix(0.9, 1.08, n3);
        lawn *= mix(0.94, 1.04, step(0.5, fract(vWPos.x / 4.0))); // mowing stripes
        vec3 sand = ${hex(PAL.sand)} * mix(0.86, 1.1, n2 * 0.6 + n1 * 0.4);
        vec3 asph = ${hex(PAL.asphalt)} * mix(0.85, 1.1, n2 * 0.5 + n3 * 0.5);
        vec2 slab = abs(fract(vWPos.xz / 1.6) - 0.5);
        float joint = smoothstep(0.47, 0.5, max(slab.x, slab.y));
        vec3 pav = ${hex(PAL.travertineShade)} * mix(0.9, 1.05, n1) * (1.0 - joint * 0.18);
        diffuseColor.rgb = lawn * w.r + sand * w.g + asph * w.b + pav * pave;
        // 2026: concrete sidewalks + asphalt streets between the blocks, marina green and the fine arts lawns
        float now = jcEraUp(vWPos.xz, 1.0);
        if (now > 0.0) {
          vec3 street = ${hex(PAL.asphalt)} * mix(0.78, 1.0, n2 * 0.4 + n3 * 0.6);
          vec3 walk = vec3(0.62, 0.6, 0.56) * mix(0.88, 1.04, n1) * (1.0 - joint * 0.12);
          vec3 city = mix(street, walk, smoothstep(0.45, 0.6, jcNoise(vWPos * 0.05)));
          float green = max(smoothstep(-300.0, -340.0, vWPos.z), smoothstep(190.0, 150.0, length(vWPos.xz - uPofa)));
          city = mix(city, lawn, green);
          diffuseColor.rgb = mix(diffuseColor.rgb, city, now);
          pave *= 1.0 - now;
          // pools of street light every ~35 m at night
          vec2 lc = fract(vWPos.xz / 35.0) - 0.5;
          jcCity = now * (0.05 + 0.3 * smoothstep(0.32, 0.0, length(lc))) * (green > 0.5 ? 0.3 : 1.0);
        }
        `)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = clamp(0.98 * (w.r + w.g) + 0.8 * w.b + 0.75 * pave, 0.5, 1.0);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * uFlood * 0.05 * (pave + w.g);
        totalEmissiveRadiance += vec3(1.0, 0.76, 0.5) * uFlood * jcCity * 0.9;`);
  };
  return m;
}
function hex(c: string) { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; }

export const lampGlobe = new THREE.MeshStandardMaterial({ color: "#f6ecd6", emissive: "#ffcf8a", emissiveIntensity: 0, roughness: 0.3 });
lampGlobe.userData.jcSolo = true;

// three palms the fair planted (canary island date, fan, date), two shapes each: frond count, droop and a
// bent trunk differ, so rows don't read as one stamped tree
type PalmKind = "canary" | "fan" | "date";
const PALM = {
  canary: { h: 9.5, r: 0.5, fronds: 22, len: 5.2, wid: 0.9, droop: 0.35, flare: 1.25 },
  fan: { h: 15, r: 0.24, fronds: 16, len: 2.8, wid: 1.3, droop: 0.2, flare: 1.0 },
  date: { h: 12, r: 0.32, fronds: 18, len: 4.2, wid: 0.75, droop: 0.5, flare: 1.1 },
};
function palmGeometry(kind: PalmKind, variant: number) {
  const b = new Builder();
  const trunkMat = MAT.trunk(), leaf = MAT.foliage();
  const P = PALM[kind], h = P.h * (variant ? 0.88 : 1), r = P.r;
  const bend = variant ? 0.9 : -0.5; // trunk lean at the top, in m
  const trunk = new THREE.LatheGeometry([[0, 0], [r * 1.5, 0], [r * 1.15, 0.8], [r, 2], [r * 0.95, h * 0.6], [r * P.flare, h], [0, h + 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 9);
  const tp = trunk.attributes.position;
  for (let k = 0; k < tp.count; k++) tp.setX(k, tp.getX(k) + bend * Math.pow(tp.getY(k) / h, 2));
  trunk.computeVertexNormals();
  b.add(trunkMat, trunk);
  const n = P.fronds - variant * 3, L = P.len * (variant ? 0.9 : 1);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (i % 2) * 0.13 + variant * 0.4;
    const droop = P.droop + ((i * 7 + variant * 3) % 4) * 0.18;
    const g = new THREE.PlaneGeometry(L * (0.8 + ((i * 5) % 3) * 0.12), P.wid, 8, 1);
    const p = g.attributes.position;
    const Li = L * (0.8 + ((i * 5) % 3) * 0.12);
    for (let k = 0; k < p.count; k++) {
      const x = (p.getX(k) + Li / 2) / Li; // 0 at trunk, 1 at tip
      p.setY(k, p.getY(k) * (1 - x * 0.85) * (kind === "fan" ? 1 + Math.sin(x * 3) * 0.4 : 1));
      p.setZ(k, -droop * x * x * Li);
      p.setX(k, x * Li);
    }
    g.rotateX(-Math.PI / 2 + 0.3 - ((i * 3) % 4) * 0.12); // lay flat, then tilt (some fronds stand up)
    g.computeVertexNormals();
    b.add(leaf, g, bend, h, 0, a, 0, 0);
  }
  return b.meshes();
}

function scatter(positions: ([number, number, number, number] | [number, number, number, number, number, number])[]) {
  // [x, z, scale, rot, heightScale?, lean?] -> matrices. lean + height vary so rows don't read as stamped copies
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  return positions.map(([x, z, s, r, sy = 1, lean = 0.06]) => {
    e.set(Math.sin(r * 3.1) * lean, r, Math.cos(r * 2.3) * lean, "YXZ");
    return m.compose(new THREE.Vector3(x, 0, z), q.setFromEuler(e), new THREE.Vector3(s, s * sy, s)).clone();
  });
}

function instanced(meshes: THREE.Mesh[], mats: THREE.Matrix4[]) {
  const g = new THREE.Group();
  for (const src of meshes) {
    const im = new THREE.InstancedMesh(src.geometry, src.material, mats.length);
    mats.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.castShadow = true; im.receiveShadow = true;
    im.computeBoundingSphere();
    g.add(im);
  }
  return g;
}

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function buildGardens() {
  const root = new THREE.Group();
  const b = new Builder();
  const stone = MAT.travertine(), trim = MAT.travertinePlain(), lamp = MAT.lamp(), burnt = MAT.burnt(), statue = MAT.statue();
  const [fx, fz] = GARDEN.fountain;
  // pool copings + balustrades
  for (const s of [-1, 1]) {
    const cx = fx + s * (POOL_GAP + GARDEN.poolL / 2);
    const L = GARDEN.poolL, Wd = GARDEN.poolW;
    b.box(trim, cx, -0.4, fz - Wd / 2 - 0.6, L + 2.4, 0.85, 1.2);
    b.box(trim, cx, -0.4, fz + Wd / 2 + 0.6, L + 2.4, 0.85, 1.2);
    b.box(trim, cx - s * (L / 2 + 0.6), -0.4, fz, 1.2, 0.85, Wd);
    b.box(trim, cx + s * (L / 2 + 0.6), -0.4, fz, 1.2, 0.85, Wd);
    // mermaid fountain at the far end (putnam): basin + shaft + figure mass
    const mx = cx + s * (L / 2 + 6);
    b.cyl(trim, mx, 0, fz, 4.5, 4.8, 0.9, 28);
    b.cyl(stone, mx, 0.9, fz, 0.9, 1.3, 3.2, 12);
    b.add(statue, new THREE.SphereGeometry(0.9, 10, 8), mx, 4.8, fz, 0, 0, 0, [1, 1.4, 1]);
    // balustrade along the outer terrace edge, with lamp standards
    for (const e of [-1, 1]) {
      const z = fz + e * (Wd / 2 + 8.2);
      b.box(trim, cx, 0, z, L + 18, 0.25, 0.8);
      b.box(stone, cx, 0.25, z, L + 18, 0.75, 0.35);
      b.box(trim, cx, 1.0, z, L + 18, 0.18, 0.7);
      for (let k = 0; k <= 8; k++) {
        const x = cx - (L + 18) / 2 + k * ((L + 18) / 8);
        b.box(stone, x, 0, z, 1.0, 1.35, 1.0);
        if (k % 2 === 0) {
          b.cyl(lamp, x, 1.35, z, 0.12, 0.2, 4.6, 8);
          b.box(lamp, x, 5.6, z, 1.6, 0.12, 0.12);
          for (const d of [-0.8, 0, 0.8]) b.add(lampGlobe, new THREE.SphereGeometry(0.28, 12, 8), x + d, 6.0 + (d === 0 ? 0.35 : 0), z);
        }
      }
    }
  }
  // fountain of energy (calder): big round basin, a stepped pedestal and the globe with the rider on top
  b.cyl(trim, fx, -0.4, fz, 15.5, 16, 1.1, 48);
  b.cyl(stone, fx, 0, fz, 4.8, 5.6, 2.4, 24);
  b.cyl(stone, fx, 2.4, fz, 3.4, 4.0, 3.0, 24);
  b.add(statue, new THREE.SphereGeometry(3.0, 20, 14), fx, 8.3, fz);
  b.box(statue, fx, 11.0, fz, 1.6, 2.0, 3.0);
  b.cyl(statue, fx, 13.0, fz, 0.35, 0.45, 2.2, 8);
  b.box(statue, fx, 14.4, fz, 2.6, 0.25, 0.5); // the rider's arms
  for (let k = 0; k < 8; k++) { // figures around the basin rim
    const a = (k / 8) * Math.PI * 2;
    b.box(statue, fx + Math.cos(a) * 7.5, 0, fz + Math.sin(a) * 7.5, 1.2, 1.8, 1.2);
  }
  // cypress pairs along the main axis + the forecourt
  const cyps = [cypress(12.5, 1.15), cypress(13.5, 1.05), cypress(11.5, 1.2)], leaf = leafMaterial();
  let ci = 0;
  for (let z = GARDEN.z0 + 12; z < GARDEN.z1 - 8; z += 16) for (const s of [-1, 1]) {
    if (Math.abs(z - fz) < 36) continue;
    const k = ci++, sy = 0.92 + ((k * 7) % 5) * 0.04;
    b.add(leaf, cyps[k % 3], s * 12, 0, z, k * 1.7, 0, 0, [1, sy, 1]);
  }
  // lamp standards along the walks
  for (const x of [-180, -110, -40, 40, 110, 175]) for (let z = GARDEN.z0 + 20; z < GARDEN.z1; z += 34) {
    b.cyl(lamp, x + 3.5, 0, z, 0.1, 0.18, 4.2, 8);
    b.add(lampGlobe, new THREE.SphereGeometry(0.32, 12, 8), x + 3.5, 4.5, z);
  }
  // venetian masts with banners along the avenue (ryan screened floodlights behind banners)
  for (let x = -230; x <= 230; x += 46) {
    if (Math.abs(x) < 30) continue;
    const z = GARDEN.avenue[1] - 2;
    b.cyl(lamp, x, 0, z, 0.22, 0.38, 22, 10);
    b.cyl(burnt, x, 22, z, 0.05, 0.5, 2, 8);
    b.box(burnt, x, 14, z + 0.3, 0.12, 6.5, 2.4);
    b.box(MAT.shadowBlue(), x, 16.4, z + 0.36, 0.13, 1.4, 2.4);
  }
  const trunks: [number, number, number][] = [];
  for (let z = GARDEN.z0 + 12; z < GARDEN.z1 - 8; z += 16) for (const s of [-1, 1]) if (Math.abs(z - fz) >= 36) trunks.push([s * 12, z, 1.1]);
  for (const x of [-180, -110, -40, 40, 110, 175]) for (let z = GARDEN.z0 + 20; z < GARDEN.z1; z += 34) trunks.push([x + 3.5, z, 0.25]);
  for (let x = -230; x <= 230; x += 46) if (Math.abs(x) >= 30) trunks.push([x, GARDEN.avenue[1] - 2, 0.45]);
  // the living green wall on the south boundary (james: "a wall, twenty feet high, of living green")
  b.box(MAT.cypress(), -20, 0, GARDEN.z1 + 6, 520, 6.1, 3);
  for (const m of b.meshes()) root.add(m);

  // palms: double rows on either side of the avenue of palms, canary and fan palms alternating
  // two loose rows (fewer than before), uneven spacing, mixed kinds, each tree its own height + lean
  const c = () => rnd() - 0.5; // this file's rnd is 0..1, these offsets want -0.5..0.5
  const kinds: PalmKind[] = ["canary", "fan", "date"];
  const buckets = new Map<string, [number, number, number, number, number, number][]>();
  const [a0, a1] = GARDEN.avenue;
  for (const z of [a0 + 9, a1 - 5, a1 - 11]) {
    for (let x = -470; x <= 470; x += 6.5 + (c() + 0.5) * 5.5) {
      if (Math.abs(x) < 38 || c() < (z === a1 - 11 ? 0.15 : -0.38)) continue; // third row only in patches
      const kind = kinds[Math.floor((c() + 0.5) * 2.999)], v = c() > 0 ? 1 : 0;
      const key = kind + v;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push([x + c() * 3, z + c() * 2.4, 0.78 + (c() + 0.5) * 0.4, c() * 6.28, 0.72 + (c() + 0.5) * 0.62, 0.03 + (c() + 0.5) * 0.11]);
    }
  }
  buckets.forEach((list) => list.forEach(([x, z, s]) => trunks.push([x, z, 0.42 * s])));
  buckets.forEach((list, key) => root.add(instanced(palmGeometry(key.slice(0, -1) as PalmKind, Number(key.slice(-1))), scatter(list))));

  // round trees (eucalyptus / acacia) in clumps along the garden edges and behind the green wall
  const crowns = [leafyTree({ h: 10.5, r: 3.9, green: "#6a8c45", seed: 3, detail: 1, lobes: 13 }), leafyTree({ h: 9.5, r: 3.5, green: "#79924a", seed: 19, detail: 1, lobes: 12 })];
  const trees: [number, number, number, number][] = [];
  for (let i = 0; i < 90; i++) trees.push([-300 + rnd() * 560, GARDEN.z1 + 12 + rnd() * 40, 0.8 + rnd() * 0.6, rnd() * 6.28]);
  for (let i = 0; i < 26; i++) trees.push([-252 + rnd() * 10, GARDEN.z0 + rnd() * (GARDEN.z1 - GARDEN.z0), 0.7 + rnd() * 0.5, rnd() * 6.28]);
  for (let i = 0; i < 26; i++) trees.push([210 + rnd() * 10, GARDEN.z0 + rnd() * (GARDEN.z1 - GARDEN.z0), 0.7 + rnd() * 0.5, rnd() * 6.28]);
  crowns.forEach(({ crown, trunk }, v) => {
    const mine = scatter(trees.filter((_, i) => i % 2 === v));
    root.add(instanced([new THREE.Mesh(trunk, leafMaterial("bark")), new THREE.Mesh(crown, leafMaterial())], mine));
  });
  for (const [x, z, s] of trees) trunks.push([x, z, 0.35 * s]);
  addTrunks(trunks);
  trunksDone();
  return root;
}

let gardensGroup: THREE.Group | null = null;
const getGardens = () => (gardensGroup ??= tagEra(buildGardens(), "1915") as THREE.Group);
registerSolid("1915", getGardens);

export default function Gardens() {
  const { layout, gardens, poolGeo } = useMemo(() => {
    const [fx, fz] = GARDEN.fountain;
    // built in the xy plane (y = -z) and rotated on the mesh: the reflector reads the plane off the mesh
    const parts = [-1, 1].map((s) => {
      const g = new THREE.PlaneGeometry(GARDEN.poolL, GARDEN.poolW);
      g.translate(fx + s * (POOL_GAP + GARDEN.poolL / 2), -fz, 0);
      return g;
    });
    const basin = new THREE.CircleGeometry(15.4, 48); basin.translate(fx, -fz, 0);
    const flat = [...parts, basin].map((g) => g.toNonIndexed());
    const arr = flat.flatMap((g) => Array.from(g.attributes.position.array as Float32Array));
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
    merged.computeVertexNormals();
    const uvs = new Float32Array((arr.length / 3) * 2);
    for (let i = 0; i < arr.length / 3; i++) { uvs[i * 2] = arr[i * 3] / 50; uvs[i * 2 + 1] = arr[i * 3 + 1] / 50; }
    merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    return { layout: paintLayout() as THREE.CanvasTexture, gardens: getGardens(), poolGeo: merged };
  }, []);
  const ground = useMemo(() => groundMaterial(layout), [layout]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 1177.5]} receiveShadow material={ground}>
        <planeGeometry args={[6000, 3245, 1, 1]} />
      </mesh>
      <Water geometry={poolGeo} />
      <primitive object={gardens} />
    </group>
  );
}
