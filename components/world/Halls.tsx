"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tagEra } from "@/lib/era";
import { Builder } from "@/lib/builder";
import { finish, U } from "@/lib/materials";
import { addRoof, registerSolid } from "@/lib/solid";
import { SHADOW_DIRTY } from "@/lib/perf";
import { STATS } from "@/lib/stats";
import { SPOT3 } from "@/lib/spots3";
import { child, instanced, man, merge, MEN, peopleMaterial, T, vc, woman, WOMEN, KIDS, type Inst } from "./Expo";

// the palace of transportation, open: you walk in through its portals. macomber (1915): "the ford motor car
// company maintains a factory exhibit in which a continuous stream of fords is assembled and driven away",
// "one third of the floor space is filled with steam and electric locomotives and modern cars", "the first
// central pacific locomotive stands beside a mallet articulated engine", "two aeroplanes are the only
// representation in the palace". the line here runs faster than the real one (one every ten minutes, or one
// an hour by the blue book) so you see a car finished while you watch
const FT = 0.3048;
const TP = SPOT3.transportation;
const X0 = TP.x - TP.w / 2 + 1.8, X1 = TP.x + TP.w / 2 - 1.8, Z0 = TP.z - TP.d / 2 + 1.8, Z1 = TP.z + TP.d / 2 - 1.8;
const CEIL = 70 * FT - 2.0;
let seed = 1915;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <V,>(a: V[]) => a[Math.floor(rnd() * a.length)];

// the ford line: chassis drop out of a chute at XS, crawl to XE gaining wheels, body and top, then the finished
// car drives off round a bend and through the door of the shipping room
const XS = TP.x - 46, XE = XS + 56, ZL = Z1 - 28, R = 6, CYCLE = 150, NCARS = 13;
const LOFF = 4 + R * Math.PI / 2 + 14;
const ROOM = { x0: XE + 4 + R - 5, x1: XE + 4 + R + 5, z0: ZL + R + 2, z1: Z1 };

// ---------- the model t: ~1,300 tris, four build stages in aPart (0 chassis, 1 wheels, 2 body, 3 top)
function modelT() {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, hex: string, stage: number, mask = 0) => {
    const q = vc(g, hex, mask);
    q.setAttribute("aPart", new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(stage), 1));
    parts.push(q);
  };
  const BLACK = "#121212", BRASS = "#b48a3c", TIRE = "#1b1a18", WOOD = "#6a4a2c", LEATHER = "#2a1d16";
  // stage 0: frame, axles, engine + radiator
  for (const s of [-1, 1]) add(T(new THREE.BoxGeometry(0.07, 0.12, 3.1), s * 0.38, 0.52, 0.05), BLACK, 0);
  for (const z of [-1.2, 1.32]) add(T(new THREE.CylinderGeometry(0.04, 0.04, 1.42, 6), 0, 0.38, z, 0, 0, Math.PI / 2), BLACK, 0);
  add(T(new THREE.BoxGeometry(0.5, 0.42, 0.7), 0, 0.72, 1.0), "#2a2a2c", 0);
  add(T(new THREE.BoxGeometry(0.62, 0.66, 0.1), 0, 0.92, 1.42), BRASS, 0);
  add(T(new THREE.BoxGeometry(0.5, 0.54, 0.02), 0, 0.92, 1.475), "#3a3226", 0);
  // stage 1: wooden-spoke wheels on black tires
  for (const [x, z] of [[-0.7, -1.2], [0.7, -1.2], [-0.7, 1.32], [0.7, 1.32]]) {
    add(T(new THREE.TorusGeometry(0.33, 0.055, 6, 14), x, 0.38, z, 0, Math.PI / 2, 0), TIRE, 1);
    add(T(new THREE.CylinderGeometry(0.29, 0.29, 0.05, 12), x, 0.38, z, 0, 0, Math.PI / 2), WOOD, 1);
    add(T(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8), x, 0.38, z, 0, 0, Math.PI / 2), BRASS, 1);
  }
  // stage 2: hood, cowl, the tub with its seats, fenders + running boards (aMask: body paint)
  add(T(new THREE.BoxGeometry(0.62, 0.38, 0.76), 0, 1.05, 1.0), BLACK, 2, 1);
  add(T(new THREE.CylinderGeometry(0.34, 0.4, 0.62, 8, 1, false, 0, Math.PI), 0, 1.1, 0.5, Math.PI / 2, 0, Math.PI / 2), BLACK, 2, 1);
  add(T(new THREE.BoxGeometry(1.24, 0.5, 2.0), 0, 0.98, -0.5), BLACK, 2, 1);
  for (const z of [0.05, -1.0]) add(T(new THREE.BoxGeometry(1.12, 0.32, 0.5), 0, 1.32, z), LEATHER, 2);
  for (const s of [-1, 1]) {
    add(T(new THREE.BoxGeometry(0.26, 0.03, 1.8), s * 0.74, 0.62, 0.05), BLACK, 2);
    for (const z of [-1.2, 1.32]) add(T(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 10, 1, true, -Math.PI / 2, Math.PI), s * 0.72, 0.4, z, 0, 0, Math.PI / 2), BLACK, 2, 1);
  }
  add(T(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), -0.32, 1.45, 1.47, Math.PI / 2, 0, 0), BRASS, 2); // lamps
  add(T(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), 0.32, 1.45, 1.47, Math.PI / 2, 0, 0), BRASS, 2);
  // stage 3: windshield, steering wheel, the folding top on its bows
  add(T(new THREE.BoxGeometry(1.1, 0.46, 0.04), 0, 1.56, 0.42), "#a9b4b6", 3);
  add(T(new THREE.BoxGeometry(1.14, 0.05, 0.06), 0, 1.8, 0.42), BRASS, 3);
  add(T(new THREE.TorusGeometry(0.17, 0.02, 4, 12), -0.3, 1.42, 0.28, -1.1, 0, 0), BLACK, 3);
  for (const s of [-1, 1]) for (const z of [-1.45, -0.2]) add(T(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 4), s * 0.58, 1.6, z), BLACK, 3);
  add(T(new THREE.BoxGeometry(1.24, 0.05, 1.6), 0, 2.04, -0.75), "#1c1b1a", 3);
  add(T(new THREE.BoxGeometry(1.24, 0.5, 0.05), 0, 1.8, -1.55), "#1c1b1a", 3);
  return mergeGeometries(parts)!;
}

