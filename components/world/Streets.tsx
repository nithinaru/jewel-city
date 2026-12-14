"use client";
import { useMemo } from "react";
import { backdrop } from "@/lib/layers";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { finish, U } from "@/lib/materials";
import { tagEra } from "@/lib/era";
import { streetProps } from "@/lib/streets";
import { addSolidCircles } from "@/lib/solid";
import { STATS } from "@/lib/stats";
import { chunked } from "@/lib/chunks";

// 2026 street furniture: cobra-head streetlights + parked cars along the real streets (lib/streets.ts)
const { lamps, cars } = streetProps();
addSolidCircles("2026", lamps.map((l) => [l.x, l.z, 0.25] as [number, number, number]), 7);
addSolidCircles("2026", cars.flatMap((c) => {
  const dx = Math.cos(c.a) * 1.3, dz = -Math.sin(c.a) * 1.3;
  return [[c.x + dx, c.z + dz, 0.95], [c.x - dx, c.z - dz, 0.95]] as [number, number, number][];
}), 1.5);

function carBody() {
  const s = new THREE.Shape();
  const P: [number, number][] = [[-2.25, 0.3], [2.25, 0.3], [2.3, 0.68], [1.95, 0.9], [0.95, 0.96], [0.35, 1.42], [-1.2, 1.46], [-1.85, 0.99], [-2.3, 0.88]];
  s.moveTo(P[0][0], P[0][1]); for (const [x, y] of P.slice(1)) s.lineTo(x, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.7, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -0.85);
  return g;
}
function carGlass() {
  const s = new THREE.Shape();
  const P: [number, number][] = [[0.86, 0.99], [0.37, 1.37], [-1.15, 1.4], [-1.76, 1.0]];
  s.moveTo(P[0][0], P[0][1]); for (const [x, y] of P.slice(1)) s.lineTo(x, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.78, bevelEnabled: false });
  g.translate(0, 0, -0.89);
  return g;
}
function wheels() {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[1.45, 0.82], [1.45, -0.82], [-1.45, 0.82], [-1.45, -0.82]]) {
    parts.push(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 7).rotateX(Math.PI / 2).translate(x, 0.33, z));
  }
  return mergeGeometries(parts);
}
// the whole car in one geometry: white body (tinted per car), dark glass + tyres (stay dark under the tint)
const paintV = (g: THREE.BufferGeometry, hex: string) => {
  const q = g.index ? g.toNonIndexed() : g; if (q.attributes.uv) q.deleteAttribute("uv");
  const c = new THREE.Color(hex), n = q.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  q.setAttribute("color", new THREE.Float32BufferAttribute(a, 3)); return q;
};
function carGeo() { return mergeGeometries([paintV(carBody(), "#ffffff"), paintV(carGlass(), "#1a2026"), paintV(wheels(), "#141414")]); }
function lampPole() {
  const pole = new THREE.CylinderGeometry(0.07, 0.11, 7.6, 5, 1, true).translate(0, 3.8, 0);
  const arm = new THREE.CylinderGeometry(0.045, 0.045, 1.9, 4, 1, true).rotateX(Math.PI / 2 - 0.12).translate(0, 7.65, 0.9);
  const base = new THREE.CylinderGeometry(0.16, 0.18, 0.5, 5).translate(0, 0.25, 0);
  return mergeGeometries([pole.toNonIndexed(), arm.toNonIndexed(), base.toNonIndexed()]);
}

// a lamp head: grey housing by day, a warm sodium-ish lens at night (U.uFlood drives every night light)
function headMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: "#5a5c5e", roughness: 0.5, emissive: "#ffd7a0" });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFlood;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uFlood * 6.0 * step(normal.y, -0.2) + uFlood * 0.6;");
  };
  m.customProgramCacheKey = () => "jcLampHead";
  return m;
}

// sf street parking: lots of white, silver, grey and black, a few colors
const CAR = [0xf2f2f0, 0xc9cbcd, 0x8d9195, 0x2b2d30, 0x1d2a3f, 0x7a1f22, 0xe9e6dc, 0x4d5a52, 0xb0a48c, 0x9fb3c4];
let streetsGroup: THREE.Group | null = null;
export function getStreets() {
  if (streetsGroup) return streetsGroup;
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.4, metalness: 0.25 });
  g.add(chunked(carGeo(), paint, cars.map((c) => ({ x: c.x, z: c.z, a: c.a, color: CAR[c.k % CAR.length] })), 120, 260));
  const pole = finish({ color: "#4a4d50", roughness: 0.6, metalness: 0.5, grain: 0.03 });
  const L = lamps.map((l) => ({ x: l.x, z: l.z, a: l.a }));
  g.add(chunked(lampPole(), pole, L, 150, 420));
  g.add(chunked(new THREE.BoxGeometry(0.34, 0.16, 0.7).translate(0, 7.62, 1.85), headMaterial(), L, 150, 420));
  tagEra(g, "2026");
  STATS.lamps = lamps.length; STATS.cars = cars.length;
  return (streetsGroup = backdrop(g));
}

export default function Streets() {
  const group = useMemo(() => getStreets(), []);
  return <primitive object={group} />;
}
