"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tagEra } from "@/lib/era";
import { Builder } from "@/lib/builder";
import { MAT, U, finish } from "@/lib/materials";
import { G } from "@/lib/game";
import { registerSolid } from "@/lib/solid";
import { SPOT3 } from "@/lib/spots3";
import world from "@/lib/world.json";
import { instanced, merge, vc, man, woman, child, peopleMaterial, MEN, WOMEN, KIDS, type Inst } from "./Expo";

// the fair's named sculpture and two of its events, from the guides (facts.json has the quotes):
// the nations of the east and west on the court arches, the column of progress on the marina, the end of the
// trail at the court of palms, the pioneer mother outside the fine arts rotunda, whitney's el dorado in the
// tower colonnade, the liberty bell in the pennsylvania building, sousa's band in the court of abundance, and
// art smith looping over the bay. stylized: massed figures that read right from the ground, not portraits

type V = [number, number, number];
const up = new THREE.Vector3(0, 1, 0);
// a tapered limb from a to b
function seg(a: V, b: V, r0: number, r1 = r0, n = 6) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, n, 1).translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(A.x, A.y, A.z);
  return g;
}
const blob = (c: V, sx: number, sy = sx, sz = sx, n = 8): THREE.BufferGeometry => new THREE.SphereGeometry(1, n, Math.max(4, n - 2)).scale(sx, sy, sz).translate(...c);
const boxAt = (c: V, w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(...c);
function join(parts: THREE.BufferGeometry[]) {
  return mergeGeometries(parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (!["position", "normal", "uv"].includes(k)) n.deleteAttribute(k);
    return n;
  }))!;
}
const moved = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, s = 1) => g.clone().scale(s, s, s).rotateY(ry).translate(x, y, z);

// ---------- figure kit (all face +z, feet at y 0, life size; scale up for the colossal groups)
function horse(down = false) {
  const p = [blob([0, 1.25, 0], 0.36, 0.42, 0.95)];
  for (const sx of [-0.19, 0.19]) { p.push(seg([sx, 1.05, 0.62], [sx, 0, 0.7], 0.08, 0.055)); p.push(seg([sx, 1.05, -0.58], [sx, 0, -0.64], 0.09, 0.055)); }
  if (down) { p.push(seg([0, 1.4, 0.78], [0, 0.95, 1.35], 0.2, 0.12)); p.push(blob([0, 0.7, 1.45], 0.12, 0.3, 0.15)); }
  else { p.push(seg([0, 1.45, 0.75], [0, 2.0, 1.1], 0.2, 0.13)); p.push(blob([0, 2.0, 1.32], 0.12, 0.14, 0.3)); }
  p.push(seg([0, 1.42, -0.9], [0, 0.65, -1.08], 0.07, 0.03));
  return p;
}
function camel() {
  const p = [blob([0, 1.75, 0], 0.4, 0.45, 0.95), blob([0, 2.25, -0.05], 0.3, 0.32, 0.4)];
  for (const sx of [-0.2, 0.2]) { p.push(seg([sx, 1.5, 0.6], [sx, 0, 0.66], 0.08, 0.05)); p.push(seg([sx, 1.5, -0.6], [sx, 0, -0.66], 0.08, 0.05)); }
  p.push(seg([0, 1.8, 0.8], [0, 1.6, 1.35], 0.15, 0.12), seg([0, 1.6, 1.35], [0, 2.45, 1.6], 0.12, 0.1), blob([0, 2.5, 1.8], 0.11, 0.12, 0.26));
  return p;
}
function elephant() {
  const p = [blob([0, 2.0, 0], 0.95, 0.95, 1.45, 10), blob([0, 2.35, 1.45], 0.62, 0.65, 0.55)];
  for (const sx of [-0.5, 0.5]) for (const sz of [-0.8, 0.8]) p.push(seg([sx, 1.6, sz], [sx, 0, sz], 0.3, 0.28));
  p.push(seg([0, 2.1, 1.9], [0, 1.2, 2.15], 0.2, 0.12), seg([0, 1.2, 2.15], [0, 0.45, 2.0], 0.12, 0.08));
  for (const s of [-1, 1]) p.push(blob([s * 0.68, 2.35, 1.3], 0.08, 0.55, 0.45));
  // the richly caparisoned howdah
  p.push(boxAt([0, 3.15, -0.1], 1.3, 0.6, 1.3), seg([0, 3.45, -0.1], [0, 4.4, -0.1], 0.65, 0.05, 8));
  return p;
}
function ox() {
  const p = [blob([0, 1.0, 0], 0.45, 0.5, 1.0)];
  for (const sx of [-0.25, 0.25]) for (const sz of [-0.65, 0.65]) p.push(seg([sx, 0.8, sz], [sx, 0, sz], 0.1, 0.07));
  p.push(blob([0, 1.0, 1.15], 0.2, 0.22, 0.32));
  for (const s of [-1, 1]) p.push(seg([s * 0.12, 1.18, 1.1], [s * 0.42, 1.35, 1.05], 0.04, 0.015));
  return p;
}
// a rider sitting at saddle height h (slump 0..1 bends the body forward over the neck)
function rider(h: number, slump = 0, armUp = false) {
  const top: V = [0, h + 0.65 - 0.25 * slump, 0.05 + 0.5 * slump];
  const p = [blob([0, h + 0.05, 0.05], 0.2, 0.13, 0.18), seg([0, h + 0.05, 0.05], top, 0.17, 0.14), blob([top[0], top[1] + 0.18, top[2] + 0.06 * slump], 0.11)];
  for (const s of [-1, 1]) {
    p.push(seg([s * 0.18, h, 0.1], [s * 0.34, h - 0.45, 0.25], 0.07, 0.06), seg([s * 0.34, h - 0.45, 0.25], [s * 0.3, h - 0.85, 0.05], 0.06, 0.05));
    if (armUp && s > 0) p.push(seg([0.17, top[1] - 0.05, top[2]], [0.3, top[1] + 0.6, top[2] + 0.1], 0.05, 0.04));
    else p.push(seg([s * 0.17, top[1] - 0.05, top[2]], [s * 0.25, top[1] - 0.5, top[2] + 0.3 + 0.3 * slump], 0.05, 0.04));
  }
  return p;
}
// a standing figure, robe or legs, with an optional staff/banner
function figure(robe = true, staff = 0, h = 1.75) {
  const k = h / 1.75, p: THREE.BufferGeometry[] = [];
  if (robe) p.push(new THREE.LatheGeometry([[0.001, 0], [0.3, 0], [0.24, 0.4], [0.19, 0.9], [0.17, 1.1], [0.001, 1.15]].map(([r, y]) => new THREE.Vector2(r * k, y * k)), 9));
  else for (const s of [-1, 1]) p.push(seg([s * 0.1 * k, 0, 0], [s * 0.1 * k, 0.9 * k, 0], 0.07 * k, 0.09 * k));
  p.push(seg([0, 0.9 * k, 0], [0, 1.45 * k, 0], 0.17 * k, 0.15 * k), blob([0, 1.62 * k, 0.01], 0.11 * k));
  for (const s of [-1, 1]) p.push(seg([s * 0.18 * k, 1.42 * k, 0], [s * 0.25 * k, 0.95 * k, 0.12 * k], 0.05 * k, 0.04 * k));
  if (staff) { p.push(seg([0.27 * k, 0, 0.14 * k], [0.27 * k, staff, 0.14 * k], 0.025, 0.02)); if (staff > 3) p.push(boxAt([0.27 * k + 0.45, staff - 0.5, 0.14 * k], 0.9, 0.9, 0.03)); }
  return p;
}
// wings for the spirit of enterprise and the arch figures
const wing = (s: number, c: V, span = 1.6) => [new THREE.ConeGeometry(span * 0.3, span, 4, 1).rotateZ(-s * 1.1).scale(1, 1, 0.12).translate(c[0] + s * span * 0.35, c[1] + span * 0.3, c[2] - 0.1)];