// one material for the line cars: they drive themselves in the vertex shader (no per-frame cpu work)
function carMaterial(line: boolean) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float aMask; attribute float aPart; uniform float uTime;
        ${line ? "attribute float aCar;" : ""}`)
      .replace("#include <color_vertex>", `vColor = vec4(1.0); vColor.rgb *= color.rgb;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aMask);
        #endif`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        ${line ? `{
          float s = fract(aCar + uTime / ${CYCLE.toFixed(1)});
          vec2 p; float y = 0.0, ang = 0.0, stage = 4.0;
          if (s < 0.05) { float k = s / 0.05; k = k * k * (3.0 - 2.0 * k); p = vec2(${XS.toFixed(2)}, ${ZL.toFixed(2)}); y = mix(7.4, 0.0, k); stage = 0.0; }
          else if (s < 0.85) { float k = (s - 0.05) / 0.8; p = vec2(mix(${XS.toFixed(2)}, ${XE.toFixed(2)}, k), ${ZL.toFixed(2)}); stage = k * 4.0; }
          else {
            float k = (s - 0.85) / 0.15, d = ${LOFF.toFixed(3)} * (0.55 * k + 0.45 * k * k);
            if (d < 4.0) p = vec2(${XE.toFixed(2)} + d, ${ZL.toFixed(2)});
            else if (d < ${(4 + R * Math.PI / 2).toFixed(3)}) { float a = (d - 4.0) / ${R.toFixed(1)}; p = vec2(${(XE + 4).toFixed(2)} + ${R.toFixed(1)} * sin(a), ${ZL.toFixed(2)} + ${R.toFixed(1)} * (1.0 - cos(a))); ang = a; }
            else { p = vec2(${(XE + 4 + R).toFixed(2)}, ${(ZL + R).toFixed(2)} + d - ${(4 + R * Math.PI / 2).toFixed(3)}); ang = 1.5707963; }
          }
          float vis = (aPart <= stage + 0.001 && s < 0.996) ? 1.0 : 0.0;
          float th = 1.5707963 - ang, c = cos(th), sn = sin(th);
          transformed *= vis;
          transformed = vec3(transformed.x * c + transformed.z * sn, transformed.y + y, -transformed.x * sn + transformed.z * c);
          transformed.xz += p;
          objectNormal = vec3(objectNormal.x * c + objectNormal.z * sn, objectNormal.y, -objectNormal.x * sn + objectNormal.z * c);
        }` : ""}`);
  };
  m.customProgramCacheKey = () => (line ? "jcCarLine" : "jcCar");
  return m;
}

