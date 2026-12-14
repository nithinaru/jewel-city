"use client";
import { useEffect, useMemo, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tagEra } from "@/lib/era";
import { Builder } from "@/lib/builder";
import { column } from "@/lib/kit";
import { finish, MAT, NOISE_GLSL, U } from "@/lib/materials";
import { gridsBuilt, onGridsBuilt, registerSolid, solidAt } from "@/lib/solid";
import { SHADOW_DIRTY } from "@/lib/perf";
import { chunked } from "@/lib/chunks";
import { mirrorSkip } from "@/lib/layers";
import { STATS } from "@/lib/stats";
import { GARDEN } from "./Gardens";
import world from "@/lib/world.json";

// the 1915 fair, alive: fairgoers in period clothes (standing in groups, sitting on benches, a few strolling),
// benches, kiosks and vendor stands, flower beds, flagpoles and bunting, signs, the court of the universe's
// colonnade with calder's "jeweled star" figures and weinman's fountains of the rising and setting sun,
// and the fadgl auto train (photos: california state library + opensfhistory wnp14.0382).
// james (1915): "flag-poles are colored spanish red. lighting standards are green, ochre, or eucalyptus blue.
// banners are ochre and cadmium." everything is instanced or merged, dense near the landmarks, sparse out
// at the edges. 1915 only: tagged so it sinks with the fair in the era morph
const FT = 0.3048;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

// ---------- vertex-colored parts. aMask = 1 where the per-person clothing tint applies
type Part = THREE.BufferGeometry;
export function vc(g: THREE.BufferGeometry, hex: string, mask = 0): Part {
  const q = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(q.attributes)) if (k !== "position" && k !== "normal") q.deleteAttribute(k);
  const c = new THREE.Color(hex), n = q.attributes.position.count;
  const col = new Float32Array(n * 3), m = new Float32Array(n).fill(mask);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  q.setAttribute("color", new THREE.BufferAttribute(col, 3));
  q.setAttribute("aMask", new THREE.BufferAttribute(m, 1));
  return q;
}
export const T = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z);
export const merge = (parts: Part[]) => mergeGeometries(parts)!;

// people are ~1.7 m, low poly (60-120 tris each), facing +z
const SKIN = ["#e6b896", "#d9a27c", "#c58b64", "#8d5a3b"];
export function man(seated: boolean, hatHex: string) {
  const p: Part[] = [];
  const hip = seated ? 0.48 : 0.9;
  if (seated) {
    for (const s of [-1, 1]) {
      p.push(vc(T(new THREE.BoxGeometry(0.15, 0.15, 0.46), s * 0.1, hip, 0.2), "#ffffff", 1)); // thighs
      p.push(vc(T(new THREE.BoxGeometry(0.13, 0.46, 0.14), s * 0.1, 0.24, 0.42), "#ffffff", 1)); // shins
      p.push(vc(T(new THREE.BoxGeometry(0.11, 0.08, 0.25), s * 0.1, 0.04, 0.48), "#1c1612"));
    }
  } else {
    for (const s of [-1, 1]) {
      p.push(vc(T(new THREE.CylinderGeometry(0.07, 0.065, 0.86, 5), s * 0.1, 0.45, 0), "#ffffff", 1));
      p.push(vc(T(new THREE.BoxGeometry(0.11, 0.08, 0.26), s * 0.1, 0.04, 0.04), "#1c1612"));
    }
  }
  p.push(vc(T(new THREE.CylinderGeometry(0.2, 0.18, 0.62, 7), 0, hip + 0.33, 0), "#ffffff", 1)); // coat
  p.push(vc(T(new THREE.BoxGeometry(0.12, 0.2, 0.02), 0, hip + 0.52, 0.18), "#efe9dc")); // shirt front
  for (const s of [-1, 1]) p.push(vc(T(new THREE.CylinderGeometry(0.05, 0.045, 0.58, 5), s * 0.24, hip + 0.32, seated ? 0.1 : 0, seated ? -0.6 : 0, 0, s * 0.08), "#ffffff", 1));
  p.push(vc(T(new THREE.SphereGeometry(0.105, 7, 5), 0, hip + 0.78, 0.01), pick(SKIN)));
  // straw boater or derby
  p.push(vc(T(new THREE.CylinderGeometry(0.19, 0.19, 0.015, 10), 0, hip + 0.86, 0), hatHex));
  p.push(vc(T(new THREE.CylinderGeometry(0.11, 0.115, hatHex === "#e3cf8c" ? 0.07 : 0.1, 9), 0, hip + 0.9, 0), hatHex));
  return merge(p);
}
export function woman(seated: boolean, hatHex: string) {
  const p: Part[] = [];
  const hip = seated ? 0.48 : 0.92;
  if (seated) {
    p.push(vc(T(new THREE.BoxGeometry(0.38, 0.16, 0.5), 0, hip, 0.2), "#ffffff", 1)); // lap
    p.push(vc(T(new THREE.CylinderGeometry(0.2, 0.26, 0.48, 8), 0, 0.24, 0.4), "#ffffff", 1)); // skirt to the ground
  } else {
    p.push(vc(T(new THREE.CylinderGeometry(0.17, 0.3, 0.92, 9), 0, 0.46, 0), "#ffffff", 1)); // ankle-length skirt
  }
  p.push(vc(T(new THREE.CylinderGeometry(0.15, 0.16, 0.5, 7), 0, hip + 0.25, 0), "#f2ede2")); // white shirtwaist
  for (const s of [-1, 1]) p.push(vc(T(new THREE.CylinderGeometry(0.042, 0.04, 0.52, 5), s * 0.19, hip + 0.26, seated ? 0.1 : 0.02, seated ? -0.7 : -0.1, 0, s * 0.06), "#f2ede2"));
  p.push(vc(T(new THREE.SphereGeometry(0.1, 7, 5), 0, hip + 0.64, 0.01), pick(SKIN)));
  p.push(vc(T(new THREE.SphereGeometry(0.09, 6, 4), 0, hip + 0.68, -0.05), "#3b2a1e")); // hair up
  // the big 1910s hat: wide brim + crown + a band
  p.push(vc(T(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 12), 0, hip + 0.74, 0), hatHex, 0.4));
  p.push(vc(T(new THREE.CylinderGeometry(0.13, 0.15, 0.1, 9), 0, hip + 0.79, 0), hatHex, 0.4));
  return merge(p);
}
export function child() {
  const p: Part[] = [];
  for (const s of [-1, 1]) p.push(vc(T(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 5), s * 0.07, 0.25, 0), "#2b2b33"));
  p.push(vc(T(new THREE.CylinderGeometry(0.13, 0.15, 0.4, 7), 0, 0.68, 0), "#ffffff", 1)); // sailor suit / pinafore
  p.push(vc(T(new THREE.BoxGeometry(0.28, 0.06, 0.12), 0, 0.88, -0.08), "#1f2c55"));
  p.push(vc(T(new THREE.SphereGeometry(0.09, 7, 5), 0, 1.0, 0.01), pick(SKIN)));
  p.push(vc(T(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8), 0, 1.08, 0), "#f2ede2"));
  return merge(p);
}