// ---------- the nations of the east (rising sun, east arch) and of the west (setting sun, west arch)
function nationsEast() {
  const p: THREE.BufferGeometry[] = [];
  // left to right as cheney reads them: arab chief on a horse, standard bearer on a camel, the east indian on
  // his elephant, another standard bearer on a camel, a mongolian horseman. four on foot between
  const X = [-6.6, -3.4, 0, 3.4, 6.6]; // packed onto the 127 ft attic at 2.6x
  p.push(...horse().map((g) => moved(g, X[0], 0, 0)), ...rider(1.62).map((g) => moved(g, X[0], 0, -0.05)));
  p.push(...camel().map((g) => moved(g, X[1], 0, 0)), ...rider(2.5, 0, true).map((g) => moved(g, X[1], 0, -0.4)), seg([X[1] + 0.3, 3.2, -0.3], [X[1] + 0.3, 6.2, -0.3], 0.04, 0.03), boxAt([X[1] + 0.85, 5.6, -0.3], 1.1, 1.0, 0.04));
  p.push(...elephant().map((g) => moved(g, X[2], 0, 0)), ...rider(3.45).map((g) => moved(g, X[2], 0, -0.1)));
  p.push(...camel().map((g) => moved(g, X[3], 0, 0)), ...rider(2.5, 0, true).map((g) => moved(g, X[3], 0, -0.4)), seg([X[3] + 0.3, 3.2, -0.3], [X[3] + 0.3, 6.2, -0.3], 0.04, 0.03), boxAt([X[3] + 0.85, 5.6, -0.3], 1.1, 1.0, 0.04));
  p.push(...horse().map((g) => moved(g, X[4], 0, 0)), ...rider(1.62).map((g) => moved(g, X[4], 0, -0.05)));
  for (const x of [-5.0, -1.7, 1.7, 5.0]) p.push(...figure(true, Math.abs(x) < 3 ? 2.6 : 0).map((g) => moved(g, x, 0, 1.6)));
  return join(p);
}
function nationsWest() {
  const p: THREE.BufferGeometry[] = [];
  // the prairie schooner in the middle, oxen in front, the mother of tomorrow on the tongue, the spirit of
  // enterprise winged on top with a boy at either hand; mounted figures (a french trapper, an alaskan, ...) out
  // to the sides and figures on foot between
  const W = [boxAt([0, 1.3, -0.6], 2.2, 1.0, 4.2)];
  for (const s of [-1, 1]) for (const z of [-2, 0.9]) W.push(new THREE.TorusGeometry(0.75, 0.1, 5, 12).rotateY(Math.PI / 2).translate(s * 1.15, 0.75, z));
  W.push(new THREE.CylinderGeometry(1.2, 1.2, 4.0, 12, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, 1.85, -0.6)); // the canvas hood
  p.push(...W, seg([0, 0.9, 1.5], [0, 0.6, 4.2], 0.06, 0.05));
  for (const s of [-1, 1]) p.push(...ox().map((g) => moved(g, s * 0.6, 0, 4.3)));
  p.push(...figure(true).map((g) => moved(g, 0.2, 0.55, 2.0, 0, 1.0))); // the mother of tomorrow
  p.push(...figure(true, 0, 2.2).map((g) => moved(g, 0, 3.05, -0.6)), ...wing(-1, [0, 4.5, -0.6], 2.6), ...wing(1, [0, 4.5, -0.6], 2.6)); // enterprise
  for (const s of [-1, 1]) p.push(...figure(false, 0, 1.2).map((g) => moved(g, s * 0.75, 3.05, -0.4)));
  for (const x of [-6.6, -3.7, 3.7, 6.6]) p.push(...horse().map((g) => moved(g, x, 0, 0)), ...rider(1.62, 0, x > 5).map((g) => moved(g, x, 0, -0.05)));
  for (const x of [-5.15, -2.2, 2.2, 5.15]) p.push(...figure(Math.abs(x) > 3, Math.abs(x) < 3 ? 2.2 : 0).map((g) => moved(g, x, 0, 1.8)));
  return join(p);
}