// ---------- locomotives, vertex colored and merged (they block you, like the real ones would)
function wheels(p: THREE.BufferGeometry[], zs: number[], r: number, gauge: number, hex: string) {
  for (const z of zs) for (const s of [-1, 1]) p.push(T(vc(new THREE.CylinderGeometry(r, r, 0.14, 14), hex), s * gauge / 2, r, z, 0, 0, Math.PI / 2));
}
// the first central pacific engine: an 1860s american type, balloon stack, brass and color (4-4-0)
function earlyLoco() {
  const p: THREE.BufferGeometry[] = [];
  wheels(p, [-2.2, -0.6], 0.78, 1.5, "#8a2a22");
  wheels(p, [2.0, 3.0], 0.42, 1.5, "#8a2a22");
  p.push(vc(T(new THREE.BoxGeometry(1.2, 0.3, 7.2), 0, 1.0, 0.4), "#2a2622"));
  p.push(vc(T(new THREE.CylinderGeometry(0.66, 0.66, 4.6, 14), 0, 2.0, 0.9, Math.PI / 2, 0, 0), "#2f4a3a"));
  for (const z of [-0.6, 0.6, 1.8, 2.8]) p.push(vc(T(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 14), 0, 2.0, z, Math.PI / 2, 0, 0), "#b48a3c"));
  p.push(vc(T(new THREE.CylinderGeometry(0.62, 0.62, 0.9, 14), 0, 2.0, 3.6, Math.PI / 2, 0, 0), "#26262a")); // smokebox
  p.push(vc(T(new THREE.CylinderGeometry(0.18, 0.2, 1.1, 10), 0, 3.1, 3.5), "#26262a"));
  p.push(vc(T(new THREE.CylinderGeometry(0.62, 0.2, 1.0, 12), 0, 4.1, 3.5), "#26262a")); // balloon stack
  p.push(vc(T(new THREE.CylinderGeometry(0.26, 0.3, 0.6, 10), 0, 2.85, 1.6), "#b48a3c")); // dome
  p.push(vc(T(new THREE.SphereGeometry(0.16, 8, 6), 0, 2.85, 0.6), "#b48a3c")); // bell
  p.push(vc(T(new THREE.BoxGeometry(0.6, 0.6, 0.6), 0, 2.95, 3.95), "#7a4a2a")); // headlamp
  p.push(vc(T(new THREE.ConeGeometry(0.9, 1.2, 4, 1), 0, 0.7, 4.3, Math.PI / 2, Math.PI / 4, 0), "#8a2a22")); // cowcatcher
  p.push(vc(T(new THREE.BoxGeometry(2.0, 2.0, 1.9), 0, 2.4, -2.1), "#7a4a2a")); // wooden cab
  p.push(vc(T(new THREE.BoxGeometry(2.3, 0.2, 2.3), 0, 3.5, -2.1), "#2a2622"));
  for (const s of [-1, 1]) p.push(vc(T(new THREE.BoxGeometry(0.04, 0.6, 1.0), s * 1.01, 2.8, -2.1), "#c8b98a")); // cab windows
  // tender
  wheels(p, [-5.4, -4.5, -7.2, -8.1], 0.4, 1.5, "#8a2a22");
  p.push(vc(T(new THREE.BoxGeometry(2.1, 1.3, 4.0), 0, 1.5, -6.3), "#2f4a3a"));
  p.push(vc(T(new THREE.BoxGeometry(1.9, 0.5, 2.6), 0, 2.4, -6.6), "#5a3d22")); // cordwood
  return merge(p);
}
// a mallet articulated: two engines under one long boiler (2-8-8-2), black, huge next to the old one
function mallet() {
  const p: THREE.BufferGeometry[] = [];
  const BL = "#17171a";
  wheels(p, [-6.0, -4.5, -3.0, -1.5], 0.8, 1.6, "#2a2a2c");
  wheels(p, [1.6, 3.1, 4.6, 6.1], 0.8, 1.6, "#2a2a2c");
  wheels(p, [8.2, -7.8], 0.45, 1.6, "#2a2a2c");
  for (const z of [-3.75, 3.85]) for (const s of [-1, 1]) p.push(vc(T(new THREE.BoxGeometry(0.1, 0.16, 4.8), s * 0.9, 0.8, z), "#9a9a9a")); // side rods
  p.push(vc(T(new THREE.BoxGeometry(1.8, 0.5, 17), 0, 1.3, 0.2), BL));
  p.push(vc(T(new THREE.CylinderGeometry(1.25, 1.25, 15, 18), 0, 3.25, 0.8, Math.PI / 2, 0, 0), BL));
  p.push(vc(T(new THREE.CylinderGeometry(1.2, 1.2, 1.6, 18), 0, 3.25, 9.0, Math.PI / 2, 0, 0), "#3a3a3e"));
  p.push(vc(T(new THREE.CylinderGeometry(0.42, 0.46, 1.1, 12), 0, 4.9, 8.6), BL));
  for (const z of [2.0, 4.6]) p.push(vc(T(new THREE.CylinderGeometry(0.5, 0.6, 0.8, 12), 0, 4.75, z), BL));
  p.push(vc(T(new THREE.BoxGeometry(0.5, 0.5, 0.5), 0, 4.5, 9.7), "#d8c890")); // headlight
  for (const s of [-1, 1]) for (const z of [-0.2, 7.8]) p.push(vc(T(new THREE.CylinderGeometry(0.42, 0.42, 1.4, 12), s * 1.05, 1.2, z, Math.PI / 2, 0, 0), BL)); // cylinders
  p.push(vc(T(new THREE.BoxGeometry(3.0, 2.8, 3.0), 0, 3.4, -8.0), BL)); // cab
  p.push(vc(T(new THREE.BoxGeometry(3.3, 0.25, 3.4), 0, 4.9, -8.0), "#222226"));
  for (const s of [-1, 1]) p.push(vc(T(new THREE.BoxGeometry(0.04, 0.9, 1.4), s * 1.51, 4.0, -8.0), "#c8b98a"));
  wheels(p, [-11.2, -12.4, -15.0, -16.2], 0.45, 1.6, "#2a2a2c");
  p.push(vc(T(new THREE.BoxGeometry(3.0, 2.6, 7.2), 0, 2.4, -13.7), BL)); // tender
  p.push(vc(T(new THREE.BoxGeometry(2.9, 0.06, 0.12), 0, 2.9, -10.12), "#e0d8c0")); // white lining
  return merge(p);
}
// an electric locomotive: steel box cab on two trucks, a pantograph up top
function electric() {
  const p: THREE.BufferGeometry[] = [];
  const OL = "#3b4235";
  wheels(p, [-4.2, -2.8, 2.8, 4.2], 0.55, 1.5, "#2a2a2c");
  for (const z of [-3.5, 3.5]) p.push(vc(T(new THREE.BoxGeometry(2.0, 0.6, 3.0), 0, 0.85, z), "#222224"));
  p.push(vc(T(new THREE.BoxGeometry(3.0, 3.0, 11.0), 0, 2.85, 0), OL));
  p.push(vc(T(new THREE.BoxGeometry(3.08, 0.6, 10.4), 0, 3.4, 0), "#1c2420")); // window band
  for (const z of [-5.52, 5.52]) p.push(vc(T(new THREE.BoxGeometry(2.0, 0.8, 0.06), 0, 3.4, z), "#c8c4a8"));
  p.push(vc(T(new THREE.BoxGeometry(3.1, 0.2, 11.2), 0, 4.4, 0), "#2a2e28"));
  for (const z of [-2, 2]) {
    p.push(vc(T(new THREE.BoxGeometry(1.2, 0.15, 0.15), 0, 4.6, z), "#4a4a4a"));
    p.push(vc(T(new THREE.BoxGeometry(0.06, 1.3, 0.06), 0, 5.2, z, 0.5, 0, 0), "#4a4a4a"));
  }
  p.push(vc(T(new THREE.BoxGeometry(1.6, 0.06, 0.4), 0, 5.8, 0), "#4a4a4a"));
  return merge(p);
}
// a modern steel pullman (one of the "modern cars")
function pullman() {
  const p: THREE.BufferGeometry[] = [];
  wheels(p, [-8.6, -7.4, 7.4, 8.6], 0.45, 1.5, "#2a2a2c");
  p.push(vc(T(new THREE.BoxGeometry(2.9, 2.6, 21), 0, 2.5, 0), "#2b3b2b"));
  p.push(vc(T(new THREE.BoxGeometry(2.96, 0.7, 19), 0, 2.9, 0), "#d9c79a")); // window band (lit inside)
  for (let k = -9; k <= 9; k += 1.2) p.push(vc(T(new THREE.BoxGeometry(3.0, 0.72, 0.18), 0, 2.9, k), "#2b3b2b"));
  p.push(vc(T(new THREE.BoxGeometry(2.4, 0.5, 20), 0, 4.0, 0), "#222622")); // clerestory
  p.push(vc(T(new THREE.BoxGeometry(3.0, 0.15, 21.2), 0, 3.82, 0), "#1c1f1c"));
  return merge(p);
}
// biplane, canvas and spruce, hung from the trusses
function biplane() {
  const p: THREE.BufferGeometry[] = [];
  const CANVAS = "#d9cfb2", WOOD = "#7a5634";
  for (const y of [0, 1.6]) p.push(vc(T(new THREE.BoxGeometry(11, 0.07, 1.6), 0, y, 0), CANVAS));
  for (const x of [-4.6, -2.4, 2.4, 4.6]) for (const z of [-0.6, 0.6]) p.push(vc(T(new THREE.BoxGeometry(0.05, 1.6, 0.05), x, 0.8, z), WOOD));
  p.push(vc(T(new THREE.BoxGeometry(0.8, 0.8, 7.5), 0, 0.5, -2.6), CANVAS));
  p.push(vc(T(new THREE.BoxGeometry(3.4, 0.05, 1.0), 0, 0.6, -6.0), CANVAS));
  p.push(vc(T(new THREE.BoxGeometry(0.05, 1.1, 0.9), 0, 1.1, -6.1), CANVAS));
  p.push(vc(T(new THREE.BoxGeometry(2.6, 0.12, 0.2), 0, 0.5, 1.25), WOOD)); // propeller
  p.push(vc(T(new THREE.BoxGeometry(0.7, 0.6, 0.9), 0, 0.5, 0.75), "#3a3a3c")); // engine
  return merge(p);
}

