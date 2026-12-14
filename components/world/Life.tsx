"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { G } from "@/lib/game";
import { SUN } from "@/lib/look";
import { U } from "@/lib/materials";
import { ERA } from "@/lib/era";
import { logDepthFrag, logDepthVert } from "@/lib/logdepth";
import { gridsBuilt, onGridsBuilt, solidAt } from "@/lib/solid";
import { streetProps } from "@/lib/streets";
import { chunked } from "@/lib/chunks";
import { mirrorSkip } from "@/lib/layers";
import { STATS } from "@/lib/stats";
import { GARDEN } from "./Gardens";
import { BAY_BOX, ferryCourses, waterMaterial } from "./Bay";
import { tagEra } from "@/lib/era";
import world from "@/lib/world.json";

// the small stuff that makes it feel lived in. all of it moves in vertex shaders off the shared world clock
// (so film frames stay deterministic), nothing is updated per object on the cpu:
// gulls wheeling over the bay and round the tower, pigeons in the plazas that burst up when you walk into
// them, dust motes in the low golden sun, moths round the lamps at night, spray on the fountains, steam off
// the 1915 ferries' stacks, puddles at the fountain rims and leaves under the trees
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const L = { uPlayer: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } };
const { x: CX, z: CZ, r: CR } = world.court;
const FOUNTAINS = {
  energy: GARDEN.fountain,
  sunE: [CX + CR * 0.42, CZ] as [number, number],
  sunW: [CX - CR * 0.42, CZ] as [number, number],
};

// ---------- birds: one shared shader. aWing marks wing verts (±1 = tip), the rest of the motion comes per kind
const BIRD_GLSL = /* glsl */ `
  attribute float aWing; attribute vec4 aA; attribute vec4 aB;
  uniform float uTime; uniform vec3 uPlayer; uniform float uEraT;
`;
// gulls: aA = (center x, center z, radius, height), aB = (angular speed, phase, size, era: 0 both / 1 1915)
const GULL_MOVE = /* glsl */ `
  float jcAng = uTime * aB.x + aB.y;
  float jcDir = sign(aB.x);
  vec3 jcPos = vec3(aA.x + cos(jcAng) * aA.z, aA.w + sin(jcAng * 2.3 + aB.y) * 4.0, aA.y + sin(jcAng) * aA.z);
  vec2 jcT = vec2(-sin(jcAng), cos(jcAng)) * jcDir;
  float jcYaw = atan(jcT.x, jcT.y);
  float jcFlap = smoothstep(-0.2, 0.5, sin(uTime * 0.35 + aB.y * 3.0)); // spells of flapping, spells of gliding
  float jcBank = -0.45 * jcDir;
  float jcS = aB.z;
  float jcBeat = sin(uTime * 7.5 + aB.y * 11.0) * 0.55 * jcFlap + 0.12;
`;
// pigeons: aA = (x, y, z, size), aB = (phase, flee dir, flee dist, era: 0 both / 1 1915)
const PIGEON_MOVE = /* glsl */ `
  float jcD = length(aA.xz - uPlayer.xz);
  float jcScare = smoothstep(9.0, 3.0, jcD) * step(uPlayer.y, 6.0);
  vec2 jcAway = normalize(aA.xz - uPlayer.xz + vec2(0.01));
  float jcUp = pow(jcScare, 0.6);
  vec3 jcPos = vec3(aA.x, aA.y, aA.z);
  jcPos.xz += (jcAway * (2.0 + aB.z) + vec2(cos(aB.y), sin(aB.y)) * 2.0) * jcUp;
  jcPos.y += jcUp * (3.0 + aB.z * 0.8) + sin(uTime * 2.0 + aB.x) * 0.3 * jcUp;
  float jcYaw = jcScare > 0.05 ? atan(jcAway.x, jcAway.y) : aB.y + sin(uTime * 0.4 + aB.x) * 0.8;
  float jcBank = 0.0;
  float jcS = aA.w;
  float jcPeck = (1.0 - jcScare) * max(0.0, sin(uTime * 3.1 + aB.x * 7.0)) * 0.6; // head bobs while they pick at the ground
  float jcBeat = jcScare > 0.05 ? sin(uTime * 16.0 + aB.x * 9.0) * 0.9 : -0.9; // folded on the ground
`;
const BIRD_POSE = /* glsl */ `
  vec3 jcP = position;
  float jcW = aWing;
  jcP.y += abs(jcW) * jcBeat * abs(jcW) * 0.9;
  #ifdef JC_PIGEON
    if (jcP.z > 0.08 && jcW == 0.0) jcP.y -= jcPeck * 0.12; // head
  #endif
  float cb = cos(jcBank), sb = sin(jcBank), cy = cos(jcYaw), sy = sin(jcYaw);
  mat3 jcR = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(cb, sb, 0.0, -sb, cb, 0.0, 0.0, 0.0, 1.0);
`;