// clothing palettes: men in dark wool suits, women in white, cream, navy, lavender, dusty rose
export const MEN = ["#24232a", "#2e2a26", "#3b3530", "#1f2533", "#4a4238", "#57524a", "#c9bfa8"];
export const WOMEN = ["#f1ece2", "#e7dcc6", "#2c3550", "#7d6f8f", "#b98a86", "#d9cfb9", "#5e6b52", "#efe6d2", "#3a2f2a"];
export const KIDS = ["#f1ece2", "#e9e2d2", "#9fb0c9"];

// one material for every person: vertex color × (clothing tint where aMask is set). walkers move in the shader
export function peopleMaterial(walk: boolean) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float aMask; uniform float uTime;
        ${walk ? "attribute vec4 aPath; attribute vec2 aWalk;" : ""}`)
      .replace("#include <color_vertex>", `vColor = vec4(1.0); vColor.rgb *= color.rgb;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aMask);
        #endif`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        ${walk ? `{
          // stroll back and forth along a path (aPath = from.xz, to.xz), turning round at each end
          float L = length(aPath.zw - aPath.xy);
          float u = uTime * aWalk.x / max(L, 0.1) + aWalk.y;
          float k = abs(fract(u * 0.5) * 2.0 - 1.0); // ping-pong 0..1
          float dir = fract(u * 0.5) < 0.5 ? 1.0 : -1.0;
          vec2 d = normalize(aPath.zw - aPath.xy) * dir;
          float step = uTime * aWalk.x * 3.1 + aWalk.y * 40.0;
          // legs scissor, a little bob
          float leg = transformed.y < 0.86 ? sign(transformed.x) * sin(step) * (0.86 - transformed.y) * 0.45 : 0.0;
          transformed.z += leg;
          transformed.y += abs(cos(step)) * 0.035;
          float a = atan(d.x, d.y);
          float c = cos(a), sn = sin(a);
          transformed = vec3(transformed.x * c + transformed.z * sn, transformed.y, -transformed.x * sn + transformed.z * c);
          vec2 p = mix(aPath.xy, aPath.zw, k);
          transformed.xz += p;
          objectNormal = vec3(objectNormal.x * c + objectNormal.z * sn, objectNormal.y, -objectNormal.x * sn + objectNormal.z * c);
        }` : ""}`);
  };
  m.customProgramCacheKey = () => (walk ? "jcPeopleWalk" : "jcPeople");
  return m;
}