// ---------- column of progress: a pedestal with konti's frieze of toilers, the shaft, the burden-bearers round
// the capital and macneil's adventurous bowman shooting from the top (with a woman offering the laurel)
function columnOfProgress(b: Builder, stat: THREE.Material, stone: THREE.Material, x: number, z: number) {
  b.box(stone, x, 0, z, 14, 1.2, 14);
  b.box(stone, x, 1.2, z, 11, 8.5, 11);
  b.box(stone, x, 9.7, z, 12, 1.0, 12);
  // the frieze: a procession of figures pushing round all four faces
  const fr: THREE.BufferGeometry[] = [];
  for (let s = 0; s < 4; s++) for (let k = 0; k < 7; k++) {
    const u = -4.3 + k * 1.43, lean = 0.35;
    const g = join([seg([0, 0, 0], [0, 1.0, 0.35 * lean], 0.18, 0.16), blob([0, 1.18, 0.4 * lean], 0.13), seg([0, 0.85, 0.3], [0, 0.6, 0.85], 0.05)]);
    fr.push(g.translate(u, 3.4, 5.55).rotateY((s * Math.PI) / 2));
  }
  b.add(stat, mergeGeometries(fr)!, x, 0, z);
  const H = 37;
  b.add(stone, new THREE.CylinderGeometry(2.1, 2.45, H, 24), x, 10.7 + H / 2, z);
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; b.add(stone, new THREE.BoxGeometry(0.22, H - 1, 0.35), x + Math.cos(a) * 2.25, 10.7 + H / 2, z + Math.sin(a) * 2.25, -a); }
  b.add(stone, new THREE.CylinderGeometry(3.2, 2.3, 1.6, 24), x, 10.7 + H + 0.8, z);
  b.box(stone, x, 10.7 + H + 1.6, z, 6.4, 0.8, 6.4);
  const top = 10.7 + H + 2.4;
  const crown: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) crown.push(...figure(false, 0, 1.9).map((g) => moved(g, 0, 0, 2.6, 0).rotateZ(0).rotateY((k * Math.PI) / 2 + Math.PI / 4)));
  // the bowman: legs braced, bow drawn toward the bay
  const bow = [seg([-0.15, 0, 0], [-0.1, 1.0, 0], 0.11, 0.12), seg([0.2, 0, -0.35], [0.05, 1.0, 0], 0.11, 0.12), seg([0, 1.0, 0], [0, 1.65, 0.05], 0.2, 0.17), blob([0, 1.85, 0.08], 0.13),
    seg([0, 1.55, 0.05], [0, 1.55, 0.8], 0.05), seg([0, 1.55, 0.05], [0.05, 1.6, -0.4], 0.05), new THREE.TorusGeometry(0.85, 0.03, 4, 12, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, 1.55, 0.85)];
  crown.push(...bow.map((g) => g.scale(2.4, 2.4, 2.4).translate(0, 0, 0)));
  crown.push(...figure(true, 0, 1.6).map((g) => moved(g, -1.6, 0, -0.6, 0.4)).map((g) => g.scale(1.2, 0.75, 1.2))); // kneeling woman
  b.add(stat, join(crown), x, top, z, Math.PI); // the arrow points out over the bay (-z)
  return top + 4.5;
}