function birdMaterial(kind: "gull" | "pigeon", color: string) {
  const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uPlayer: L.uPlayer, uEraT: ERA.uEraT });
    const move = kind === "gull" ? GULL_MOVE : PIGEON_MOVE;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${kind === "pigeon" ? "#define JC_PIGEON\n" : ""}${BIRD_GLSL}`)
      .replace("#include <beginnormal_vertex>", `${move}\n${BIRD_POSE}\nvec3 objectNormal = jcR * normal;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif`)
      .replace("#include <begin_vertex>", `vec3 transformed = jcR * (jcP * jcS) + jcPos;
        float jcEra = aB.w > 0.5 ? step(0.5, uEraT) : 1.0;
        transformed = mix(vec3(jcPos.x, -50.0, jcPos.z), transformed, jcEra);`);
  };
  m.customProgramCacheKey = () => `jcBird-${kind}`;
  return m;
}

// a bird: body + head + tail on the z axis (forward +z), two wings out along x (aWing = ±1 at the tips)
function birdGeometry(kind: "gull" | "pigeon") {
  const parts: THREE.BufferGeometry[] = [];
  const wing = (span: number, chord: number, side: number) => {
    const g = new THREE.BufferGeometry();
    const x = span * side;
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, chord * 0.5, x * 0.55, 0.02, chord * 0.2, 0, 0, -chord * 0.4, x * 0.55, 0.02, chord * 0.2, x, 0.05, -chord * 0.15, 0, 0, -chord * 0.4], 3));
    g.setAttribute("aWing", new THREE.Float32BufferAttribute([0, side * 0.5, 0, side * 0.5, side, 0], 1));
    g.computeVertexNormals();
    return g;
  };
  const body = (geo: THREE.BufferGeometry) => { geo = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(geo.attributes)) if (k !== "position" && k !== "normal") geo.deleteAttribute(k); geo.setAttribute("aWing", new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count), 1)); return geo; };
  if (kind === "gull") {
    parts.push(body(new THREE.ConeGeometry(0.09, 0.62, 5).rotateX(Math.PI / 2)));
    parts.push(wing(0.68, 0.24, 1), wing(0.68, 0.24, -1));
  } else {
    parts.push(body(new THREE.SphereGeometry(0.11, 6, 4).scale(0.9, 0.85, 1.35).translate(0, 0.14, 0)));
    parts.push(body(new THREE.SphereGeometry(0.055, 5, 4).translate(0, 0.25, 0.13)));
    parts.push(body(new THREE.BoxGeometry(0.1, 0.02, 0.14).translate(0, 0.13, -0.17)));
    parts.push(wing(0.24, 0.16, 1).translate(0, 0.17, 0), wing(0.24, 0.16, -1).translate(0, 0.17, 0));
  }
  return mergeGeometries(parts);
}

function birds(kind: "gull" | "pigeon", color: string, A: number[], B: number[]) {
  const base = birdGeometry(kind);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
  g.setAttribute("aA", new THREE.InstancedBufferAttribute(new Float32Array(A), 4));
  g.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
  g.instanceCount = A.length / 4;
  const m = new THREE.Mesh(g, birdMaterial(kind, color));
  m.frustumCulled = false; m.userData.noSolid = true;
  return m;
}

function gulls() {
  const A: number[] = [], B: number[] = [];
  const add = (cx: number, cz: number, r: number, h: number, era = 0) => {
    A.push(cx, cz, r, h);
    B.push((rnd() < 0.5 ? -1 : 1) * (4 + rnd() * 3) / r, rnd() * 6.28, 1.5 + rnd() * 0.5, era);
  };
  // loose flocks over the water off the shore, a few right along the seawall, a ring round the tower top
  for (let f = 0; f < 9; f++) {
    const cx = -1400 + rnd() * 2800, cz = -480 - rnd() * 700;
    for (let i = 0; i < 7; i++) add(cx + (rnd() - 0.5) * 120, cz + (rnd() - 0.5) * 120, 18 + rnd() * 50, 12 + rnd() * 30);
  }
  for (let i = 0; i < 14; i++) add(-900 + rnd() * 1700, -445 - rnd() * 30, 10 + rnd() * 25, 6 + rnd() * 10);
  for (let i = 0; i < 6; i++) add(0, 0, 26 + rnd() * 14, 95 + rnd() * 25, 1); // round the tower of jewels (1915)
  for (let i = 0; i < 5; i++) add(-624, -132, 30 + rnd() * 20, 30 + rnd() * 20); // over the fine arts lagoon
  return birds("gull", "#eceae4", A, B);
}

function pigeons() {
  const A: number[] = [], B: number[] = [];
  const flock = (cx: number, cz: number, n: number, spread: number, era: number) => {
    for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * spread, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (solidAt(x, z, era ? "1915" : "2026") || solidAt(x, z, "1915") && !era) continue;
      A.push(x, 0, z, 0.9 + rnd() * 0.3);
      B.push(rnd() * 100, rnd() * 6.28, 2 + rnd() * 6, era);
      i++;
    }
  };
  const [fx, fz] = FOUNTAINS.energy;
  flock(fx + 22, fz, 26, 6, 1); flock(fx - 20, fz + 6, 22, 5, 1); flock(fx, fz - 22, 18, 5, 1);
  flock(0, GARDEN.z0 + 10, 20, 7, 1); flock(-120, GARDEN.z0 + 30, 16, 5, 1); flock(110, GARDEN.z0 + 60, 16, 5, 1);
  flock(CX, CZ + CR * 0.55, 30, 9, 1); flock(CX + 20, CZ - CR * 0.4, 20, 7, 1);
  flock(0, 30, 24, 6, 1); // the tower forecourt, right where you spawn
  flock(-528, -10, 20, 6, 0); flock(-560, -40, 14, 5, 0); // the fine arts lagoon shore, both eras
  return birds("pigeon", "#7c8088", A, B);
}

// ---------- points: motes, moths, spray, steam. one helper, each kind brings its own vertex shader
function points(n: number, attrs: Record<string, [Float32Array, number]>, vert: string, frag: string, blending: THREE.Blending = THREE.AdditiveBlending, depth = false) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  for (const [k, [a, sz]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(a, sz));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uFlood: U.uFlood, uEraT: ERA.uEraT, uSunDir: L.uSunDir, uPlayer: L.uPlayer, uScale: { value: 1 } },
    vertexShader: logDepthVert(vert), fragmentShader: logDepthFrag(frag), transparent: true, depthWrite: depth, blending,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false; p.userData.noSolid = true; p.renderOrder = 2;
  return p;
}
const SOFT_DOT = /* glsl */ `
  varying float vA; varying vec3 vC;
  void main(){
    vec2 q = gl_PointCoord - 0.5; float r = dot(q, q) * 4.0;
    if (r > 1.0) discard;
    gl_FragColor = vec4(vC * vA * (1.0 - r), 1.0);
  }