// ---------- period signs for the hall
const HALL_SIGNS = ["FORD MOTOR COMPANY", "ASSEMBLING PLANT", "CENTRAL PACIFIC · THE FIRST LOCOMOTIVE", "MALLET ARTICULATED ENGINE", "ELECTRIC LOCOMOTIVE", "PALACE OF TRANSPORTATION"];
function signTex() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512;
  const g = c.getContext("2d")!;
  HALL_SIGNS.forEach((t, i) => {
    const y = i * 84;
    g.fillStyle = i < 2 ? "#1f2c45" : "#2f3a2e"; g.fillRect(0, y, 1024, 84);
    g.strokeStyle = "#d8b46a"; g.lineWidth = 6; g.strokeRect(8, y + 8, 1008, 68);
    g.fillStyle = "#f2e6c8"; g.font = `600 44px "Iowan Old Style", "Palatino Linotype", Georgia, serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(t.split("").join(String.fromCharCode(8202)), 512, y + 44, 960);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return t;
}
// two-sided, both faces read the right way round
function signPlane(i: number, w: number) {
  const g = new THREE.PlaneGeometry(w, w / 12.2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const v0 = (i * 84) / 512, v1 = ((i + 1) * 84) / 512;
  for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) > 0.5 ? v0 : v1);
  return mergeGeometries([g.clone().translate(0, 0, 0.01), g.clone().rotateY(Math.PI).translate(0, 0, -0.01)])!;
}

// skylights by day, arc lamps by night (set per frame from the time of day)
export const sky = new THREE.MeshStandardMaterial({ color: "#000000", emissive: "#fff4dc", emissiveIntensity: 1.2, roughness: 1 });
const lamp = new THREE.MeshStandardMaterial({ color: "#2a2620", emissive: "#ffd9a0", emissiveIntensity: 0.4, roughness: 0.5 });
sky.userData.jcSolo = lamp.userData.jcSolo = true;

function placeRect(list: Inst[], n: number, x0: number, z0: number, x1: number, z1: number, face?: (x: number, z: number) => number, kinds = [0, 1, 2]) {
  for (let i = 0; i < n; i++) {
    const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
    const k = kinds.includes(2) && rnd() < 0.08 ? 2 : rnd() < 0.5 ? 1 : 0;
    const col = k === 2 ? pick(KIDS) : pick(k === 1 ? WOMEN : MEN);
    list.push({ x, z, a: face ? face(x, z) + (rnd() - 0.5) * 0.6 : rnd() * 6.28, k, color: new THREE.Color(col).getHex() });
  }
}

let built: { group: THREE.Group; solid: THREE.Group } | null = null;
function build() {
  if (built) return built;
  seed = 1915;
  const group = new THREE.Group(), solid = new THREE.Group();
  const hb = new Builder(), sb = new Builder();
  const floorM = finish({ color: "#8f6e4c", grain: 0.06, grainScale: 0.3, roughness: 0.7 });
  const plaster = finish({ color: "#d8ccb0", grain: 0.04, flood: 0.2 });
  const timber = finish({ color: "#5e4632", grain: 0.05 });
  const steel = finish({ color: "#3a3a3c", roughness: 0.5, metalness: 0.4, grain: 0.03 });
  const rail = finish({ color: "#6e6a64", roughness: 0.35, metalness: 0.6, grain: 0.02 });
  const tie = finish({ color: "#4a3a2c", grain: 0.08 });
  const plat = finish({ color: "#7a6450", grain: 0.05 });
  const cream = finish({ color: "#e6dcc4", grain: 0.04 });
  // floor, ceiling, skylights, trusses, posts
  hb.box(floorM, TP.x, 0, TP.z, X1 - X0, 0.04, Z1 - Z0);
  // the ceiling casts: without it the low sun would light the hall as if it had no roof
  const lid = new Builder();
  lid.box(plaster, TP.x, CEIL, TP.z, X1 - X0 + 2, 0.3, Z1 - Z0 + 2);
  for (let z = Z0 + 14; z < Z1 - 8; z += 20) hb.box(sky, TP.x, CEIL - 0.05, z, X1 - X0 - 16, 0.06, 6);
  for (let x = X0 + 6; x < X1; x += 12) {
    hb.box(timber, x, CEIL - 1.6, TP.z, 0.5, 0.4, Z1 - Z0);
    hb.box(timber, x, CEIL - 0.25, TP.z, 0.4, 0.3, Z1 - Z0);
    for (let z = Z0 + 4; z < Z1; z += 8) hb.box(timber, x, CEIL - 1.4, z, 0.3, 1.2, 0.3);
  }
  const posts: [number, number][] = [];
  for (let x = X0 + 18; x < X1 - 10; x += 24) for (const z of [TP.z + 2, TP.z + 26]) posts.push([x, z]);
  for (const [x, z] of posts) { sb.box(timber, x, 0, z, 0.7, CEIL - 1.6, 0.7); sb.box(cream, x, 0, z, 0.9, 1.0, 0.9); }
  // arc lamps hanging between the trusses
  for (let x = X0 + 12; x < X1 - 4; x += 24) for (let z = Z0 + 10; z < Z1 - 4; z += 20) {
    hb.cyl(steel, x, 13.2, z, 0.02, 0.02, CEIL - 13.6, 4);
    hb.add(lamp, new THREE.SphereGeometry(0.55, 12, 8), x, 12.8, z);
  }
  // --- ford line: conveyor, rails, chute, overhead beam, the shipping room
  hb.box(steel, (XS + XE) / 2, 0, ZL, XE - XS + 6, 0.22, 1.1);
  for (const s of [-1, 1]) hb.box(rail, (XS + XE) / 2, 0.22, ZL + s * 0.7, XE - XS + 6, 0.06, 0.08);
  for (const x of [XS - 2, XS + 2]) for (const s of [-1, 1]) sb.box(steel, x, 0, ZL + s * 1.5, 0.25, 6, 0.25);
  sb.box(steel, XS, 6, ZL, 4.6, 4.2, 3.4); // the chute the chassis come down from
  for (let x = XS; x <= XE; x += 7) hb.box(steel, x, 0, ZL - 4.1, 0.08, 1.05, 0.08); // spectator rail posts
  hb.box(steel, (XS + XE) / 2, 1.0, ZL - 4.1, XE - XS, 0.06, 0.06);
  hb.box(steel, (XS + XE) / 2, 7.5, ZL, XE - XS + 4, 0.35, 0.35); // overhead beam
  for (let x = XS + 7; x < XE; x += 7) hb.cyl(steel, x, 2.9, ZL + 0.9, 0.015, 0.015, 4.6, 3); // hoist chains
  sb.box(plaster, ROOM.x0, 0, (ROOM.z0 + ROOM.z1) / 2, 0.3, 5, ROOM.z1 - ROOM.z0);
  sb.box(plaster, ROOM.x1, 0, (ROOM.z0 + ROOM.z1) / 2, 0.3, 5, ROOM.z1 - ROOM.z0);
  const doorX = XE + 4 + R;
  sb.box(plaster, (ROOM.x0 + doorX - 2.4) / 2, 0, ROOM.z0, doorX - 2.4 - ROOM.x0, 5, 0.3);
  sb.box(plaster, (ROOM.x1 + doorX + 2.4) / 2, 0, ROOM.z0, ROOM.x1 - doorX - 2.4, 5, 0.3);
  hb.box(plaster, doorX, 3.4, ROOM.z0, 4.8, 1.6, 0.3);
  hb.box(plaster, (ROOM.x0 + ROOM.x1) / 2, 5, (ROOM.z0 + ROOM.z1) / 2, ROOM.x1 - ROOM.x0 + 0.3, 0.2, ROOM.z1 - ROOM.z0);
  hb.box(finish({ color: "#0e0c0a", roughness: 1 }), doorX, 0.05, ROOM.z0 + 0.4, 4.6, 3.35, 0.05);
  // --- the railway section: two tracks on ballast, platforms between
  const TA = TP.z - 30, TB = TP.z - 52;
  for (const tz of [TA, TB]) {
    hb.box(plat, TP.x - 2, 0, tz, 160, 0.12, 3.4);
    for (const s of [-1, 1]) hb.box(rail, TP.x - 2, 0.12, tz + s * 0.75, 160, 0.12, 0.08);
    for (let x = TP.x - 80; x < TP.x + 78; x += 0.9) hb.box(tie, x, 0.1, tz, 0.22, 0.04, 2.4);
  }
  hb.box(cream, TP.x - 2, 0, (TA + TB) / 2, 150, 0.25, 8); // the visitors' platform between the tracks
  // signs, hung or on posts
  const st = signTex();
  const signM = new THREE.MeshStandardMaterial({ map: st, roughness: 0.7 });
  hb.add(signM, signPlane(0, 18), (XS + XE) / 2, 10.5, ZL - 0.2);
  hb.add(signM, signPlane(1, 12), (XS + XE) / 2, 9.0, ZL - 0.2);
  for (const x of [(XS + XE) / 2 - 6, (XS + XE) / 2 + 6]) hb.cyl(steel, x, 11.2, ZL - 0.2, 0.015, 0.015, CEIL - 11.4, 3);
  const postSign = (i: number, x: number, z: number, w: number) => {
    hb.cyl(steel, x - w * 0.45, 0, z, 0.05, 0.05, 2.4, 5); hb.cyl(steel, x + w * 0.45, 0, z, 0.05, 0.05, 2.4, 5);
    hb.add(signM, signPlane(i, w), x, 2.2, z);
  };
  postSign(2, TP.x - 55, (TA + TB) / 2 - 3.2, 5); postSign(3, TP.x - 40, (TA + TB) / 2 + 3.2, 5); postSign(4, TP.x + 20, (TA + TB) / 2 - 3.2, 4.4);
  hb.add(signM, signPlane(5, 22), TP.x, 15.5, Z0 + 0.4);
  // locomotives + the pullman (merged, solid)
  const place = (g: THREE.BufferGeometry, x: number, z: number, ry: number) => g.clone().rotateY(ry).translate(x, 0.24, z);
  const rolling = mergeGeometries([place(earlyLoco(), TP.x - 52, TA, Math.PI / 2), place(mallet(), TP.x - 42, TB, Math.PI / 2), place(electric(), TP.x + 22, TA, -Math.PI / 2), place(pullman(), TP.x + 44, TB, Math.PI / 2)])!;
  const rollM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
  const rollMesh = new THREE.Mesh(rolling, rollM); rollMesh.castShadow = true; rollMesh.receiveShadow = true;
  solid.add(rollMesh);
  // two aeroplanes overhead
  const bp = biplane();
  const planes = new THREE.Mesh(mergeGeometries([bp.clone().rotateY(0.6).translate(TP.x + 8, 12.5, TP.z - 6), bp.clone().rotateY(-2.2).translate(TP.x + 46, 11.8, TP.z + 8)])!, rollM);
  planes.userData.noSolid = true; planes.castShadow = true;
  group.add(planes);
  for (const [px, pz] of [[TP.x + 8, TP.z - 6], [TP.x + 46, TP.z + 8]]) for (const s of [-1, 1]) hb.cyl(steel, px + s * 3, 14, pz, 0.01, 0.01, CEIL - 14, 3);
  // --- cars: the line (animated) and finished ones on show (merged, solid)
  const car = modelT();
  const lineGeo = car.clone();
  const lm = new THREE.InstancedMesh(lineGeo, carMaterial(true), NCARS);
  const aCar = new Float32Array(NCARS);
  for (let i = 0; i < NCARS; i++) { aCar[i] = i / NCARS; lm.setMatrixAt(i, new THREE.Matrix4()); lm.setColorAt(i, new THREE.Color("#ffffff")); }
  lineGeo.setAttribute("aCar", new THREE.InstancedBufferAttribute(aCar, 1));
  // no shadow: the depth pass doesn't know the path, it'd draw them at the origin
  lm.frustumCulled = false; lm.userData.noSolid = true; lm.receiveShadow = true;
  group.add(lm);
  // finished fords in rows by the line, and other makers' touring cars on low stands round the south hall
  const shown: THREE.BufferGeometry[] = [];
  const paint = (hex: string) => {
    const g = car.clone(), c = new THREE.Color(hex), col = g.attributes.color as THREE.BufferAttribute, m = g.attributes.aMask as THREE.BufferAttribute;
    for (let i = 0; i < col.count; i++) if (m.getX(i) > 0.5) col.setXYZ(i, c.r, c.g, c.b);
    return g;
  };
  for (let i = 0; i < 9; i++) shown.push(paint("#121212").rotateY(Math.PI).translate(XS + 4 + i * 5.6, 0.02, ZL - 11));
  const MAKES = ["#4a1f1c", "#1f3a2c", "#1f2c45", "#121212", "#5a4a32", "#6a2a22", "#2a3a4a", "#e6dcc4"];
  for (let i = 0; i < 16; i++) {
    const col = i % 2, row = Math.floor(i / 2);
    const x = X0 + 10 + col * 9, z = Z1 - 10 - row * 7.5;
    sb.box(plat, x, 0, z, 4.6, 0.3, 6.0);
    shown.push(paint(MAKES[i % MAKES.length]).rotateY(Math.PI / 2 + (col ? Math.PI : 0)).translate(x, 0.3, z));
  }
  for (let i = 0; i < 10; i++) {
    const x = X1 - 10 - (i % 2) * 9, z = TP.z + 14 + Math.floor(i / 2) * 9;
    sb.box(plat, x, 0, z, 6.0, 0.3, 4.6);
    shown.push(paint(MAKES[(i + 3) % MAKES.length]).rotateY(i % 2 ? 0 : Math.PI).translate(x, 0.3, z));
  }
  const shownMesh = new THREE.Mesh(mergeGeometries(shown)!, carMaterial(false));
  shownMesh.castShadow = true; shownMesh.receiveShadow = true;
  solid.add(shownMesh);
  // --- people: workers at the line stations, a crowd along the rail, visitors round the engines and the hall
  const pm = peopleMaterial(false);
  const workers: Inst[] = [], visitors: Inst[] = [];
  for (let x = XS + 7; x < XE - 2; x += 7) for (const s of [-1, 1]) if (rnd() < 0.85) workers.push({ x: x + (rnd() - 0.5), z: ZL + s * 1.75, a: s > 0 ? Math.PI : 0, k: 0, color: new THREE.Color(pick(["#34466a", "#2c3a55", "#3a3f4a"])).getHex() });
  placeRect(visitors, 90, XS - 2, ZL - 7.6, XE, ZL - 4.6, () => 0);
  placeRect(visitors, 34, XS - 2, ZL - 15, XE + 2, ZL - 13.6, (x, z) => Math.atan2(0, ZL - 11 - z));
  placeRect(visitors, 70, TP.x - 70, (TA + TB) / 2 - 3.6, TP.x + 60, (TA + TB) / 2 + 3.6, (x, z) => (z < (TA + TB) / 2 ? Math.PI : 0));
  placeRect(visitors, 40, X0 + 4, Z1 - 70, X0 + 26, Z1 - 4);
  placeRect(visitors, 30, X1 - 26, TP.z + 8, X1 - 4, TP.z + 56);
  placeRect(visitors, 110, X0 + 30, TP.z - 14, X1 - 30, TP.z + 30);
  placeRect(visitors, 26, TP.x - 30, Z0 + 4, TP.x + 30, Z0 + 20);
  const clear = (p: Inst) => !posts.some(([x, z]) => Math.abs(p.x - x) < 0.9 && Math.abs(p.z - z) < 0.9);
  const vis = visitors.filter(clear);
  const kinds = [man(false, "#e3cf8c"), woman(false, "#f2ede2"), child()];
  group.add(instanced(man(false, "#2a2a30"), pm, workers, { tile: 400, far: 160 }));
  [0, 1, 2].forEach((k) => group.add(instanced(kinds[k], pm, vis.filter((v) => v.k === k), { tile: 400, far: 160 })));
  // finish
  for (const m of hb.meshes({ cast: false, receive: true })) { m.userData.noSolid = true; group.add(m); }
  for (const m of sb.meshes({ cast: true, receive: true })) solid.add(m);
  for (const m of lid.meshes({ cast: true, receive: false })) { m.userData.noSolid = true; group.add(m); }
  group.add(solid);
  tagEra(group, "1915");
  SHADOW_DIRTY.v = true;
  STATS.hall = { people: workers.length + vis.length, cars: NCARS + shown.length };
  return (built = { group, solid });
}

// the hall's lid, for flying: outer roofs, the raised clerestory, the dome over the crossing
const cw = TP.w * 0.5, cd = TP.d * 0.42;
addRoof("1915", TP.x - 12, TP.z - 12, TP.x + 12, TP.z + 12, CEIL, 49);
addRoof("1915", TP.x - cw / 2, TP.z - cd / 2, TP.x + cw / 2, TP.z + cd / 2, CEIL, 35);
addRoof("1915", TP.x - TP.w / 2, TP.z - TP.d / 2, TP.x + TP.w / 2, TP.z + TP.d / 2, CEIL, 27);
registerSolid("1915", () => build().solid);

export default function Halls() {
  const parts = useMemo(() => build(), []);
  useFrame(({ camera }) => {
    // the inside only shows through the portals: from up high or far off it's just draw calls
    const c = camera.position, dx = Math.max(0, Math.abs(c.x - TP.x) - TP.w / 2), dz = Math.max(0, Math.abs(c.z - TP.z) - TP.d / 2);
    build().group.visible = c.y < CEIL + 6 && Math.hypot(dx, dz) < 160;
    const n = U.uFlood.value;
    sky.emissiveIntensity = 1.25 * (1 - n) + 0.05;
    lamp.emissiveIntensity = 0.5 + n * 3.0;
  });
  return <primitive object={parts.group} />;
}