// ---------- the pennsylvania building and the liberty bell (the postcard: red brick, a tall portico of giant
// columns between low balustraded wings, gable and chimneys; the bell shown in the middle)
function pennsylvania(b: Builder, x: number, z: number) {
  const brick = finish({ color: "#9a5a44", grain: 0.12, grainScale: 0.8, courses: 3, roughness: 0.85, flood: 0.6 });
  const trim = MAT.travertinePlain(), roof = finish({ color: "#6b625a", roughness: 0.8, grain: 0.1 });
  const w = 26, d = 22, H = 16;
  b.box(trim, x, 0, z, w + 22, 0.9, d + 2);
  b.box(brick, x, 0.9, z - 3, w, H, d - 6); // the hall, open to the portico in front
  b.box(trim, x, H + 0.9, z - 3, w + 1, 1.0, d - 5);
  b.add(roof, new THREE.CylinderGeometry(0.01, (d - 6) / 2 + 0.5, w, 3, 1).rotateZ(Math.PI / 2).scale(1, 0.55, 1), x, H + 1.9 + 2.1, z - 3);
  for (const s of [-1, 1]) b.box(brick, x + s * (w / 2 - 1.5), H + 1.9, z - 3, 1.6, 6.5, 1.6); // chimneys
  // portico: six giant columns under the pediment
  for (let k = 0; k < 6; k++) b.cyl(trim, x - 10 + k * 4, 0.9, z + d / 2 - 2, 0.75, 0.85, H - 1, 14);
  b.box(trim, x, H - 0.1, z + d / 2 - 2, w, 2.0, 3.2);
  b.add(trim, new THREE.CylinderGeometry(0.01, 2.2, w, 3, 1).rotateZ(Math.PI / 2).rotateX(Math.PI / 6).scale(1, 1.1, 0.5), x, H + 2.6, z + d / 2 - 2.4);
  for (const s of [-1, 1]) {
    b.box(brick, x + s * (w / 2 + 6), 0.9, z, 12, 7.5, d - 4);
    b.box(trim, x + s * (w / 2 + 6), 8.4, z, 12.6, 0.6, d - 3.4);
    for (let k = 0; k < 9; k++) b.cyl(trim, x + s * (w / 2 + 6) - 5.5 + k * 1.375, 9.0, z + d / 2 - 2.6, 0.12, 0.12, 0.9, 6);
    b.box(trim, x + s * (w / 2 + 6), 9.9, z + d / 2 - 2.6, 12, 0.25, 0.3);
    b.box(trim, x + s * (w / 2 + 6), 2.5, z + d / 2 - 1.95, 3.2, 4.6, 0.2); // pedimented door
  }
  // the bell on its yoke, on a draped platform under the portico, roped off
  const bronze = finish({ color: "#4a3a2a", roughness: 0.45, metalness: 0.6, grain: 0.15 });
  const bz = z + d / 2 - 6;
  b.box(finish({ color: "#7a2a2a", roughness: 0.9 }), x, 0.9, bz, 4.2, 0.9, 4.2);
  const bell = new THREE.LatheGeometry([[0.001, 0], [0.62, 0], [0.6, 0.08], [0.48, 0.3], [0.4, 0.62], [0.38, 0.85], [0.3, 0.98], [0.001, 1.02]].map(([r, h]) => new THREE.Vector2(r, h)), 20);
  b.add(bronze, bell, x, 2.25, bz);
  b.add(bronze, new THREE.BoxGeometry(0.03, 0.6, 0.02), x + 0.15, 2.45, bz + 0.6); // the crack
  b.box(finish({ color: "#5a3e24", roughness: 0.8 }), x, 3.27, bz, 1.6, 0.35, 0.4); // yoke
  for (const s of [-1, 1]) b.box(finish({ color: "#5a3e24", roughness: 0.8 }), x + s * 0.8, 1.8, bz, 0.2, 1.65, 0.3);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.cyl(bronze, x + s * 2.8, 0.9, bz + t * 2.8, 0.05, 0.06, 1.0, 6);
  return bz;
}

