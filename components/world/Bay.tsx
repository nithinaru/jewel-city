"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { backdrop } from "@/lib/layers";
import * as THREE from "three";
import { makePool } from "./Water";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { finish, NOISE_GLSL, U } from "@/lib/materials";
import { eraUp } from "@/lib/era";
import { G } from "@/lib/game";
import { logDepthFrag, logDepthVert } from "@/lib/logdepth";
import { addSolidPolys, SHORE } from "@/lib/solid";
import world from "@/lib/world.json";
import marina from "@/lib/marina.json";
import { tagEra } from "@/lib/era";
import { STATS } from "@/lib/stats";

// the bay: moving water (a few wind swells + chop, sun glint from the real light, sky from the env map),
// boats that differ by era, fog rolling over the marin headlands and in through the gate, and the
// palace of fine arts lagoon (there in 1915 and still there now).

// ---------- water
export function waterMaterial(amp: number, color: string) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.07, metalness: 0.0, envMapIntensity: 1.0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWPos; uniform float uTime; float jcDist;
        ${NOISE_GLSL}
        vec2 jcWaves(vec2 p, float t){
          vec2 g = vec2(0.0);
          // direction, frequency (rad/m), amplitude slope, speed
          vec4 W[5];
          W[0] = vec4(normalize(vec2(1.0, 0.35)), 0.07, 0.55);
          W[1] = vec4(normalize(vec2(0.55, 1.0)), 0.12, 0.32);
          W[2] = vec4(normalize(vec2(-0.45, 1.0)), 0.29, 0.16);
          W[3] = vec4(normalize(vec2(1.0, -0.6)), 0.53, 0.09);
          W[4] = vec4(normalize(vec2(0.2, -1.0)), 0.97, 0.05);
          for (int i = 0; i < 5; i++) {
            float f = W[i].z, ph = dot(W[i].xy, p) * f + t * sqrt(9.8 * f);
            // fade the short waves with distance so they don't shimmer
            float fade = exp(-jcDist * f * 0.004);
            g += W[i].xy * cos(ph) * W[i].w * fade * 0.2; // real swell slopes are gentle (~0.1)
          }
          return g;
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        jcDist = length(cameraPosition - vWPos);
        float jcFoam = smoothstep(0.62, 0.9, jcNoise(vec3(vWPos.xz * 0.11, uTime * 0.15))) * exp(-jcDist * 0.002) * ${(amp * 0.25).toFixed(3)};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.78, 0.78), jcFoam);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.05, 0.22, smoothstep(300.0, 4000.0, jcDist));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          vec2 g = jcWaves(vWPos.xz, uTime) * ${amp.toFixed(3)};
          vec2 chop = vec2(jcNoise(vec3(vWPos.xz * 0.6, uTime * 0.7)), jcNoise(vec3(vWPos.xz * 0.6 + 9.1, uTime * 0.7))) - 0.5;
          g += chop * 0.12 * ${amp.toFixed(3)} * exp(-jcDist * 0.006);
          vec3 nW = normalize(vec3(-g.x, 1.0, -g.y));
          normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
        }`);
  };
  m.customProgramCacheKey = () => `jcWater${amp}`;
  return m;
}

// ---------- the palace of fine arts lagoon: east of the rotunda, in the crook of the colonnade
const [RX, RZ] = world.fineArts.rotunda;
export const LAGOON = (() => {
  const pts: [number, number][] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const wob = 1 + 0.08 * Math.sin(a * 3 + 1.2) + 0.05 * Math.sin(a * 5 + 0.4);
    pts.push([RX + 80 + Math.cos(a) * 56 * wob, RZ + 18 + Math.sin(a) * 108 * wob]);
  }
  return pts;
})();
addSolidPolys("both", [{ pts: LAGOON, h: 1 }]);

let lagoonLod: { water: THREE.Mesh; mirror: THREE.Object3D } | null = null;
function lagoonTick(cam: THREE.Vector3) {
  if (!lagoonLod) return;
  const near = Math.hypot(cam.x - (RX + 80), cam.z - (RZ + 18)) < 420 && cam.y < 160;
  lagoonLod.mirror.visible = near; lagoonLod.water.visible = !near;
}
function lagoon() {
  const g = new THREE.Group();
  const shape = new THREE.Shape(LAGOON.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(shape, 8);
  geo.rotateX(-Math.PI / 2);
  // a real mirror up close (the rotunda in the water is the shot), cheap wavy water from far away
  const water = new THREE.Mesh(geo, waterMaterial(0.25, "#3c4a3e"));
  water.position.y = 0.12;
  water.receiveShadow = true;
  const mirrorGeo = new THREE.ShapeGeometry(shape, 8);
  const mirror = makePool(mirrorGeo, 0.0016, 1024); // the hero reflection: sharper + calmer
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = 0.14;
  lagoonLod = { water, mirror };
  g.add(water, mirror);
  // a low stone lip all the way round
  const lip = new THREE.Shape(LAGOON.map(([x, z]) => new THREE.Vector2(x, -z)));
  const inner = new THREE.Path(LAGOON.map(([x, z]) => {
    const dx = x - (RX + 80), dz = z - (RZ + 18), L = Math.hypot(dx, dz);
    return new THREE.Vector2(x - (dx / L) * 0.9, -(z - (dz / L) * 0.9));
  }));
  lip.holes.push(inner);
  const lipGeo = new THREE.ExtrudeGeometry(lip, { depth: 0.35, bevelEnabled: false });
  lipGeo.rotateX(-Math.PI / 2);
  const stone = new THREE.Mesh(lipGeo, finish({ color: "#d9cbb0", roughness: 0.85, tex: "blocks", texScale: 1.5, texAmt: 0.5, contact: 0 }));
  stone.receiveShadow = true;
  g.add(stone);
  return g;
}

// ---------- boats
function hullGeo(L: number, W: number, H: number) {
  const s = new THREE.Shape();
  s.moveTo(0, L / 2);
  s.quadraticCurveTo(W * 0.55, L * 0.25, W / 2, -L * 0.1);
  s.lineTo(W * 0.42, -L / 2); s.lineTo(-W * 0.42, -L / 2); s.lineTo(-W / 2, -L * 0.1);
  s.quadraticCurveTo(-W * 0.55, L * 0.25, 0, L / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.translate(0, -H * 0.45, 0);
  return g;
}
const tri = (a: number[], b: number[], c: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
  g.computeVertexNormals();
  return g;
};
const withColor = (g: THREE.BufferGeometry, hex: string) => {
  const q = g.index ? g.toNonIndexed() : g;
  if (q.attributes.uv) q.deleteAttribute("uv");
  if (!q.attributes.normal) q.computeVertexNormals();
  const c = new THREE.Color(hex), n = q.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  q.setAttribute("color", new THREE.Float32BufferAttribute(a, 3));
  return q;
};
function sailboat(sail: string, hull: string, scale = 1) {
  const L = 10 * scale, mast = 13 * scale;
  const parts = [
    withColor(hullGeo(L, 3.2 * scale, 1.4 * scale), hull),
    withColor(new THREE.CylinderGeometry(0.07 * scale, 0.09 * scale, mast, 5).translate(0, mast / 2, 0.6 * scale), "#d8d8d4"),
    withColor(tri([0, 1.2 * scale, 0.4 * scale], [0, mast * 0.97, 0.55 * scale], [0, 1.4 * scale, -3.8 * scale]), sail),
    withColor(tri([0, 1.0 * scale, 0.9 * scale], [0, mast * 0.85, 0.7 * scale], [0, 1.0 * scale, 4.6 * scale]), sail),
  ];
  return mergeGeometries(parts);
}
function steamer(modern: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, c: string) => { parts.push(withColor(g, c)); };
  if (modern) {
    // a white catamaran commuter ferry
    add(hullGeo(34, 4, 2.6).translate(4.2, 0, 0), "#e8e8e6");
    add(hullGeo(34, 4, 2.6).translate(-4.2, 0, 0), "#e8e8e6");
    add(new THREE.BoxGeometry(11, 3.2, 22).translate(0, 2.4, -1), "#f2f2f0");
    add(new THREE.BoxGeometry(10, 0.4, 14).translate(0, 4.2, -2), "#2b3440");
    add(new THREE.BoxGeometry(11.2, 1.0, 22.2).translate(0, 2.0, -1), "#1f2c3a");
  } else {
    // a bay ferry of the day (think eureka / berkeley): long white hull, two decks, one tall black stack
    add(hullGeo(64, 12, 4), "#2a2420");
    add(new THREE.BoxGeometry(12.4, 0.6, 58).translate(0, 2.0, 0), "#7a2a20");
    add(new THREE.BoxGeometry(11, 3.6, 48).translate(0, 3.9, 0), "#efe9dd");
    add(new THREE.BoxGeometry(9, 3, 34).translate(0, 7.2, 0), "#efe9dd");
    add(new THREE.BoxGeometry(4, 2.2, 6).translate(0, 9.8, 13), "#efe9dd");
    add(new THREE.CylinderGeometry(1.4, 1.6, 9, 10).translate(0, 13, 0), "#1c1a19");
    add(new THREE.CylinderGeometry(0.15, 0.2, 14, 5).translate(0, 14, 20), "#3a2f26");
    add(new THREE.CylinderGeometry(0.15, 0.2, 14, 5).translate(0, 14, -20), "#3a2f26");
  }
  return mergeGeometries(parts);
}

type Boat = { mesh: THREE.Mesh; era: "1915" | "2026"; x: number; z: number; dir: number; speed: number; heel: number; seed: number };
// a seeded spot in the open bay, clear of the islands and the headlands
function rand(i: number) { const s = Math.sin(i * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); }
const BOX = { x0: -2700, x1: 3200, z0: -3600, z1: SHORE - 60 };
function openWater(x: number, z: number) {
  for (const c of world.context) if (Math.hypot(x - c.pos[0], z - c.pos[1]) < c.r * 1.12) return false;
  return z < SHORE - 60;
}
function boats() {
  const list: Boat[] = [];
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
  const geos = {
    sail: sailboat("#f6f3ec", "#f0f0ee"), sail2: sailboat("#f2efe6", "#24324a"), schooner: sailboat("#d9c6a2", "#3a2c22", 2.1),
    ferry: steamer(false), cat: steamer(true),
  };
  const spec: [keyof typeof geos, "1915" | "2026", number, number][] = [
    ["sail", "2026", 16, 3.5], ["sail2", "2026", 8, 3.5], ["cat", "2026", 3, 11],
    ["ferry", "1915", 6, 6], ["schooner", "1915", 6, 3],
  ];
  let id = 1;
  for (const [k, era, n, speed] of spec) for (let i = 0; i < n; i++, id++) {
    let x = 0, z = 0;
    for (let tries = 0; tries < 30; tries++, id += 101) {
      x = BOX.x0 + rand(id) * (BOX.x1 - BOX.x0);
      // more boats near the marina, where you can see them
      z = SHORE - 80 - Math.pow(rand(id * 3.3), 1.8) * (SHORE - 80 - BOX.z0);
      if (openWater(x, z)) break;
    }
    const m = new THREE.Mesh(geos[k], mat);
    m.castShadow = false; m.userData.noSolid = true;
    list.push({ mesh: m, era, x, z, dir: rand(id * 7.1) * Math.PI * 2, speed: speed * (0.7 + rand(id * 5.9) * 0.6), heel: k.startsWith("sail") || k === "schooner" ? 0.14 : 0.0, seed: rand(id * 2.7) * 100 });
  }
  return list;
}

// ---------- fog: soft sheets that roll over the headlands and pour through the gate
const fogShader = {
  uniforms: { uTime: U.uTime, uCol: { value: new THREE.Color("#f3ece2") }, uAlpha: { value: 0.8 }, uSeed: { value: 0 } },
  vertexShader: logDepthVert(/* glsl */ `
    varying vec2 vUv; varying vec3 vWPos;
    void main(){ vUv = uv; vWPos = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`),
  fragmentShader: logDepthFrag(/* glsl */ `
    uniform float uTime; uniform vec3 uCol; uniform float uAlpha; uniform float uSeed;
    varying vec2 vUv; varying vec3 vWPos;
    ${NOISE_GLSL}
    void main(){
      vec2 p = vUv * vec2(4.0, 1.2) + vec2(uTime * 0.012 + uSeed, uSeed * 0.3);
      float n = jcFbm(vec3(p, uTime * 0.02 + uSeed));
      float body = smoothstep(0.38, 0.72, n);
      // rounded top, flat-ish bottom that sits on the water, soft sides
      float top = 1.0 - smoothstep(0.35 + 0.35 * n, 0.95, vUv.y);
      float bottom = smoothstep(0.0, 0.12, vUv.y);
      float sides = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
      float a = body * top * bottom * sides * uAlpha;
      if (a < 0.004) discard;
      vec3 c = uCol * mix(0.82, 1.06, vUv.y + n * 0.3);
      gl_FragColor = vec4(c, a);
    }`),
};
type Bank = { mesh: THREE.Mesh; x: number; z: number; drift: number; phase: number };
function fog() {
  const list: Bank[] = [];
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
  // over the headlands (they sit north-west across the strait) and spilling through the gate
  const spots: [number, number, number, number, number][] = [
    // x, z, width, height, eastward drift m/s
    [-4300, -2500, 2600, 260, 6], [-3500, -2100, 1800, 200, 7], [-5200, -3200, 3000, 330, 5],
    [-3000, -1990, 1500, 150, 9], [-2500, -2050, 1200, 120, 10], [-3900, -3300, 2400, 320, 5],
    [-6200, -1800, 3400, 240, 6], [-2000, -2300, 900, 90, 11], [-4700, -1500, 2200, 170, 6],
  ];
  spots.forEach(([x, z, w, h, drift], i) => {
    const mat = new THREE.ShaderMaterial({ ...fogShader, uniforms: { ...fogShader.uniforms, uAlpha: { value: 0.85 }, uSeed: { value: i * 3.7 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    mat.uniforms.uCol = fogShader.uniforms.uCol; // shared, so one write recolors every bank
    const m = new THREE.Mesh(g, mat);
    m.scale.set(w, h, 1); m.position.set(x, -4, z);
    m.renderOrder = 2; m.frustumCulled = false; m.userData.noSolid = true;
    list.push({ mesh: m, x, z, drift, phase: i * 0.37 });
  });
  return list;
}
export const fogColor = fogShader.uniforms.uCol;

// 2026: the yacht harbor jetties + fort mason piers that some marina buildings stand on
function jetties() {
  const g = new THREE.Group(), mat = finish({ color: "#b9b4aa", roughness: 0.9, tex: "sidewalk", texScale: 2.5, texAmt: 0.5, contact: 0 });
  for (const b of (marina as unknown as { b: number[][] }).b) {
    const xy = b.slice(1);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < xy.length; i += 2) { x0 = Math.min(x0, xy[i]); x1 = Math.max(x1, xy[i]); z0 = Math.min(z0, xy[i + 1]); z1 = Math.max(z1, xy[i + 1]); }
    if (z0 >= SHORE) continue;
    const pad = 8, top = -0.03, depth = 3;
    const add = (ax: number, bx: number, az: number, bz: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bx - ax, depth, bz - az), mat);
      m.position.set((ax + bx) / 2, top - depth / 2, (az + bz) / 2); m.receiveShadow = true; m.userData.noSolid = true; g.add(m);
    };
    add(x0 - pad, x1 + pad, z0 - pad, Math.min(z1 + pad, SHORE + 2));
    const cx = (x0 + x1) / 2;
    if (z1 + pad < SHORE) add(cx - 7, cx + 7, z1 + pad - 1, SHORE + 2); // causeway back to the shore
  }
  return tagEra(g, "2026");
}

let bayRefs: { group: THREE.Group; boats: Boat[]; banks: Bank[] } | null = null;
function getBay() {
  if (bayRefs) return bayRefs;
  const group = new THREE.Group();
  const water = new THREE.Mesh(new THREE.PlaneGeometry(40000, 20000), waterMaterial(1.0, "#33505c"));
  water.rotation.x = -Math.PI / 2; water.position.set(0, -0.6, SHORE - 10000);
  water.receiveShadow = true; water.userData.noSolid = true;
  group.add(water);
  group.add(lagoon());
  group.add(jetties());
  const b = boats(); for (const x of b) group.add(x.mesh);
  const f = fog(); for (const x of f) group.add(x.mesh);
  STATS.boats = { "1915": b.filter((x) => x.era === "1915").length, "2026": b.filter((x) => x.era === "2026").length };
  STATS.fog = f.length; STATS.lagoon = true;
  backdrop(group);
  return (bayRefs = { group, boats: b, banks: f });
}

const tmp = new THREE.Color(), day = new THREE.Color("#f6efe4"), dusk = new THREE.Color("#9aa4bd"), night = new THREE.Color("#3a3f58");
function tick(camera: THREE.Camera) {
  lagoonTick(camera.position);
  const { boats: list, banks } = getBay();
  const t = U.uTime.value;
  for (const b of list) {
    // straight course, wrapped inside the box; bob + roll with the swell
    const span = BOX.x1 - BOX.x0;
    let x = b.x + Math.cos(b.dir) * b.speed * t, z = b.z + Math.sin(b.dir) * b.speed * t * 0.35;
    x = BOX.x0 + ((((x - BOX.x0) % span) + span) % span);
    const zs = BOX.z1 - BOX.z0; z = BOX.z0 + ((((z - BOX.z0) % zs) + zs) % zs);
    const show = openWater(x, z) && eraUp(x, z, b.era, G.eraT) > 0.5;
    b.mesh.visible = show;
    if (!show) continue;
    b.mesh.position.set(x, -0.5 + Math.sin(t * 0.9 + b.seed) * 0.25, z);
    b.mesh.rotation.set(Math.sin(t * 0.7 + b.seed) * 0.03, -b.dir + Math.PI / 2, b.heel + Math.sin(t * 0.6 + b.seed * 2) * 0.05, "YXZ");
  }
  // fog faces you (turning about its vertical axis), drifts east, and breathes in and out
  const night01 = U.uFlood.value;
  tmp.copy(day).lerp(dusk, Math.min(1, night01 * 1.4)).lerp(night, Math.max(0, night01 - 0.5) * 1.6);
  fogColor.value.copy(tmp);
  for (const f of banks) {
    const cyc = ((t * f.drift) / 1400 + f.phase) % 1;
    const m = f.mesh;
    m.position.x = f.x + cyc * 1400 - 700;
    m.position.z = f.z;
    m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z);
    (m.material as THREE.ShaderMaterial).uniforms.uAlpha.value = 0.85 * Math.sin(cyc * Math.PI);
  }
}

// the 1915 ferries' courses, for the steam plumes in Life.tsx (same deterministic math as tick above)
export function ferryCourses() {
  return getBay().boats.filter((b) => b.era === "1915" && b.heel === 0).map((b) => ({ x: b.x, z: b.z, dir: b.dir, speed: b.speed }));
}
export const BAY_BOX = BOX;

export default function Bay() {
  const group = useMemo(() => getBay().group, []);
  useFrame(({ camera }) => tick(camera));
  return <primitive object={group} />;
}