// ---------- props, vertex colored
function benchGeo() {
  const p: Part[] = [];
  for (let i = 0; i < 4; i++) p.push(vc(new THREE.BoxGeometry(1.9, 0.04, 0.09).translate(0, 0.45, -0.18 + i * 0.12), "#8a6440")); // seat slats
  for (let i = 0; i < 3; i++) p.push(vc(new THREE.BoxGeometry(1.9, 0.08, 0.03).translate(0, 0.6 + i * 0.13, -0.27).rotateX(-0.12), "#8a6440")); // back
  for (const s of [-0.85, 0.85]) {
    p.push(vc(new THREE.BoxGeometry(0.06, 0.45, 0.5).translate(s, 0.22, -0.02), "#2f4a3a"));
    p.push(vc(new THREE.BoxGeometry(0.06, 0.5, 0.06).translate(s, 0.7, -0.3), "#2f4a3a"));
    p.push(vc(new THREE.BoxGeometry(0.06, 0.05, 0.45).translate(s, 0.66, -0.05), "#2f4a3a"));
  }
  return merge(p);
}
// an octagonal refreshment kiosk: counter, posts, a striped tent roof, a finial with a pennant
function kioskGeo(stripe: string) {
  const p: Part[] = [];
  p.push(vc(new THREE.CylinderGeometry(1.7, 1.75, 1.05, 8).translate(0, 0.52, 0), "#e8dcc0"));
  p.push(vc(new THREE.CylinderGeometry(1.8, 1.8, 0.08, 8).translate(0, 1.07, 0), "#6b4a2e"));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; p.push(vc(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 5).translate(Math.cos(a) * 1.65, 1.85, Math.sin(a) * 1.65), "#3f5a46")); }
  for (let k = 0; k < 16; k++) { // the roof in 16 gores, alternating colors
    const g = new THREE.ConeGeometry(2.25, 1.5, 16, 1, true, (k / 16) * Math.PI * 2, Math.PI / 8).translate(0, 3.35, 0);
    p.push(vc(g, k % 2 ? "#f2ead8" : stripe));
  }
  p.push(vc(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4).translate(0, 4.5, 0), "#a8402e"));
  p.push(vc(new THREE.ConeGeometry(0.2, 0.5, 3).rotateZ(-Math.PI / 2).translate(0.25, 4.8, 0), stripe));
  return merge(p);
}
// a vendor's push cart with an umbrella (peanuts, popcorn, ice cream)
function cartGeo() {
  const p: Part[] = [];
  p.push(vc(new THREE.BoxGeometry(1.4, 0.7, 0.8).translate(0, 0.75, 0), "#a8402e"));
  p.push(vc(new THREE.BoxGeometry(1.45, 0.08, 0.85).translate(0, 1.12, 0), "#e8dcc0"));
  for (const s of [-1, 1]) p.push(vc(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 10).rotateX(Math.PI / 2).translate(-0.3, 0.38, s * 0.45), "#3a2c20"));
  p.push(vc(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 4).translate(0.3, 1.9, 0), "#3a2c20"));
  for (let k = 0; k < 8; k++) p.push(vc(new THREE.ConeGeometry(1.0, 0.45, 8, 1, true, (k / 8) * Math.PI * 2, Math.PI / 4).translate(0.3, 2.75, 0), k % 2 ? "#f2ead8" : "#2f6d5a"));
  return merge(p);
}
// a planting bed: a low stone curb + a mound of flowers (colors come from the shader)
function urnPlanter() {
  const p: Part[] = [];
  p.push(vc(new THREE.BoxGeometry(0.8, 0.5, 0.8).translate(0, 0.25, 0), "#e3d6ba"));
  p.push(vc(new THREE.LatheGeometry([[0, 0], [0.25, 0], [0.18, 0.15], [0.5, 0.55], [0.55, 0.75], [0, 0.75]].map(([r, h]) => new THREE.Vector2(r, h)), 10).translate(0, 0.5, 0), "#e3d6ba"));
  p.push(vc(new THREE.SphereGeometry(0.6, 8, 5).scale(1, 0.6, 1).translate(0, 1.3, 0), "#5f7d3a"));
  for (let k = 0; k < 6; k++) { const a = k * 1.05; p.push(vc(new THREE.SphereGeometry(0.16, 5, 4).translate(Math.cos(a) * 0.4, 1.45, Math.sin(a) * 0.4), ["#d8452e", "#f2c43a", "#e88aa0"][k % 3])); }
  return merge(p);
}
// the fadgl auto train: a little tractor pulling open trailers with bench seats under fringed canopies
function trainGeo() {
  const p: Part[] = [];
  p.push(vc(new THREE.BoxGeometry(1.5, 1.0, 2.2).translate(0, 0.85, 0), "#2f4a3a")); // tractor body
  p.push(vc(new THREE.BoxGeometry(1.3, 0.9, 1.0).translate(0, 1.75, -0.4), "#2f4a3a"));
  p.push(vc(new THREE.BoxGeometry(1.6, 0.06, 1.6).translate(0, 2.25, -0.4), "#e8dcc0"));
  for (const [x, z] of [[-0.75, 0.7], [0.75, 0.7], [-0.75, -0.8], [0.75, -0.8]]) p.push(vc(new THREE.CylinderGeometry(0.36, 0.36, 0.18, 10).rotateZ(Math.PI / 2).translate(x, 0.36, z), "#1c1612"));
  for (let c = 0; c < 3; c++) {
    const z0 = -2.6 - c * 4.4;
    p.push(vc(new THREE.BoxGeometry(1.8, 0.25, 3.8).translate(0, 0.55, z0 - 1.6), "#7a5236")); // low floor (james: its first step "so low to the ground")
    for (let r = 0; r < 4; r++) p.push(vc(new THREE.BoxGeometry(1.7, 0.4, 0.35).translate(0, 0.85, z0 - 0.3 - r * 0.9), "#8a6440"));
    for (const x of [-0.85, 0.85]) for (const zz of [z0 - 0.1, z0 - 3.1]) p.push(vc(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 4).translate(x, 1.5, zz), "#3f5a46"));
    p.push(vc(new THREE.BoxGeometry(2.0, 0.06, 3.6).translate(0, 2.35, z0 - 1.6), "#f2ead8"));
    for (let f = 0; f < 10; f++) p.push(vc(new THREE.BoxGeometry(0.34, 0.18, 0.02).translate(0, 2.24, z0 + 0.2 - f * 0.36).rotateY(0), f % 2 ? "#c8553d" : "#f2ead8"));
    for (const [x, z] of [[-0.85, z0 - 0.8], [0.85, z0 - 0.8], [-0.85, z0 - 2.6], [0.85, z0 - 2.6]]) p.push(vc(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 8).rotateZ(Math.PI / 2).translate(x, 0.26, z), "#1c1612"));
  }
  return merge(p);
}