// ---------- el dorado (whitney): a long relief screen of figures pressing toward the gate of the golden city
// at its middle, caryatid pylons at the ends, a basin in front
function elDorado(b: Builder, stat: THREE.Material, stone: THREE.Material, x: number, z: number) {
  b.box(stone, x, 0, z, 16, 4.6, 1.2);
  b.box(stone, x, 4.6, z, 16.6, 0.5, 1.6);
  b.box(stone, x, 0, z + 0.2, 3, 4.2, 1.0);
  b.box(finish({ color: "#2a2620", roughness: 0.9 }), x, 0.4, z + 0.72, 1.8, 3.2, 0.1); // the gate
  const fr: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) {
    if (Math.abs(k - 6.5) < 1.2) continue;
    const u = -7 + k * 1.08, dir = u < 0 ? 1 : -1, lean = 0.25 + 0.2 * Math.abs(Math.sin(k * 1.7));
    fr.push(join([seg([0, 0, 0], [dir * lean * 0.5, 1.2, 0], 0.17, 0.15), blob([dir * lean * 0.6, 1.4, 0.02], 0.12), seg([0, 1.0, 0], [dir * 0.55, 1.3 + 0.3 * (k % 2), 0.1], 0.05)]).translate(u, 1.2, 0.72));
  }
  b.add(stat, mergeGeometries(fr)!, x, 0, z);
  for (const s of [-1, 1]) {
    b.box(stone, x + s * 8.6, 0, z + 0.3, 1.6, 6.2, 1.6);
    b.add(stat, join(figure(true, 0, 2.2)), x + s * 8.6, 6.2, z + 0.4);
  }
  b.cyl(stone, x, 0, z + 3.6, 3.4, 3.5, 0.6, 28);
  b.add(finish({ color: "#3d5b5a", roughness: 0.08, metalness: 0.1 }), new THREE.CircleGeometry(3.1, 28).rotateX(-Math.PI / 2), x, 0.5, z + 3.6);
}

// ---------- the bandstand in the court of abundance, and sousa's band in it
function bandstand(b: Builder, x: number, z: number) {
  const white = MAT.travertinePlain(), roof = finish({ color: "#7a8a6a", roughness: 0.6, grain: 0.06 });
  b.add(white, new THREE.CylinderGeometry(6.6, 6.9, 1.3, 8), x, 0.65, z, Math.PI / 8);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; b.cyl(white, x + Math.cos(a) * 6.1, 1.3, z + Math.sin(a) * 6.1, 0.16, 0.18, 4.4, 8); }
  b.add(white, new THREE.CylinderGeometry(7.0, 7.0, 0.6, 8), x, 6.0, z, Math.PI / 8);
  b.add(roof, new THREE.ConeGeometry(7.3, 3.2, 8), x, 7.9, z, Math.PI / 8);
  b.add(white, new THREE.SphereGeometry(0.4, 8, 6), x, 9.7, z);
  // a ring of bunting under the eaves
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.add(finish({ color: k % 2 ? "#b8332e" : "#f3efe4", roughness: 0.8 }), new THREE.BoxGeometry(4.9, 0.7, 0.05), x + Math.cos(a) * 6.3, 5.3, z + Math.sin(a) * 6.3, -a + Math.PI / 2); }
  // music stands and chairs, in arcs facing the conductor's box
  const stands: THREE.BufferGeometry[] = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 7 + r * 2; k++) {
    const a = Math.PI * (0.2 + (0.6 * k) / (6 + r * 2)), rr = 2.2 + r * 1.3;
    stands.push(seg([Math.cos(a) * rr, 0, Math.sin(a) * rr], [Math.cos(a) * rr, 1.05, Math.sin(a) * rr], 0.015, 0.015, 4));
    stands.push(boxAt([Math.cos(a) * (rr - 0.25), 1.12, Math.sin(a) * (rr - 0.25)], 0.4, 0.3, 0.02).rotateY(0));
  }
  b.add(finish({ color: "#1d1b18", roughness: 0.6 }), join(stands), x, 1.3, z - 1.2);
  return 1.3;
}