`;

// golden-hour dust in a box that follows the camera, bright when you look toward the sun
function motes() {
  const n = 900, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  return points(n, { aR: [a, 4] }, /* glsl */ `
    attribute vec4 aR; uniform float uTime; uniform float uFlood; uniform vec3 uSunDir; uniform float uScale;
    varying float vA; varying vec3 vC;
    void main(){
      vec3 box = vec3(36.0, 14.0, 36.0);
      vec3 p = aR.xyz * box + vec3(uTime * 0.25, sin(uTime * 0.3 + aR.w * 6.0) * 0.6, uTime * 0.12) + vec3(sin(uTime * 0.7 + aR.w * 20.0), 0.0, cos(uTime * 0.6 + aR.w * 17.0)) * 0.4;
      vec3 c = cameraPosition;
      p = mod(p - c + box * 0.5, box) - box * 0.5 + c;
      p.y = max(p.y, 0.2);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float d = -mv.z;
      float mu = max(dot(normalize(p - c), uSunDir), 0.0);
      float golden = 1.0 - smoothstep(0.05, 0.4, uFlood);
      float edge = smoothstep(18.0, 8.0, d) * smoothstep(0.5, 1.5, d);
      vA = golden * edge * (0.08 + pow(mu, 6.0) * 1.1) * smoothstep(40.0, 18.0, c.y) * (0.5 + 0.5 * sin(uTime * 2.0 + aR.w * 30.0));
      vC = vec3(1.0, 0.86, 0.62);
      gl_PointSize = (0.05 + aR.w * 0.05) * uScale / max(d, 0.5);
    }`, SOFT_DOT);
}

// moths: a little swarm round each lamp head, fading in with the lamps
function moths() {
  const heads: [number, number, number, number][] = []; // x, y, z, era (1 = 1915, 0 = 2026)
  for (const x of [-180, -110, -40, 40, 110, 175]) for (let z = GARDEN.z0 + 20; z < GARDEN.z1; z += 34) heads.push([x + 3.5, 4.5, z, 1]);
  for (const l of streetProps().lamps) heads.push([l.x + Math.sin(l.a ?? 0) * 1.8, 7.3, l.z + Math.cos(l.a ?? 0) * 1.8, 0]); // the head hangs off the arm
  const per = 6, n = heads.length * per, h = new Float32Array(n * 4), r = new Float32Array(n * 4);
  heads.forEach((hd, i) => { for (let k = 0; k < per; k++) { h.set(hd, (i * per + k) * 4); r.set([rnd(), rnd(), rnd(), rnd()], (i * per + k) * 4); } });
  return points(n, { aH: [h, 4], aR: [r, 4] }, /* glsl */ `
    attribute vec4 aH; attribute vec4 aR; uniform float uTime; uniform float uFlood; uniform float uEraT; uniform float uScale;
    varying float vA; varying vec3 vC;
    void main(){
      float t = uTime * (1.4 + aR.x * 1.6) + aR.y * 40.0;
      float rad = 0.35 + aR.z * 0.6;
      vec3 p = aH.xyz + vec3(cos(t) * rad, sin(t * 1.7 + aR.w * 9.0) * 0.35 + 0.15, sin(t * 1.3) * rad);
      p += vec3(sin(t * 7.0), cos(t * 9.0), sin(t * 8.0)) * 0.05; // jitter, the way moths dart
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float d = -mv.z;
      float era = aH.w > 0.5 ? smoothstep(0.5, 0.9, uEraT) : smoothstep(0.5, 0.1, uEraT);
      vA = smoothstep(0.35, 0.9, uFlood) * era * smoothstep(70.0, 25.0, d) * 0.9;
      vC = vec3(1.0, 0.9, 0.7);
      gl_PointSize = 0.07 * uScale / max(d, 0.5);
    }`, SOFT_DOT);
}

// fountain spray: jets on parabolas, recycled. aJ = (origin x, z, start height, kind), aR = randoms
function spray() {
  const jets: number[] = [], rs: number[] = [];
  const add = (x: number, z: number, y: number, kind: number, n: number) => { for (let i = 0; i < n; i++) { jets.push(x, z, y, kind); rs.push(rnd(), rnd(), rnd(), rnd()); } };
  const [fx, fz] = FOUNTAINS.energy;
  add(fx, fz, 0.6, 0, 1500); // fountain of energy: a ring of jets arching in from the basin rim
  add(fx, fz, 5.5, 1, 420); // and water spilling off the pedestal
  for (const [x, z] of [FOUNTAINS.sunE, FOUNTAINS.sunW]) add(x, z, 2.0, 1, 260);
  const n = jets.length / 4;
  return points(n, { aJ: [new Float32Array(jets), 4], aR: [new Float32Array(rs), 4] }, /* glsl */ `
    attribute vec4 aJ; attribute vec4 aR; uniform float uTime; uniform float uEraT; uniform float uFlood; uniform float uScale;
    varying float vA; varying vec3 vC;
    void main(){
      float T = aJ.w < 0.5 ? 1.7 : 1.1;
      float k = fract(uTime / T + aR.x);
      float t = k * T;
      vec3 p;
      if (aJ.w < 0.5) { // rim jets: start on the 15 m rim, arc up and in toward the middle
        float a = floor(aR.y * 24.0) / 24.0 * 6.2832 + (aR.z - 0.5) * 0.03;
        vec2 dir = vec2(cos(a), sin(a));
        vec2 o = vec2(aJ.x, aJ.y) + dir * 14.5;
        vec2 v = -dir * (6.2 + aR.w * 0.6);
        p = vec3(o.x + v.x * t, aJ.z + 6.5 * t - 4.9 * t * t, o.y + v.y * t);
      } else { // a sheet spilling off a lip, falling outward
        float a = aR.y * 6.2832;
        vec2 dir = vec2(cos(a), sin(a));
        vec2 o = vec2(aJ.x, aJ.y) + dir * (aJ.z > 3.0 ? 3.6 : 2.4);
        p = vec3(o.x + dir.x * (0.8 + aR.w) * t, aJ.z - 4.9 * t * t, o.y + dir.y * (0.8 + aR.w) * t);
      }
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float d = -mv.z;
      vA = step(0.0, p.y) * smoothstep(0.0, 0.08, k) * (1.0 - k * 0.6) * smoothstep(0.5, 0.9, uEraT) * smoothstep(260.0, 60.0, d) * 0.75;
      vC = mix(vec3(0.95, 0.97, 1.0), vec3(1.0, 0.92, 0.75), uFlood); // lit warm at night
      gl_PointSize = (0.2 + aR.z * 0.18) * uScale / max(d, 0.5);
    }`, SOFT_DOT);
}

// smoke off the 1915 ferries' stacks: puffs left behind along the course, rising and spreading downwind
function steam() {
  const courses = ferryCourses(), per = 40, n = courses.length * per;
  const c = new Float32Array(n * 4), r = new Float32Array(n * 2);
  courses.forEach((f, i) => { for (let k = 0; k < per; k++) { c.set([f.x, f.z, f.dir, f.speed], (i * per + k) * 4); r.set([k / per, rnd()], (i * per + k) * 2); } });
  const B = BAY_BOX;
  return points(n, { aC: [c, 4], aR: [r, 2] }, /* glsl */ `
    attribute vec4 aC; attribute vec2 aR; uniform float uTime; uniform float uEraT; uniform float uFlood; uniform float uScale;
    varying float vA; varying vec3 vC;
    void main(){
      float life = 14.0;
      float age = fract(uTime / life + aR.x) * life;
      float te = uTime - age;
      float span = ${(B.x1 - B.x0).toFixed(1)}, zs = ${(B.z1 - B.z0).toFixed(1)};
      float x = aC.x + cos(aC.z) * aC.w * te, z = aC.y + sin(aC.z) * aC.w * te * 0.35;
      x = ${B.x0.toFixed(1)} + mod(x - ${B.x0.toFixed(1)}, span);
      z = ${B.z0.toFixed(1)} + mod(z - ${B.z0.toFixed(1)}, zs);
      vec3 p = vec3(x, 17.5, z) + vec3(age * 1.6, age * 1.1 + sqrt(age) * 1.5, age * 0.5) + vec3(sin(aR.y * 40.0), 0.0, cos(aR.y * 31.0)) * age * 0.3;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float d = -mv.z;
      vA = (1.0 - age / life) * smoothstep(0.0, 0.6, age) * smoothstep(0.5, 0.9, uEraT) * smoothstep(5000.0, 1500.0, d) * 0.6;
      // coal/oil smoke: dark at the stack, thinning to pale grey as it spreads
      vC = mix(mix(vec3(0.32, 0.3, 0.29), vec3(0.78, 0.76, 0.74), smoothstep(0.0, 9.0, age)), vec3(0.2, 0.21, 0.26), uFlood);
      gl_PointSize = (2.0 + age * 0.9) * uScale / max(d, 1.0);
    }`, /* glsl */ `
    varying float vA; varying vec3 vC;
    void main(){
      vec2 q = gl_PointCoord - 0.5; float r = dot(q, q) * 4.0;
      // a dithered core writes depth, so the fog pass fogs the smoke at its own distance (not the far water's)
      float a = vA * (1.0 - r) * (1.0 - r);
      if (r > 1.0 || a < 0.04) discard;
      gl_FragColor = vec4(vC, min(1.0, a * 1.6));
    }`, THREE.NormalBlending, true);
}

// ---------- ground clutter: puddles round the fountains, leaves under the trees
function puddles() {
  const mat = new THREE.MeshStandardMaterial({ color: "#2a2826", roughness: 0.03, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const geo = new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2);
  const items: { x: number; z: number; y: number; a: number; s: [number, number, number] }[] = [];
  const ring = (cx: number, cz: number, r0: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28, r = r0 + rnd() * 4, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (solidAt(x, z, "1915")) continue;
      items.push({ x, y: 0.03, z, a: rnd() * 3, s: [0.35 + rnd() * 0.9, 1, 0.25 + rnd() * 0.5] });
    }
  };
  const [fx, fz] = FOUNTAINS.energy;
  ring(fx, fz, 16.5, 16);
  for (const [x, z] of [FOUNTAINS.sunE, FOUNTAINS.sunW]) ring(x, z, 9, 10);
  const g = chunked(geo, mat, items, 200, 260);
  g.renderOrder = 1;
  return g;
}

function leaves() {
  const geo = new THREE.PlaneGeometry(0.14, 0.09).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
  const items: { x: number; z: number; y: number; a: number; color: number }[] = [];
  const tones = [0x8a6a32, 0x6d5a2a, 0x9a7a3a, 0x5c5a2c, 0xa0693a];
  const patch = (cx: number, cz: number, n: number, r: number, era: "1915" | "2026") => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (solidAt(x, z, era)) continue;
      items.push({ x, y: 0.02, z, a: rnd() * 6.28, color: tones[Math.floor(rnd() * tones.length)] });
    }
  };
  // under the garden cypress rows and the palm avenue (1915), and round the fine arts lagoon (both)
  for (let z = GARDEN.z0 + 12; z < GARDEN.z1 - 8; z += 16) for (const s of [-1, 1]) patch(s * 12, z, 14, 2.5, "1915");
  for (let x = -260; x <= 260; x += 14) patch(x, (GARDEN.avenue[0] + GARDEN.avenue[1]) / 2, 10, 4, "1915");
  for (let i = 0; i < 70; i++) { const a = rnd() * 6.28; patch(-624 + Math.cos(a) * 150, -132 + Math.sin(a) * 120, 18, 4, "2026"); }
  return mirrorSkip(chunked(geo, mat, items, 80, 70));
}

// water in the fountain of energy's basin (the stone ring is in Gardens.tsx; it was dry)
function basinWater() {
  const [fx, fz] = FOUNTAINS.energy;
  const m = new THREE.Mesh(new THREE.CircleGeometry(15.0, 48).rotateX(-Math.PI / 2), waterMaterial(0.5, "#3e5a60"));
  m.position.set(fx, 0.74, fz); m.userData.noSolid = true; // just above the stone disc, inside its lip
  return tagEra(m, "1915");
}

let built: THREE.Group | null = null;
function build() {
  const g = new THREE.Group();
  const late = new THREE.Group(); // things placed against the collision grid wait for it
  const gl = gulls();
  g.add(gl, motes(), moths(), spray(), steam(), basinWater(), late);
  STATS.life = { gulls: (gl.geometry as THREE.InstancedBufferGeometry).instanceCount, pigeons: 0 };
  const place = () => {
    const p = pigeons(), q = puddles(), l = leaves();
    late.add(p, q, l);
    STATS.life = { gulls: STATS.life.gulls, pigeons: (p.geometry as THREE.InstancedBufferGeometry).instanceCount };
  };
  if (gridsBuilt()) place(); else { const off = onGridsBuilt(() => { off(); place(); }); }
  return g;
}
export const getLife = () => (built ??= build());

// dev: where the 1915 ferries are right now (same math as Bay's tick), to aim the camera at their steam
if (typeof window !== "undefined") (window as unknown as { __jcFerries: () => number[][] }).__jcFerries = () => {
  const t = U.uTime.value, B = BAY_BOX, span = B.x1 - B.x0, zs = B.z1 - B.z0;
  return ferryCourses().map((f) => {
    const x = B.x0 + ((((f.x + Math.cos(f.dir) * f.speed * t - B.x0) % span) + span) % span);
    const z = B.z0 + ((((f.z + Math.sin(f.dir) * f.speed * t * 0.35 - B.z0) % zs) + zs) % zs);
    return [Math.round(x), Math.round(z)];
  });
};

export default function Life() {
  const group = useMemo(() => getLife(), []);
  useFrame(({ gl, size }) => {
    L.uPlayer.value.copy(G.player);
    L.uSunDir.value.copy(SUN.dir);
    // point sizes are in world meters: scale by the canvas height in device pixels and the lens
    const s = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(29)));
    group.traverse((o) => { const u = ((o as THREE.Points).material as THREE.ShaderMaterial)?.uniforms?.uScale; if (u) u.value = s; });
  });
  return <primitive object={group} />;
}
