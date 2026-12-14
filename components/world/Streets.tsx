"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { finish, U } from "@/lib/materials";
import { tagEra } from "@/lib/era";
import { streetProps } from "@/lib/streets";
import { addSolidCircles } from "@/lib/solid";
import { STATS } from "@/lib/stats";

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
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.7, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 4 });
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
    parts.push(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12).rotateX(Math.PI / 2).translate(x, 0.33, z));
  }
  return mergeGeometries(parts);
}
function lampPole() {
  const pole = new THREE.CylinderGeometry(0.07, 0.11, 7.6, 8).translate(0, 3.8, 0);
  const arm = new THREE.CylinderGeometry(0.045, 0.045, 1.9, 6).rotateX(Math.PI / 2 - 0.12).translate(0, 7.65, 0.9);
  const base = new THREE.CylinderGeometry(0.16, 0.18, 0.5, 8).translate(0, 0.25, 0);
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

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, list: { x: number; z: number; a: number }[], y = 0, colors?: number[]) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), T = new THREE.Vector3(), c = new THREE.Color();
  list.forEach((p, i) => {
    M.compose(T.set(p.x, y, p.z), Q.setFromAxisAngle(up, p.a), one); m.setMatrixAt(i, M);
    if (colors) m.setColorAt(i, c.setHex(colors[i]));
  });
  m.computeBoundingSphere(); m.castShadow = true; m.receiveShadow = true; m.userData.noSolid = true;
  return m;
}

// sf street parking: lots of white, silver, grey and black, a few colors
const CAR = [0xf2f2f0, 0xc9cbcd, 0x8d9195, 0x2b2d30, 0x1d2a3f, 0x7a1f22, 0xe9e6dc, 0x4d5a52, 0xb0a48c, 0x9fb3c4];
let streetsGroup: THREE.Group | null = null;
export function getStreets() {
  if (streetsGroup) return streetsGroup;
  const g = new THREE.Group();
  const paint = finish({ color: "#ffffff", roughness: 0.35, metalness: 0.3, grain: 0.02, contact: 0.1 });
  const glass = new THREE.MeshStandardMaterial({ color: "#1b2228", roughness: 0.08, metalness: 0.4 });
  const tyre = new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.9 });
  g.add(instanced(carBody(), paint, cars, 0, cars.map((c) => CAR[c.k % CAR.length])));
  g.add(instanced(carGlass(), glass, cars));
  g.add(instanced(wheels(), tyre, cars));
  const pole = finish({ color: "#4a4d50", roughness: 0.6, metalness: 0.5, grain: 0.03 });
  g.add(instanced(lampPole(), pole, lamps));
  const head = new THREE.BoxGeometry(0.34, 0.16, 0.7).translate(0, 7.62, 1.85);
  const heads = instanced(head, headMaterial(), lamps);
  heads.castShadow = false;
  g.add(heads);
  tagEra(g, "2026");
  STATS.lamps = lamps.length; STATS.cars = cars.length;
  return (streetsGroup = g);
}

export default function Streets() {
  const group = useMemo(() => getStreets(), []);
  return <primitive object={group} />;
}