// ---------- art smith's biplane: a figure-eight of loops over the bay, smoke wreaths by day, a trail of fire at
// night ("safety fireworks of his own devising", blue book)
const SMITH = { x: 40, y: 120, z: -720, R: 48 };
function smithPos(t: number, out: THREE.Vector3) {
  // a slow pass along the shore with a full loop every cycle
  const c = 26, s = (t % c) / c, along = Math.sin((t / c) * Math.PI * 0.5) * 260;
  if (s < 0.45) out.set(SMITH.x + along + (s / 0.45 - 0.5) * 180, SMITH.y, SMITH.z);
  else {
    const a = ((s - 0.45) / 0.55) * Math.PI * 2;
    out.set(SMITH.x + along + 90 + Math.sin(a) * SMITH.R, SMITH.y + SMITH.R - Math.cos(a) * SMITH.R, SMITH.z);
  }
  return out;
}
function biplane() {
  const p = [boxAt([0, 0, 0], 0.7, 0.7, 4.2), boxAt([0, 0.55, 0.6], 8.2, 0.08, 1.1), boxAt([0, -0.35, 0.6], 8.2, 0.08, 1.1), boxAt([0, 0.1, -2.0], 2.6, 0.06, 0.6), boxAt([0, 0.45, -2.0], 0.06, 0.9, 0.6)];
  for (const s of [-1, 1]) for (const t of [-2.6, 2.6]) p.push(seg([t, -0.35, 0.6 + s * 0.4], [t, 0.55, 0.6 + s * 0.4], 0.03, 0.03, 4));
  return join(p);
}
function ArtSmith() {
  const parts = useMemo(() => smith(), []);
  useFrame(({ clock }) => tickSmith(G.film ? U.uTime.value : clock.elapsedTime));
  return <primitive object={parts.g} />;
}
let smithParts: { g: THREE.Group; plane: THREE.Mesh; geo: THREE.BufferGeometry; hist: THREE.Vector3[]; last: number } | null = null;
function smith() {
  if (smithParts) return smithParts;
  {
    const N = 260;
    const plane = new THREE.Mesh(biplane(), finish({ color: "#d9cfb8", roughness: 0.7 }));
    plane.userData.jcSolo = true; plane.userData.noSolid = true;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute("aAge", new THREE.BufferAttribute(new Float32Array(N), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uFlood: U.uFlood },
      vertexShader: `attribute float aAge; varying float vAge; void main(){ vAge = aAge; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((3.0 + aAge * 9.0) * 300.0 / -mv.z, 1.5, 64.0); }`,
      fragmentShader: `uniform float uFlood; varying float vAge; void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q); if (r > 0.5) discard; float a = smoothstep(0.5, 0.1, r) * (1.0 - vAge);
        vec3 smoke = vec3(0.93, 0.92, 0.9); vec3 fire = mix(vec3(1.0, 0.85, 0.4), vec3(1.0, 0.35, 0.1), vAge) * 2.2;
        gl_FragColor = vec4(mix(smoke, fire, uFlood), a * mix(0.55, 0.95, uFlood)); }`,
    });
    const trail = new THREE.Points(geo, mat);
    trail.frustumCulled = false; trail.userData.noSolid = true;
    const g = new THREE.Group(); g.add(plane, trail);
    tagEra(g, "1915");
    return (smithParts = { g, plane, geo, hist: [] as THREE.Vector3[], last: 0 });
  }
}
function tickSmith(t: number) {
  const N = 260, parts = smith();
  {
    const p = smithPos(t, new THREE.Vector3()), ahead = smithPos(t + 0.05, new THREE.Vector3());
    parts.plane.position.copy(p);
    parts.plane.lookAt(ahead);
    if (Math.abs(t - parts.last) > 0.04) {
      // the trail is where the plane was: recomputed from the clock, so any frame can be drawn on its own
      parts.last = t;
      const q = new THREE.Vector3(), r = new THREE.Vector3();
      for (let i = 0; i < N; i++) { smithPos(t - i * 0.04, q); smithPos(t - i * 0.04 + 0.05, r); parts.hist[i] = q.clone().add(r.sub(q).normalize().multiplyScalar(-2.4)); }
      const pos = parts.geo.attributes.position as THREE.BufferAttribute, age = parts.geo.attributes.aAge as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        const h = parts.hist[i];
        if (h) pos.setXYZ(i, h.x, h.y + i * 0.02, h.z); else pos.setXYZ(i, 0, -999, 0);
        age.setX(i, i / N);
      }
      pos.needsUpdate = true; age.needsUpdate = true;
    }
  }
}