// ---------- signs: an atlas of 1915-style lettering, painted once
const SIGNS = ["INFORMATION", "TOWER OF JEWELS", "PALACE OF FINE ARTS", "AVENUE OF PALMS", "SOUTH GARDENS", "COURT OF THE UNIVERSE", "SOUVENIRS · POST CARDS", "ICE CREAM 5¢", "HOT PEANUTS", "FADGL AUTO TRAIN · 10¢", "TO THE ZONE →", "REST & REFRESHMENT"];
function signAtlas() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 1024;
  const g = c.getContext("2d")!;
  SIGNS.forEach((t, i) => {
    const y = i * 84;
    g.fillStyle = i % 3 === 1 ? "#2f4a3a" : "#1f2c45"; g.fillRect(0, y, 1024, 84);
    g.strokeStyle = "#d8b46a"; g.lineWidth = 6; g.strokeRect(8, y + 8, 1008, 68);
    g.fillStyle = "#f2e6c8"; g.font = `600 44px "Iowan Old Style", "Palatino Linotype", Georgia, serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    // wide-spaced roman capitals, the way the fair's directional signs were lettered
    const spaced = t.split("").join(String.fromCharCode(8202));
    g.fillText(spaced, 512, y + 44, 960);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return t;
}
export function signGeo(i: number, w: number) {
  const g = new THREE.PlaneGeometry(w, w / 12.2, 1, 1);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const v0 = (i * 84) / 1024, v1 = ((i + 1) * 84) / 1024;
  for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) > 0.5 ? v0 : v1);
  return g;
}

// ---------- flags: a subdivided plane that ripples in the vertex shader, instanced with a color each
export function flagMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", `#include <begin_vertex>
      {
        float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
        float w = transformed.x; // 0 at the pole
        transformed.z += sin(w * 2.6 - uTime * 4.2 + ph) * 0.18 * w + sin(w * 5.1 - uTime * 6.3 + ph) * 0.05 * w;
        transformed.y -= w * w * 0.03;
      }`);
  };
  m.customProgramCacheKey = () => "jcFlag";
  return m;
}
// bunting pennants: one small triangle, thousands of instances
function pennantMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", `#include <begin_vertex>
      transformed.z += sin(uTime * 3.0 + instanceMatrix[3].x * 0.8 + instanceMatrix[3].z * 0.5) * 0.08 * (-transformed.y);`);
  };
  m.customProgramCacheKey = () => "jcPennant";
  return m;
}

// flower beds: the color is painted per pixel from noise (reds, golds, pinks, whites over green)
export function bedMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <project_vertex>", `#include <project_vertex>
      vec4 jw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        jw = instanceMatrix * jw;
      #endif
      vWP = (modelMatrix * jw).xyz;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vWP;\n${NOISE_GLSL}`).replace("#include <color_fragment>", `#include <color_fragment>
      {
        float n = jcNoise(vWP * 9.0), m = jcNoise(vWP * 1.3 + 4.0);
        vec3 leaf = vec3(0.22, 0.33, 0.14) * (0.7 + 0.5 * jcNoise(vWP * 7.0));
        vec3 f1 = mix(vec3(0.85, 0.2, 0.15), vec3(0.95, 0.75, 0.2), step(0.5, m));
        vec3 f2 = mix(vec3(0.92, 0.55, 0.65), vec3(0.95, 0.93, 0.88), step(0.45, jcNoise(vWP * 0.9 + 9.0)));
        vec3 fl = mix(f1, f2, step(0.55, jcNoise(vWP * 1.4 + 2.0)));
        diffuseColor.rgb = mix(leaf, fl, smoothstep(0.5, 0.58, n) * step(0.25, vWP.y));
      }`);
  };
  m.customProgramCacheKey = () => "jcBed";
  return m;
}

// ---------- placement
const { x: CX, z: CZ, r: CR } = world.court;
const PEOPLE_IN = (x: number, z: number) => x > -700 && x < 640 && z > -460 && z < 260;
// fairgoers per 100 m², by where you are: thick on the axis, in the gardens and courts, thin at the edges
function density(x: number, z: number) {
  let d = 0.02;
  if (x > -260 && x < 225 && z > GARDEN.z0 - 4 && z < GARDEN.z1) d = 0.35; // south gardens
  if (z > GARDEN.avenue[0] - 2 && z < GARDEN.avenue[1] + 2 && x > -480 && x < 480) d = 0.5; // avenue of palms
  if (Math.abs(x) < 45 && z > -10 && z < GARDEN.avenue[1] + 6) d = 0.9; // tower forecourt + the arch
  if (Math.hypot(x - CX, z - CZ) < CR) d = 0.55; // court of the universe
  if (Math.hypot(x - (world.fineArts.rotunda[0] + 80), z - (world.fineArts.rotunda[1] + 18)) < 140) d = Math.max(d, 0.25);
  if (z > -440 && z < -405 && x > -600 && x < 640) d = 0.3; // the esplanade on the bay
  const fx = GARDEN.fountain[0], fz = GARDEN.fountain[1];
  if (Math.hypot(x - fx, z - fz) < 34) d = 0.8; // round the fountain of energy
  return d;
}
const clearAt = (x: number, z: number, r = 0.8) => !solidAt(x, z, "1915") && !solidAt(x + r, z, "1915") && !solidAt(x - r, z, "1915") && !solidAt(x, z + r, "1915") && !solidAt(x, z - r, "1915");

export type Inst = { x: number; z: number; a: number; k: number; color: number; y?: number };
function placeAll() {
  seed = 1915;
  const standing: Inst[] = [], walkers: { from: [number, number]; to: [number, number]; k: number; color: number; speed: number; ph: number }[] = [];
  const benches: Inst[] = [], seated: Inst[] = [];
  // benches along the garden walks (between the lamp standards), facing the lawns, and round the fountain
  for (const x of [-180, -110, -40, 40, 110, 175]) for (let z = GARDEN.z0 + 37; z < GARDEN.z1 - 10; z += 34) for (const s of [-1, 1]) {
    const bx = x + s * 4.2, bz = z;
    if (clearAt(bx, bz, 1.2)) benches.push({ x: bx, z: bz, a: s > 0 ? -Math.PI / 2 : Math.PI / 2, k: 0, color: 0 });
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, r = 26, bx = GARDEN.fountain[0] + Math.cos(a) * r, bz = GARDEN.fountain[1] + Math.sin(a) * r;
    if (clearAt(bx, bz, 1.2)) benches.push({ x: bx, z: bz, a: Math.atan2(-Math.cos(a), -Math.sin(a)), k: 0, color: 0 });
  }
  for (let k = 0; k < 24; k++) { // round the court of the universe's sunken garden
    const a = (k / 24) * Math.PI * 2, r = CR * 0.72, bx = CX + Math.cos(a) * r, bz = CZ + Math.sin(a) * r;
    if (clearAt(bx, bz, 1.2)) benches.push({ x: bx, z: bz, a: Math.atan2(-Math.cos(a), -Math.sin(a)), k: 0, color: 0 });
  }
  for (let x = -460; x < 460; x += 24) { // under the palms, facing the gardens
    if (Math.abs(x) < 50) continue;
    const bz = GARDEN.avenue[1] - 1.5;
    if (clearAt(x, bz, 1.2)) benches.push({ x, z: bz, a: 0, k: 0, color: 0 });
  }
  // people on most benches
  for (const b of benches) {
    const n = rnd() < 0.25 ? 0 : 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 0.6, c = Math.cos(b.a), s = Math.sin(b.a);
      const w = rnd() < 0.55;
      seated.push({ x: b.x + c * u + s * 0.05, z: b.z - s * u + c * 0.05, a: b.a, k: w ? 1 : 0, color: new THREE.Color(pick(w ? WOMEN : MEN)).getHex() });
    }
  }
  // standing fairgoers: rejection-sample the fair by density, often in little groups facing each other
  const tries = 60000;
  for (let t = 0; t < tries && standing.length < 2600; t++) {
    const x = -700 + rnd() * 1340, z = -460 + rnd() * 720;
    if (!PEOPLE_IN(x, z) || rnd() * 100 > density(x, z) * 100) continue;
    if (rnd() > 0.35) continue;
    const g = rnd() < 0.55 ? 1 : 2 + Math.floor(rnd() * 3);
    const face = rnd() * Math.PI * 2;
    for (let i = 0; i < g; i++) {
      const a = (i / g) * Math.PI * 2 + face, r = g === 1 ? 0 : 0.55 + rnd() * 0.25;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!clearAt(px, pz, 0.45)) continue;
      const kind = rnd() < 0.08 ? 2 : rnd() < 0.5 ? 1 : 0;
      const col = kind === 2 ? pick(KIDS) : pick(kind === 1 ? WOMEN : MEN);
      standing.push({ x: px, z: pz, a: g === 1 ? rnd() * 6.28 : Math.atan2(x - px, z - pz) + (rnd() - 0.5) * 0.4, k: kind, color: new THREE.Color(col).getHex() });
    }
  }
  // strollers: up and down the walks
  const walks: [number, number, number, number][] = [];
  for (const x of [-180, -110, -40, 40, 110, 175]) walks.push([x, GARDEN.z0 + 4, x, GARDEN.z1 - 4]);
  walks.push([-9 + 3, GARDEN.z0, -9 + 3, GARDEN.z1], [6, GARDEN.z0, 6, GARDEN.z1]);
  for (const z of [GARDEN.z0 + 34, GARDEN.z1 - 34, GARDEN.z0 + 3]) walks.push([-245, z, 210, z]);
  for (const z of [GARDEN.avenue[0] + 6, GARDEN.avenue[0] + 13]) walks.push([-470, z, 470, z]);
  walks.push([-560, -425, 600, -425], [-560, -418, 600, -418]);
  for (let i = 0; i < 520; i++) {
    const w = walks[Math.floor(rnd() * walks.length)];
    const off = (rnd() - 0.5) * 2.4;
    const horiz = Math.abs(w[1] - w[3]) < 1;
    const from: [number, number] = [w[0] + (horiz ? 0 : off), w[1] + (horiz ? off : 0)];
    const to: [number, number] = [w[2] + (horiz ? 0 : off), w[3] + (horiz ? off : 0)];
    // a stretch of the walk, not all of it
    const u0 = rnd() * 0.7, u1 = Math.min(1, u0 + 0.15 + rnd() * 0.3);
    const f: [number, number] = [from[0] + (to[0] - from[0]) * u0, from[1] + (to[1] - from[1]) * u0];
    const t2: [number, number] = [from[0] + (to[0] - from[0]) * u1, from[1] + (to[1] - from[1]) * u1];
    if (!clearAt(f[0], f[1], 0.4) || !clearAt(t2[0], t2[1], 0.4) || !clearAt((f[0] + t2[0]) / 2, (f[1] + t2[1]) / 2, 0.4)) continue;
    const kind = rnd() < 0.5 ? 1 : 0;
    walkers.push({ from: f, to: t2, k: kind, color: new THREE.Color(pick(kind ? WOMEN : MEN)).getHex(), speed: 1.0 + rnd() * 0.5, ph: rnd() * 10 });
  }
  return { standing, seated, benches, walkers };
}

// ---------- build
// tiled + distance culled (a fairgoer 300 m off is a couple of pixels): chunked() from lib/chunks
export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, list: Inst[], opts: { cast?: boolean; scale?: number; tile?: number; far?: number } = {}) {
  const items = list.map((it, i) => {
    const s = (opts.scale ?? 1) * (0.94 + ((i * 7919) % 13) / 100);
    return { x: it.x, y: it.y, z: it.z, a: it.a, s: [s, s, s] as [number, number, number], color: it.color || undefined };
  });
  return mirrorSkip(chunked(geo, mat, items, opts.tile ?? 170, opts.far ?? 250, { cast: opts.cast }));
}

function buildCourt(b: Builder) {
  // the colonnade round the court: 14 pairs of columns a quadrant, 5 ft across, 48 ft high (todd), an
  // entablature on top, and calder's "jeweled star" figures "ninety times repeated against the sky" (james)
  const stone = MAT.travertine(), trim = MAT.travertinePlain(), statue = MAT.statue();
  const H = 48 * FT, rC = CR * 0.9, rIn = rC - 2.4; // inside the oval, in front of the palace walls
  const arcs: [number, number][] = [[0.17, 1.4], [Math.PI - 1.4, Math.PI - 0.17], [Math.PI + 0.17, Math.PI + 1.15], [-1.15, -0.17]];
  const stars: [number, number, number][] = [];
  arcs.forEach(([a0, a1]) => {
    for (let i = 0; i < 14; i++) {
      const a = a0 + ((i + 0.5) / 14) * (a1 - a0);
      for (const r of [rC, rIn]) column(b, stone, trim, CX + Math.cos(a) * r, 0, CZ + Math.sin(a) * r, (5 * FT) / 2, H, 12);
    }
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (i / n) * (a1 - a0), a2 = a0 + ((i + 1) / n) * (a1 - a0);
      const rm = (rC + rIn) / 2;
      if (i < n) {
        const x0 = CX + Math.cos(a) * rm, z0 = CZ + Math.sin(a) * rm, x1 = CX + Math.cos(a2) * rm, z1 = CZ + Math.sin(a2) * rm;
        const len = Math.hypot(x1 - x0, z1 - z0) + 0.3, ry = Math.atan2(-(z1 - z0), x1 - x0);
        b.add(trim, new THREE.BoxGeometry(len, 1.6, 4.6), (x0 + x1) / 2, H + 0.8, (z0 + z1) / 2, ry);
        b.add(stone, new THREE.BoxGeometry(len, 1.2, 4.2), (x0 + x1) / 2, H + 2.2, (z0 + z1) / 2, ry);
        b.add(trim, new THREE.BoxGeometry(len, 0.6, 5.2), (x0 + x1) / 2, H + 3.1, (z0 + z1) / 2, ry);
      }
      stars.push([CX + Math.cos(a) * rm, CZ + Math.sin(a) * rm, a]);
    }
  });
  // the star maidens: a standing figure with a five-pointed star crown
  const fig = new THREE.LatheGeometry([[0.001, 0], [0.55, 0], [0.48, 0.9], [0.36, 2.0], [0.32, 2.3], [0.001, 2.35]].map(([r, h]) => new THREE.Vector2(r, h)), 9);
  const head = new THREE.SphereGeometry(0.24, 8, 6);
  const star = new THREE.OctahedronGeometry(0.75, 0).scale(1, 1, 0.25);
  for (const [x, z, a] of stars.slice(0, 90)) {
    b.add(statue, fig, x, H + 3.4, z, Math.PI / 2 - a);
    b.add(statue, head, x, H + 3.4 + 2.55, z);
    b.add(statue, star, x, H + 3.4 + 3.45, z, Math.PI / 2 - a);
  }
  // weinman's fountains of the rising sun (east) and the setting sun (west) in the sunken garden: a basin,
  // a die carved with reliefs ("day triumphant" / "the mysteries of dusk"), a tall shaft, the winged figure
  for (const s of [1, -1]) {
    const x = CX + s * CR * 0.42, z = CZ;
    b.cyl(trim, x, 0, z, 7.5, 7.8, 0.8, 32);
    b.cyl(MAT.recess(), x, 0.05, z, 7.0, 7.0, 0.8, 32);
    b.box(stone, x, 0.8, z, 3.2, 3.6, 3.2);
    b.box(statue, x, 1.6, z, 3.35, 1.8, 3.35);
    b.cyl(stone, x, 4.4, z, 0.9, 1.1, 18, 16);
    b.cyl(trim, x, 22.4, z, 1.4, 1.0, 1.0, 16);
    // the figure: rising sun = a youth, chest forward, wings spread; setting sun = drooping, wings folding
    b.add(statue, fig, x, 23.4, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? -0.15 : 0.25, 0, [0.9, 1.1, 0.9]);
    b.add(statue, head, x + s * 0.2, 26.1, z);
    for (const w of [-1, 1]) b.add(statue, new THREE.BoxGeometry(0.15, s > 0 ? 2.6 : 1.8, s > 0 ? 2.2 : 1.2), x - s * 0.2, 25.2 + (s > 0 ? 0.6 : -0.2), z + w * (s > 0 ? 1.3 : 0.7), 0, w * (s > 0 ? 0.7 : 0.25), 0);
  }
}

function flagPoles() {
  // red masts along the palace roofs + the fair's banners in ochre and cadmium (james), with some national
  // flags of the exhibiting countries mixed in
  const poles: Inst[] = [], flags: Inst[] = [];
  const COLS = ["#d79a2e", "#e8b23a", "#c8553d", "#d79a2e", "#e8b23a", "#2f4f8a", "#f2ede2", "#2f6d5a"];
  for (const p of world.palaces) {
    const y = (p.wall ?? 21.3) + 1;
    const edges: [number, number, number, number][] = [
      [p.x - p.w / 2, p.z + p.d / 2, p.x + p.w / 2, p.z + p.d / 2], [p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z - p.d / 2],
      [p.x - p.w / 2, p.z - p.d / 2, p.x - p.w / 2, p.z + p.d / 2], [p.x + p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2],
    ];
    for (const [x0, z0, x1, z1] of edges) {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 22);
      for (let i = 1; i < n; i++) {
        const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
        poles.push({ x, z, a: 0, k: 0, color: 0, y });
        flags.push({ x, z, a: 0.4, k: 0, color: new THREE.Color(COLS[(i + poles.length) % COLS.length]).getHex(), y: y + 6.2 });
      }
    }
  }
  return { poles, flags };
}

function bunting() {
  // strings of pennants between the lamp standards along the garden walks and across the avenue of palms
  const out: Inst[] = [];
  const COLS = ["#c8553d", "#f2ede2", "#2f4f8a", "#e8b23a"];
  const string = (x0: number, z0: number, x1: number, z1: number, h: number, sag: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 0.55), a = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      out.push({ x: x0 + (x1 - x0) * u, z: z0 + (z1 - z0) * u, y: h - sag * 4 * u * (1 - u), a, k: 0, color: new THREE.Color(COLS[i % COLS.length]).getHex() });
    }
  };
  for (const x of [-180, -110, -40, 40, 110, 175]) for (let z = GARDEN.z0 + 20; z + 34 < GARDEN.z1; z += 34) string(x + 3.5, z, x + 3.5, z + 34, 4.3, 1.1);
  for (let x = -230; x + 46 <= 230; x += 46) {
    if (Math.abs(x) < 30 || Math.abs(x + 46) < 30) continue;
    string(x, GARDEN.avenue[1] - 2, x + 46, GARDEN.avenue[1] - 2, 13, 3);
  }
  return out;
}

// the court colonnade is architecture: solid, so it's registered with the collision grid up front
let court: THREE.Group | null = null;
export const getCourt = () => { if (!court) { const cb = new Builder(); buildCourt(cb); court = tagEra(cb.group(), "1915") as THREE.Group; } return court; };
registerSolid("1915", getCourt);

let built: { group: THREE.Group; walkMat: THREE.Material; train: THREE.Object3D } | null = null;
function build() {
  if (built) return built;
  const group = new THREE.Group();
  const { standing, seated, benches, walkers } = placeAll();
  const pm = peopleMaterial(false);
  seed = 99;
  const kinds = [man(false, "#e3cf8c"), woman(false, "#f2ede2"), child()];
  const sit = [man(true, "#e3cf8c"), woman(true, "#e9dcc4")];
  [0, 1, 2].forEach((k) => {
    const list = standing.filter((s) => s.k === k);
    group.add(instanced(kinds[k], pm, list, { cast: true }));
  });
  [0, 1].forEach((k) => group.add(instanced(sit[k], pm, seated.filter((s) => s.k === k), { cast: true })));
  // strollers: the path goes in instance attributes, the shader walks them (no per-frame cpu work)
  const wm = peopleMaterial(true);
  [0, 1].forEach((k) => {
    const list = walkers.filter((w) => w.k === k);
    const geo = (k ? woman(false, "#f2ede2") : man(false, "#e3cf8c")).clone();
    const im = new THREE.InstancedMesh(geo, wm, Math.max(1, list.length));
    im.count = list.length;
    const path = new Float32Array(list.length * 4), walk = new Float32Array(list.length * 2), col = new THREE.Color();
    list.forEach((w, i) => {
      path.set([w.from[0], w.from[1], w.to[0], w.to[1]], i * 4); walk.set([w.speed, w.ph], i * 2);
      im.setMatrixAt(i, new THREE.Matrix4()); // position comes from aPath
      im.setColorAt(i, col.setHex(w.color));
    });
    geo.setAttribute("aPath", new THREE.InstancedBufferAttribute(path, 4));
    geo.setAttribute("aWalk", new THREE.InstancedBufferAttribute(walk, 2));
    // the matrices are identity, so cull against where the paths actually are
    im.frustumCulled = false; im.userData.noSolid = true;
    group.add(im);
  });
  // props
  group.add(instanced(benchGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), benches, { cast: true }));
  const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  seed = 3;
  const kiosks: Inst[] = [], carts: Inst[] = [], urns: Inst[] = [];
  for (let x = -440; x <= 440; x += 88) if (Math.abs(x) > 60 && clearAt(x, GARDEN.avenue[0] + 9, 2.4)) kiosks.push({ x, z: GARDEN.avenue[0] + 9, a: rnd() * 6, k: 0, color: 0 });
  for (const [x, z] of [[-60, GARDEN.z1 - 14], [60, GARDEN.z1 - 14], [CX - CR * 0.85, CZ + 40], [CX + CR * 0.85, CZ + 40], [-480, -100], [-470, 20], [420, 40], [-560, -420], [300, -420], [-120, -422], [520, -60]]) if (clearAt(x, z, 2.4)) kiosks.push({ x, z, a: rnd() * 6, k: 0, color: 0 });
  for (let i = 0; i < 40; i++) {
    const w = rnd() < 0.5;
    const x = w ? -240 + rnd() * 450 : -460 + rnd() * 920, z = w ? GARDEN.z0 + 4 + rnd() * 2 : GARDEN.avenue[0] + 5 + rnd() * 10;
    if (clearAt(x, z, 1.2)) carts.push({ x, z, a: rnd() * 6, k: 0, color: 0 });
  }
  for (const x of [-180, -110, -40, 40, 110, 175]) for (const z of [GARDEN.z0 + 3, GARDEN.z1 - 3]) for (const s of [-1, 1]) urns.push({ x: x + s * 4.5, z, a: 0, k: 0, color: 0 });
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; urns.push({ x: GARDEN.fountain[0] + Math.cos(a) * 20, z: GARDEN.fountain[1] + Math.sin(a) * 20, a, k: 0, color: 0 }); }
  const stripes = ["#c8553d", "#2f6d5a", "#2f4f8a"];
  stripes.forEach((st, i) => group.add(instanced(kioskGeo(st), propMat, kiosks.filter((_, j) => j % 3 === i), { cast: true, tile: 300, far: 500 })));
  group.add(instanced(cartGeo(), propMat, carts, { cast: true }));
  group.add(instanced(urnPlanter(), propMat, urns.filter((u) => clearAt(u.x, u.z, 0.6)), { cast: true }));
  // flower beds: long low mounds in the lawns either side of the walks
  const beds: Inst[] = [];
  for (const x of [-145, -75, 75, 142]) for (const z of [GARDEN.z0 + 17, GARDEN.z0 + 51, GARDEN.z1 - 17, GARDEN.z1 - 51]) for (const dx of [-12, 12]) beds.push({ x: x + dx, z, a: 0, k: 0, color: 0 });
  const bedGeo = new THREE.CylinderGeometry(1, 1.08, 0.4, 20).scale(7, 1, 2.6).translate(0, 0.2, 0);
  group.add(instanced(bedGeo, bedMaterial(), beds.filter((b) => clearAt(b.x, b.z, 3))));
  // flags + bunting
  const { poles, flags } = flagPoles();
  group.add(instanced(new THREE.CylinderGeometry(0.08, 0.14, 9, 5).translate(0, 4.5, 0), finish({ color: "#a8402e", grain: 0.03, flood: 0.6 }), poles, { tile: 200, far: 700 }));
  group.add(instanced(new THREE.PlaneGeometry(3.4, 2.1, 8, 1).translate(1.7, 0, 0), flagMaterial(), flags, { tile: 200, far: 700 }));
  const pen = new THREE.BufferGeometry();
  pen.setAttribute("position", new THREE.Float32BufferAttribute([-0.24, 0, 0, 0.24, 0, 0, 0, -0.42, 0], 3)); pen.computeVertexNormals();
  group.add(instanced(pen, pennantMaterial(), bunting(), { tile: 150, far: 320 }));
  // signs on posts: by the landmarks, the kiosks, the train stop
  const atlas = signAtlas();
  const signMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.7, side: THREE.DoubleSide });
  const postMat = finish({ color: "#2f4a3a", grain: 0.03, flood: 0.4 });
  const sb = new Builder();
  const signAt = (i: number, x: number, z: number, ry: number, w = 3.2) => {
    if (!clearAt(x, z, 0.5)) return;
    sb.cyl(postMat, x - Math.cos(ry) * w * 0.45, 0, z + Math.sin(ry) * w * 0.45, 0.06, 0.07, 2.6, 5);
    sb.cyl(postMat, x + Math.cos(ry) * w * 0.45, 0, z - Math.sin(ry) * w * 0.45, 0.06, 0.07, 2.6, 5);
    sb.add(signMat, signGeo(i, w), x, 2.3, z, ry);
  };
  signAt(0, 14, GARDEN.z1 - 10, 0); signAt(1, -14, GARDEN.avenue[1] + 10, 0); signAt(4, 14, GARDEN.z0 + 6, 0);
  signAt(3, -60, GARDEN.avenue[0] + 16, 0); signAt(3, 60, GARDEN.avenue[0] + 16, 0);
  signAt(5, CX, CZ + CR * 0.8, 0); signAt(2, -470, -60, Math.PI / 2); signAt(9, -400, GARDEN.avenue[0] + 16, 0); signAt(10, 300, GARDEN.avenue[0] + 16, 0);
  kiosks.forEach((k, i) => signAt([6, 7, 8, 11][i % 4], k.x + Math.cos(k.a) * 3.2, k.z + Math.sin(k.a) * 3.2, -k.a + Math.PI / 2, 2.4));
  for (const m of sb.meshes({ cast: false })) group.add(m);
  // the court of the universe: colonnade, star figures, the two sun fountains
  // the fadgl auto train: one parked by the palace of machinery, one running the avenue of palms
  const tg = trainGeo();
  const parked = new THREE.Mesh(tg, propMat); parked.position.set(440, 0, -120); parked.rotation.y = 0.2; parked.castShadow = true;
  const train = new THREE.Mesh(tg, propMat); train.castShadow = true;
  group.add(parked, train);
  tagEra(group, "1915");
  group.add(getCourt());
  SHADOW_DIRTY.v = true;
  STATS.crowd = standing.length + seated.length + walkers.length;
  STATS.props = benches.length + kiosks.length + carts.length + urns.length + beds.length + poles.length;
  return (built = { group, walkMat: wm, train });
}

// the train runs the avenue, pausing at each end (the trailers were built to turn in a small space)
function trainTick(o: THREE.Object3D, t: number) {
  const z = GARDEN.avenue[0] + 18, L = 820, v = 4.2;
  const period = (L / v) * 2 + 20, u = t % period;
  const go = L / v;
  let x: number, dir: number;
  if (u < go) { x = -L / 2 + u * v; dir = 1; } else if (u < go + 10) { x = L / 2; dir = 1; } else if (u < go * 2 + 10) { x = L / 2 - (u - go - 10) * v; dir = -1; } else { x = -L / 2; dir = -1; }
  o.position.set(x, 0, z);
  o.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
}

export default function Expo() {
  // placement needs the collision grid (so nobody stands inside a palace): build once the grids exist
  const [ready, setReady] = useState(gridsBuilt);
  useEffect(() => (ready ? undefined : onGridsBuilt(() => setReady(true))), [ready]);
  const parts = useMemo(() => (ready ? build() : null), [ready]);
  useFrame(() => { if (parts) trainTick(parts.train, U.uTime.value); });
  return parts ? <primitive object={parts.group} /> : null;
}