// ---------- build everything static
let built: { group: THREE.Group; solid: THREE.Group } | null = null;
export const SCULPT = { columnTop: 0, bellZ: 0 };
const CX = world.court.x, CZ = world.court.z, CR = world.court.r, FT = 0.3048;
const COURT_PALMS = { x: -278.5, z: world.southFacadeZ + 4.5 }; // the gap between education and liberal arts
const ABUNDANCE = { x: 266, z: -160 }; // court of abundance (ages), between transportation/mines and manufactures/varied
const ELDORADO = { x: -42, z: -6 }; // the colonnade west of the tower arch
const PIONEER = { x: -666, z: world.fineArts.rotunda[1] }; // behind the rotunda, facing the gallery door
function build() {
  if (built) return built;
  const b = new Builder(), sb = new Builder();
  const stat = MAT.statue(), stone = MAT.travertinePlain();
  // nations groups on the arch attics (the attic top is H - 2.6, see courtArches in Palaces.tsx)
  const H = 157 * FT, wd = 60 * FT;
  b.add(stat, nationsEast(), CX + (CR + wd / 2), H - 2.6, CZ, -Math.PI / 2, 0, 0, [2.6, 2.6, 2.6]);
  b.add(stat, nationsWest(), CX - (CR + wd / 2), H - 2.6, CZ, Math.PI / 2, 0, 0, [2.6, 2.6, 2.6]);
  SCULPT.columnTop = columnOfProgress(sb, stat, stone, SPOT3.column.x, SPOT3.column.z);
  // the end of the trail: the exhausted rider slumped over his pony, spear trailing, on a plain base
  sb.box(stone, COURT_PALMS.x, 0, COURT_PALMS.z, 4.2, 3.2, 6.4);
  b.add(stat, join([...horse(true), ...rider(1.6, 1), seg([0.35, 2.05, 0.8], [0.6, 0.3, 2.3], 0.03, 0.02)]), COURT_PALMS.x, 3.2, COURT_PALMS.z, 0, 0, 0, [1.8, 1.8, 1.8]);
  // the pioneer mother: bonneted, a child at either side
  sb.box(stone, PIONEER.x, 0, PIONEER.z, 3.4, 2.6, 3.4);
  const pm = [...figure(true, 0, 2.0), blob([0, 1.86, -0.04], 0.16, 0.14, 0.17), ...figure(true, 0, 1.15).map((g) => moved(g, -0.55, 0, 0.2)), ...figure(false, 0, 1.25).map((g) => moved(g, 0.55, 0, 0.15))];
  b.add(stat, join(pm), PIONEER.x, 2.6, PIONEER.z, -Math.PI / 2, 0, 0, [1.7, 1.7, 1.7]);
  elDorado(sb, stat, stone, ELDORADO.x, ELDORADO.z);
  SCULPT.bellZ = pennsylvania(sb, SPOT3.pennsylvania.x, SPOT3.pennsylvania.z);
  const floor = bandstand(sb, ABUNDANCE.x, ABUNDANCE.z);
  // people: the band, its audience, the line for the bell, a crowd on the esplanade waiting for art smith,
  // a few round the statues
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const seated: Inst[] = [], standing: Inst[] = [], women: Inst[] = [], kids: Inst[] = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 7 + r * 2; k++) {
    const a = Math.PI * (0.2 + (0.6 * k) / (6 + r * 2)), rr = 2.2 + r * 1.3 + 0.5;
    seated.push({ x: ABUNDANCE.x + Math.cos(a) * rr, z: ABUNDANCE.z - 1.2 + Math.sin(a) * rr, a: Math.atan2(-Math.cos(a), -Math.sin(a)), k: 0, color: new THREE.Color("#1f2a44").getHex(), y: floor });
  }
  standing.push({ x: ABUNDANCE.x, z: ABUNDANCE.z - 1.6, a: 0, k: 0, color: new THREE.Color("#1f2a44").getHex(), y: floor }); // the conductor
  for (let i = 0; i < 140; i++) { // the audience fanning out north and south of the stand, on benches and on foot
    const sd = rnd() < 0.5 ? -1 : 1, x = ABUNDANCE.x + (rnd() - 0.5) * 28, z = ABUNDANCE.z + sd * (9 + rnd() * 26);
    const it = { x, z, a: Math.atan2(ABUNDANCE.x - x, ABUNDANCE.z - z) + (rnd() - 0.5) * 0.4, k: 0, color: 0 };
    if (rnd() < 0.45) women.push({ ...it, color: new THREE.Color(pick(WOMEN)).getHex() });
    else if (rnd() < 0.1) kids.push({ ...it, color: new THREE.Color(pick(KIDS)).getHex() });
    else standing.push({ ...it, color: new THREE.Color(pick(MEN)).getHex() });
  }
  const px = SPOT3.pennsylvania.x, pz = SPOT3.pennsylvania.z;
  for (let i = 0; i < 46; i++) { // the line to see the bell, out of the portico and down the steps
    const x = px - 4 + (i < 12 ? -2.6 : -2.6 + (i - 12) * 0.62), z = i < 12 ? SCULPT.bellZ - 3 + i * 0.75 : pz + 22 + Math.sin(i) * 0.15;
    const it = { x: x + (rnd() - 0.5) * 0.2, z, a: i < 12 ? Math.PI : -Math.PI / 2, k: 0, color: 0 };
    (rnd() < 0.5 ? women : standing).push({ ...it, color: new THREE.Color(pick(rnd() < 0.5 ? WOMEN : MEN)).getHex() });
  }
  for (let i = 0; i < 160; i++) { // the multitude on the esplanade, faces to the bay
    const x = SMITH.x - 140 + rnd() * 280, z = -408 - rnd() * 22;
    const it = { x, z, a: Math.PI + (rnd() - 0.5) * 0.6, k: 0, color: 0 };
    if (rnd() < 0.42) women.push({ ...it, color: new THREE.Color(pick(WOMEN)).getHex() });
    else if (rnd() < 0.08) kids.push({ ...it, color: new THREE.Color(pick(KIDS)).getHex() });
    else standing.push({ ...it, color: new THREE.Color(pick(MEN)).getHex() });
  }
  for (const [sx, sz, n] of [[COURT_PALMS.x, COURT_PALMS.z + 7, 10], [PIONEER.x + 4, PIONEER.z, 7], [ELDORADO.x, ELDORADO.z + 8.5, 9], [SPOT3.column.x, SPOT3.column.z + 11, 12]] as [number, number, number][]) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r = 2 + rnd() * 4, x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r;
      const it = { x, z, a: Math.atan2(sx - x, sz - 7 * (sz > 0 ? 1 : 0) - z), k: 0, color: 0 };
      (rnd() < 0.5 ? women : standing).push({ ...it, color: new THREE.Color(pick(rnd() < 0.5 ? WOMEN : MEN)).getHex() });
    }
  }
  // guides with their parties: the guide faces the group, arm up with a little flag; the party in a loose arc
  const guides: Inst[] = [];
  const [RX, RZ] = world.fineArts.rotunda;
  for (const [gx, gz, face] of [[CX, CZ + 30, Math.PI], [CX - 40, CZ - 10, Math.PI / 2], [RX + 34, RZ + 6, -Math.PI / 2], [0, 36, Math.PI], [SPOT3.energy.x + 22, SPOT3.energy.z - 4, -Math.PI / 2], [-120, 28, Math.PI]] as [number, number, number][]) {
    guides.push({ x: gx, z: gz, a: face + Math.PI, k: 0, color: new THREE.Color("#2b3550").getHex() });
    const n = 8 + Math.floor(rnd() * 6);
    for (let i = 0; i < n; i++) {
      const a = face + (i / (n - 1) - 0.5) * 2.2, r = 2.6 + rnd() * 1.6;
      const x = gx + Math.sin(a) * r, z = gz + Math.cos(a) * r, it = { x, z, a: Math.atan2(gx - x, gz - z), k: 0, color: 0 };
      if (rnd() < 0.5) women.push({ ...it, color: new THREE.Color(pick(WOMEN)).getHex() });
      else if (rnd() < 0.12) kids.push({ ...it, color: new THREE.Color(pick(KIDS)).getHex() });
      else standing.push({ ...it, color: new THREE.Color(pick(MEN)).getHex() });
    }
  }
  // photographers with box cameras on tripods, aimed up at the tower from the south gardens and the avenue
  const shooters: Inst[] = [];
  for (let i = 0; i < 9; i++) {
    const a = -0.9 + (i / 8) * 1.8, r = 48 + rnd() * 30, x = Math.sin(a) * r, z = 22 + Math.cos(a) * r;
    shooters.push({ x, z, a: Math.atan2(-x, -z), k: 0, color: new THREE.Color(pick(MEN)).getHex() });
  }
  const group = new THREE.Group(), solid = new THREE.Group();
  const pmat = peopleMaterial(false);
  group.add(instanced(man(true, "#f3efe4"), pmat, seated, { tile: 200, far: 160 }));
  group.add(instanced(man(false, "#e3cf8c"), pmat, standing, { tile: 200, far: 180 }));
  group.add(instanced(woman(false, "#f2ede2"), pmat, women, { tile: 200, far: 180 }));
  group.add(instanced(child(), pmat, kids, { tile: 200, far: 150 }));
  const guideGeo = merge([man(false, "#2b3550"), vc(seg([0.24, 1.3, 0.05], [0.32, 2.15, 0.12], 0.04, 0.035), "#2b3550"), vc(seg([0.32, 2.1, 0.12], [0.32, 2.55, 0.12], 0.012, 0.012, 4), "#3a2a1a"), vc(boxAt([0.5, 2.45, 0.12], 0.36, 0.22, 0.01), "#c23a2e")]);
  group.add(instanced(guideGeo, pmat, guides, { tile: 300, far: 180 }));
  const tripod = [seg([0, 0, 0.85], [0, 1.15, 0.6], 0.015, 0.012, 4), seg([0.2, 0, 0.45], [0, 1.15, 0.6], 0.015, 0.012, 4), seg([-0.2, 0, 0.45], [0, 1.15, 0.6], 0.015, 0.012, 4)].map((g) => vc(g, "#6b4a2a"));
  tripod.push(vc(boxAt([0, 1.3, 0.6], 0.26, 0.26, 0.36), "#1c1814"), vc(boxAt([0, 1.35, 0.42], 0.42, 0.36, 0.04), "#111111")); // camera + focusing cloth
  group.add(instanced(merge([man(false, "#3a332c"), ...tripod]), pmat, shooters, { tile: 300, far: 160 }));
  for (const m of b.meshes({ cast: true, receive: true })) { m.userData.noSolid = true; group.add(m); }
  for (const m of sb.meshes({ cast: false, receive: true })) solid.add(m); // buildings + bases: no shadow pass, it's the walk-fps budget
  group.add(solid);
  tagEra(group, "1915");
  return (built = { group, solid });
}
registerSolid("1915", () => build().solid);

export default function Sculpture() {
  const parts = useMemo(() => build(), []);
  return (
    <>
      <primitive object={parts.group} />
      <ArtSmith />
    </>
  );
}
