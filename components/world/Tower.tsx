"use client";
import { useMemo } from "react";
import { tagEra } from "@/lib/era";
import { registerSolid } from "@/lib/solid";
import * as THREE from "three";
import { Builder } from "@/lib/builder";
import { MAT } from "@/lib/materials";
import world from "@/lib/world.json";
import { archPane, windowGlow } from "./Palaces";

const FT = 0.3048;
// heights and the arch come from facts.json (435 ft, arch 110 x 60 ft). the stage proportions in between
// are measured off Willard Worden's 1915 photo (refs/ref-tower-worden-1915.jpg) using the arch as the ruler.
export const TOWER = {
  top: world.tower.height, // 132.6
  archW: world.tower.arch[0], // 18.3
  archH: world.tower.arch[1], // 33.5
  baseW: 125 * FT, // 38.1
  baseH: 145 * FT, // 44.2
  // levels above the arch block (m): y = base of each level
  terraceY: 49.0, // attic top: kiosks + sculpture groups stand here
  // (worden's photo: a tall open colonnade over a short podium, then a slender crown)
  podium: { y: 49.0, top: 58.5, half: 13.2 },
  colonnade: { y: 58.5, top: 76.0, half: 13.8, core: 10.8, pier: 2.8, perFace: 6 },
  drum: { y: 80.8, top: 92.6, half: 9.0 },
  oct1: { y: 94.1, top: 105.4, half: 7.2, core: 5.3, perFace: 2 },
  oct2: { y: 107.2, top: 115.2, half: 4.8, core: 3.3, perFace: 1 },
  lantern: { y: 116.6, top: 122.0, half: 2.7 },
};
const OCT = Math.cos(Math.PI / 8); // apothem / circumradius for a regular octagon


function figure(b: Builder, mat: THREE.Material, x: number, y: number, z: number, s = 1) {
  b.box(mat, x, y, z, 1.4 * s, 0.8 * s, 1.4 * s);
  b.cyl(mat, x, y + 0.8 * s, z, 0.32 * s, 0.5 * s, 2.0 * s, 8);
  b.add(mat, new THREE.SphereGeometry(0.28 * s, 8, 6), x, y + 3.05 * s, z);
}

type Mats = Record<"stone" | "trim" | "core" | "burnt" | "statue" | "gold" | "red" | "green" | "redDome" | "sculpt", THREE.Material>;

// octagonal prism with its flat faces square to the axes, sized by half-width (apothem)
function oct(b: Builder, mat: THREE.Material, y: number, top: number, half: number, halfTop = half) {
  const g = new THREE.CylinderGeometry(halfTop / OCT, half / OCT, top - y, 8);
  return b.add(mat, g, 0, y + (top - y) / 2, 0, Math.PI / 8);
}
// the 8 face midpoints (normal angle a) of an octagon; columns spread along each face
function octFaces(half: number) {
  return Array.from({ length: 8 }, (_, k) => {
    const a = (k / 8) * Math.PI * 2;
    return { a, x: Math.sin(a) * half, z: Math.cos(a) * half, side: 2 * half * Math.tan(Math.PI / 8) };
  });
}
function spire(b: Builder, mat: THREE.Material, tip: THREE.Material, x: number, y: number, z: number, h: number) {
  b.box(mat, x, y, z, h * 0.22, h * 0.25, h * 0.22);
  b.cyl(tip, x, y + h * 0.25, z, 0.02, h * 0.1, h * 0.75, 6);
}
// sculpture group: a pedestal and a massed cluster of figures (the plates show them terracotta red)
function group(b: Builder, M: Mats, x: number, y: number, z: number, ry: number, s = 1) {
  // pedestal, a horse (body + neck + legs) and three standing figures around it
  b.box(M.trim, x, y, z, 6.2 * s, 1.0 * s, 2.6 * s, ry);
  const c = Math.cos(ry), sn = Math.sin(ry);
  const at = (u: number, w = 0) => [x + (u * c + w * sn) * s, z + (-u * sn + w * c) * s] as const;
  const y1 = y + 1.0 * s;
  for (const [u, w] of [[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]]) {
    const [lx, lz] = at(u, w);
    b.cyl(M.sculpt, lx, y1, lz, 0.12 * s, 0.14 * s, 1.2 * s, 5);
  }
  const [hx, hz] = at(0);
  b.add(M.sculpt, new THREE.CylinderGeometry(0.45 * s, 0.5 * s, 2.2 * s, 8), hx, y1 + 1.55 * s, hz, ry, 0, Math.PI / 2);
  const [nx, nz] = at(1.2);
  b.add(M.sculpt, new THREE.CylinderGeometry(0.22 * s, 0.32 * s, 1.3 * s, 6), nx, y1 + 2.2 * s, nz, ry, 0, -0.6);
  const [rx, rz] = at(-0.1);
  figure(b, M.sculpt, rx, y1 + 1.8 * s, rz, 0.75 * s); // rider
  for (const u of [-2.4, 2.4]) { const [fx, fz] = at(u); figure(b, M.sculpt, fx, y1, fz, 0.95 * s); }
}

function upperLevels(b: Builder, M: Mats) {
  const T = TOWER, half0 = T.baseW / 2;
  // level 2 terrace: open corner kiosks with red pointed domes (colortype), sculpture groups between
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const x = sx * (half0 - 3.6), z = sz * (half0 - 3.6);
    b.box(M.stone, x, T.terraceY, z, 6.4, 1.0, 6.4);
    for (const cx of [1, -1]) for (const cz of [1, -1]) b.cyl(M.trim, x + cx * 2.4, T.terraceY + 1.0, z + cz * 2.4, 0.36, 0.42, 6.2, 10);
    b.box(M.trim, x, T.terraceY + 7.2, z, 6.8, 1.2, 6.8);
    b.lathe(M.redDome, x, T.terraceY + 8.4, z, [[3.1, 0], [3.0, 0.8], [2.6, 2.0], [1.6, 3.4], [0.5, 4.6], [0.08, 5.4], [0, 5.5]], 16);
    b.cyl(M.gold, x, T.terraceY + 13.8, z, 0.05, 0.25, 1.8, 6);
  }
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (const u of [-6.2, 6.2]) {
    const ry = nx ? Math.PI / 2 : 0;
    group(b, M, nx * (half0 - 2.6) + (nz ? u : 0), T.terraceY, nz * (half0 - 2.6) + (nx ? u : 0), ry, 1.35);
  }
  // podium under the big colonnade: plain wall, a band of red/green panels, cornice
  const P = T.podium;
  b.box(M.stone, 0, P.y, 0, P.half * 2, P.top - P.y - 1.6, P.half * 2);
  b.box(M.trim, 0, P.top - 1.6, 0, P.half * 2 + 1.6, 0.8, P.half * 2 + 1.6);
  b.box(M.stone, 0, P.top - 0.8, 0, P.half * 2 + 0.6, 0.8, P.half * 2 + 0.6);

  // level 3: the big square colonnade with solid corner piers, red + green panels behind the columns
  const C = T.colonnade, ch = C.top - C.y;
  b.box(M.trim, 0, C.y, 0, C.half * 2 + 1.0, 0.6, C.half * 2 + 1.0);
  b.box(M.core, 0, C.y, 0, C.core * 2, ch, C.core * 2);
  const span = C.half * 2 - C.pier * 2;
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    for (let k = 0; k < C.perFace; k++) {
      const u = -span / 2 + (k + 0.5) * (span / C.perFace);
      const x = nx * C.half + (nz ? u : 0), z = nz * C.half + (nx ? u : 0);
      b.box(M.trim, x, C.y + 0.6, z, 1.6, 0.8, 1.6);
      b.cyl(M.trim, x, C.y + 1.4, z, 0.55, 0.62, ch - 2.6, 12);
      b.box(M.burnt, x, C.top - 1.2, z, 1.6, 1.2, 1.6);
      // colored backing panel in the bay (the plates' red/green stripes)
      const bx = nx * (C.core + 0.06) + (nz ? u : 0), bz = nz * (C.core + 0.06) + (nx ? u : 0);
      b.box(k % 2 ? M.green : M.red, bx, C.y + 1.4, bz, nz ? 1.5 : 0.12, ch - 3.4, nx ? 1.5 : 0.12);
    }
  }
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const x = sx * (C.half - C.pier / 2), z = sz * (C.half - C.pier / 2);
    b.box(M.stone, x, C.y, z, C.pier, ch, C.pier); // corner piers
    b.box(M.trim, x, C.y + ch * 0.45, z, C.pier + 0.3, 0.4, C.pier + 0.3);
  }
  b.box(M.stone, 0, C.top, 0, C.half * 2 + 0.6, 2.2, C.half * 2 + 0.6); // entablature
  b.box(M.trim, 0, C.top + 2.2, 0, C.half * 2 + 2.0, 0.8, C.half * 2 + 2.0); // cornice
  b.box(M.stone, 0, C.top + 3.0, 0, C.half * 2 + 0.4, 1.6, C.half * 2 + 0.4); // parapet
  const pTop = C.top + 4.6;
  // eagles on the corners (wings out), garland groups along the parapet
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const x = sx * (C.half - 0.6), z = sz * (C.half - 0.6);
    b.box(M.sculpt, x, pTop, z, 1.6, 2.6, 1.6);
    b.add(M.sculpt, new THREE.SphereGeometry(0.55, 8, 6), x, pTop + 3.0, z);
    b.box(M.sculpt, x, pTop + 2.0, z, 5.4, 0.35, 1.2, sx * sz > 0 ? -Math.PI / 4 : Math.PI / 4);
  }
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let k = -2; k <= 2; k++) {
    const u = k * 4.6, x = nx * (C.half - 0.4) + (nz ? u : 0), z = nz * (C.half - 0.4) + (nx ? u : 0);
    b.box(M.sculpt, x, pTop, z, nz ? 2.6 : 0.9, 1.1, nx ? 2.6 : 0.9);
  }

  // level 4: octagonal drum, statues in niches on the main faces, pilasters on the corners
  const D = T.drum;
  oct(b, M.stone, D.y, D.top, D.half, D.half - 0.3);
  for (const f of octFaces(D.half)) {
    const k = Math.round(f.a / (Math.PI / 4));
    if (k % 2 === 0) { // cardinal faces get a niche + figure
      b.add(M.core, new THREE.BoxGeometry(2.6, 6.4, 0.3), f.x * 1.004, D.y + 6.0, f.z * 1.004, f.a);
      b.add(M.burnt, new THREE.SphereGeometry(1.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), f.x * 1.004, D.y + 9.2, f.z * 1.004, f.a, 0, 0, [1, 1, 0.3]);
      figure(b, M.sculpt, f.x * 1.03, D.y + 3.4, f.z * 1.03, 1.15);
    } else { // diagonal faces: tall slit window band in red
      b.add(M.red, new THREE.BoxGeometry(1.2, 7.0, 0.2), f.x * 1.004, D.y + 6.6, f.z * 1.004, f.a);
    }
  }
  for (let k = 0; k < 8; k++) { // corner pilasters at the octagon's vertices
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8, r = D.half / OCT;
    b.box(M.trim, Math.sin(a) * r, D.y, Math.cos(a) * r, 0.9, D.top - D.y, 0.9, a);
  }
  oct(b, M.trim, D.top, D.top + 0.7, D.half + 0.9);
  oct(b, M.stone, D.top + 0.7, D.top + 1.5, D.half + 0.3);

  // levels 5 + 6: shrinking octagonal colonnades, little spires on the corners
  for (const L of [T.oct1, T.oct2]) {
    const h = L.top - L.y;
    oct(b, M.trim, L.y - 0.4, L.y, L.half + 0.4);
    oct(b, M.core, L.y, L.top, L.core);
    for (const f of octFaces(L.half)) {
      const tx = Math.cos(f.a), tz = -Math.sin(f.a);
      for (let k = 0; k < L.perFace; k++) {
        const u = L.perFace === 1 ? 0 : (k - (L.perFace - 1) / 2) * (f.side / L.perFace);
        const x = f.x + tx * u, z = f.z + tz * u;
        b.cyl(M.trim, x, L.y, z, 0.38, 0.44, h - 0.8, 10);
        b.box(M.burnt, x, L.top - 0.8, z, 1.0, 0.8, 1.0, f.a);
      }
      // colored panel behind each bay
      b.add(f.a / (Math.PI / 4) % 2 ? M.green : M.red, new THREE.BoxGeometry(f.side * 0.55 * (L.core / L.half), h - 2.4, 0.12),
        f.x * (L.core / L.half) * 1.01, L.y + h / 2, f.z * (L.core / L.half) * 1.01, f.a);
    }
    oct(b, M.stone, L.top, L.top + 1.0, L.half + 0.2);
    oct(b, M.trim, L.top + 1.0, L.top + 1.6, L.half + 0.8);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8, r = (L.half + 0.3) / OCT;
      spire(b, M.trim, M.gold, Math.sin(a) * r, L.top + 1.6, Math.cos(a) * r, L.half > 7 ? 4.2 : 3.0);
    }
  }

  // level 7: lantern, a red dome cap, four atlas figures and the armillary sphere
  const N = T.lantern;
  oct(b, M.core, N.y, N.top, N.half - 0.8);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8, r = N.half / OCT;
    b.cyl(M.trim, Math.sin(a) * r, N.y, Math.cos(a) * r, 0.22, 0.26, N.top - N.y, 8);
  }
  oct(b, M.trim, N.top, N.top + 0.8, N.half + 0.5);
  b.lathe(M.redDome, 0, N.top + 0.8, 0, [[3.3, 0], [3.0, 1.0], [2.2, 2.0], [1.2, 2.6], [0.9, 3.0], [0, 3.1]], 16);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    figure(b, M.gold, Math.cos(a) * 1.3, N.top + 3.6, Math.sin(a) * 1.3, 0.72);
  }
  const sy = T.top - 4.9;
  b.add(M.gold, new THREE.SphereGeometry(2.0, 20, 14), 0, sy, 0);
  for (const [rx, rz] of [[Math.PI / 2, 0], [Math.PI / 2, Math.PI / 3], [Math.PI / 2, -Math.PI / 3], [0, 0]] as [number, number][]) {
    b.add(M.gold, new THREE.TorusGeometry(4.3, 0.22, 6, 40), 0, sy, 0, 0, rx, rz);
  }
  b.add(M.gold, new THREE.TorusGeometry(4.3, 0.3, 6, 40), 0, sy, 0, 0, Math.PI / 2 - 0.41, 0); // ecliptic band
  b.cyl(M.gold, 0, T.top - 0.6, 0, 0.08, 0.2, 0.6, 6);
}

export function buildTower() {
  const b = new Builder();
  const M = { stone: MAT.tower(), trim: MAT.towerTrim(), recess: MAT.recess(), blue: MAT.shadowBlue(), core: MAT.towerCore(), burnt: MAT.burnt(), turq: MAT.turquoise(), statue: MAT.statue(), gold: MAT.towerGold(), roof: MAT.roof(),
    red: MAT.towerRed(), green: MAT.towerGreen(), redDome: MAT.towerRedDome(), sculpt: MAT.towerSculpt() };
  const { baseW: W, baseH: H, archW, archH } = TOWER;
  const t = 3.2; // wall thickness for the arch faces

  // --- base block: big arch through north-south, smaller arches east-west
  // a low step all round (the arch passage is at grade: you walk straight through it)
  const P = 0.24;
  b.box(M.stone, 0, 0, 0, W + 2.4, P, W + 2.4);
  for (const sgn of [1, -1]) {
    b.archWall(M.stone, 0, P, sgn * (W / 2 - t / 2), W, H - P, t, [{ cx: 0, w: archW, h: archH - P }]);
    b.archWall(M.stone, sgn * (W / 2 - t / 2), P, 0, W - 2 * t, H - P, t, [{ cx: 0, w: 9.5, h: 17 }], Math.PI / 2);
  }
  // fill the corners (solid piers) and the passage
  const pierW = (W - archW) / 2;
  for (const sx of [1, -1]) {
    b.box(M.stone, sx * (archW / 2 + pierW / 2), P, 0, pierW - 0.02, H - P, W - 2 * t - 0.02);
  }
  b.box(M.stone, 0, archH, 0, archW, H - archH, W - 2 * t - 0.02);
  b.vault(M.core, 0, archH - archW / 2, 0, archW / 2 - 0.05, W - 2 * t);
  for (const sx of [1, -1]) b.box(M.core, sx * (archW / 2 - 0.05), P, 0, 0.1, archH - archW / 2 - P, W - 2 * t);
  // coupled columns either side of the big arch, both faces: pedestal, shaft, burnt orange capital
  for (const sz of [1, -1]) for (const sx of [1, -1]) for (const off of [1.6, 4.1]) {
    const x = sx * (archW / 2 + off + 0.6), z = sz * (W / 2 + 0.9);
    b.box(M.trim, x, P, z, 2.2, 3.56 - P, 2.2);
    b.cyl(M.trim, x, 3.56, z, 0.78, 0.86, 28.74, 14);
    b.box(M.burnt, x, 32.3, z, 2.0, 1.4, 2.0);
  }
  // entablature, frieze, cornice, attic
  b.box(M.trim, 0, 33.7, 0, W + 2.2, 2.0, W + 2.2);
  b.box(M.stone, 0, 35.7, 0, W + 1.2, 5.2, W + 1.2);
  b.box(M.trim, 0, 40.9, 0, W + 3.0, 0.8, W + 3.0);
  b.box(M.stone, 0, 41.7, 0, W + 2.0, 2.5, W + 2.0);
  b.box(M.trim, 0, 44.2, 0, W + 3.4, 0.9, W + 3.4); // main cornice
  b.box(M.stone, 0, 45.1, 0, W - 1.0, 3.9, W - 1.0); // attic
  // keystone + spandrel panels in burnt orange / blue accents
  for (const sz of [1, -1]) {
    b.box(M.burnt, 0, archH - 1.2, sz * (W / 2 + 0.25), 2.2, 3.2, 0.6);
    for (const sx of [1, -1]) b.box(M.trim, sx * (archW / 2 + 5.0), 36.4, sz * (W / 2 + 0.62), 6.0, 3.6, 0.2);
  }
  // --- the upper levels, read off the colortype plates + Worden's photo (refs/), arch as the ruler.
  // the official guide: "seven levels of diminishing area". square up to the big colonnade, octagonal above.
  upperLevels(b, M);

  // flanking colonnades: todd says colonnades flanked the tower east and west across the court's width
  const wingLen = 48, wingD = 14;
  for (const sx of [1, -1]) {
    const cx = sx * (W / 2 + wingLen / 2);
    b.box(M.trim, cx, 0, 0, wingLen, 0.24, wingD + 1.5); // a step, so you can walk in among the columns
    for (let k = 0; k < 14; k++) for (const sz of [1, -1]) {
      const x = cx - wingLen / 2 + 1.7 + k * ((wingLen - 3.4) / 13);
      b.cyl(M.trim, x, 0.24, sz * wingD / 2, 0.55, 0.62, 12.26, 12);
      b.box(M.burnt, x, 12.5, sz * wingD / 2, 1.5, 0.8, 1.5);
    }
    b.box(M.stone, cx, 13.3, 0, wingLen, 2.2, wingD + 1.8);
    b.box(M.trim, cx, 15.5, 0, wingLen + 0.6, 0.6, wingD + 2.6);
    b.box(M.roof, cx, 16.1, 0, wingLen - 1, 0.5, wingD - 1);
    b.box(M.recess, cx, 0.24, -wingD / 2 + 0.6, wingLen - 2, 13.06, 0.3); // back wall (court side) in pastel pink
    for (let k = 0; k < 13; k++) { // lit arched doors in the back wall, one per bay
      const x = cx - wingLen / 2 + 1.7 + (k + 0.5) * ((wingLen - 3.4) / 13);
      b.add(windowGlow, archPane(2.0, 6.2), x, 1.0, -wingD / 2 + 0.79);
    }
  }
  return b;
}

// novagem anchor points. they hung on wires in the openings and along the cornices (stone still shows):
// curtains in the colonnade bays with festooned bottoms, swagged rows on the cornice lips, the arch's rim.
export function gemPoints(target: number) {
  const pts: number[] = [];
  const T = TOWER, half0 = T.baseW / 2;
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  const put = (x: number, y: number, z: number) => pts.push(x + rnd() * 0.03, y + rnd() * 0.04, z + rnd() * 0.03);
  const DY = 0.092, DX = 0.1;
  // a curtain of strands across an opening from (x0,z0) to (x1,z1), hanging from yTop. bottoms festoon
  // (longer mid-bay) and each strand is a little different, so it doesn't read as a flat glitter sheet
  const curtain = (x0: number, z0: number, x1: number, z1: number, yTop: number, len: number, sag: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.floor(L / DX));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const l = len + sag * Math.sin(Math.PI * t) + rnd() * 0.5;
      if (rnd() > 0.44) continue; // ~6% of wires bare: breaks it up
      for (let y = yTop; y > yTop - l; y -= DY) put(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t);
    }
  };
  // swagged rows along a cornice lip: `rows` strings, each dipping between hooks `swag` m apart
  const swags = (x0: number, z0: number, x1: number, z1: number, y: number, swag: number, dip: number, rows: number) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / (DX * 0.8));
    for (let r = 0; r < rows; r++) for (let i = 0; i <= n; i++) {
      const t = i / n, d = (t * L) % swag;
      put(x0 + (x1 - x0) * t, y - r * 0.16 - dip * Math.sin((Math.PI * d) / swag), z0 + (z1 - z0) * t);
    }
  };
  const square = (h: number, fn: (x0: number, z0: number, x1: number, z1: number) => void) => {
    fn(-h, h, h, h); fn(h, h, h, -h); fn(h, -h, -h, -h); fn(-h, -h, -h, h);
  };
  // arch rim, both faces
  for (const sz of [1, -1]) for (const rr of [T.archW / 2 + 0.7, T.archW / 2 + 1.1, T.archW / 2 + 1.5]) {
    const n = Math.round((Math.PI * rr) / (DX * 0.8));
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI;
      put(Math.cos(a) * rr, T.archH - T.archW / 2 + Math.sin(a) * rr, sz * (half0 + 0.5));
    }
  }
  // base cornice + podium cornice + colonnade cornice: swagged strings
  square(half0 + 1.75, (a, b, c, d) => swags(a, b, c, d, 45.0, 2.4, 0.7, 4));
  square(half0 + 0.65, (a, b, c, d) => swags(a, b, c, d, 40.7, 2.0, 0.5, 3));
  square(T.podium.half + 0.85, (a, b, c, d) => swags(a, b, c, d, T.podium.top - 1.65, 2.2, 0.6, 3));
  square(T.colonnade.half + 1.05, (a, b, c, d) => swags(a, b, c, d, T.colonnade.top + 2.15, 2.4, 0.7, 4));
  // the big colonnade's bays: curtains between the columns, under the entablature
  const C = T.colonnade, span = C.half * 2 - C.pier * 2, bay = span / C.perFace, ch = C.top - C.y;
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let k = 0; k <= C.perFace; k++) {
    // gap between column k-1 and k (the outer gaps run to the piers)
    const u0 = -span / 2 + (k - 0.5) * bay + 0.75, u1 = -span / 2 + (k + 0.5) * bay - 0.75;
    const a0 = Math.max(u0, -span / 2 + 0.1), a1 = Math.min(u1, span / 2 - 0.1);
    if (a1 <= a0) continue;
    const pl = C.half - 0.25;
    const P = (u: number) => [nx * pl + (nz ? u : 0), nz * pl + (nx ? u : 0)];
    const [x0, z0] = P(a0), [x1, z1] = P(a1);
    curtain(x0, z0, x1, z1, C.top - 0.05, ch * 0.42, ch * 0.22);
  }
  // drum: strings around the cornice + rims of the niches
  for (const f of octFaces(T.drum.half + 1.0)) {
    const tx = Math.cos(f.a), tz = -Math.sin(f.a), hs = f.side / 2;
    swags(f.x - tx * hs, f.z - tz * hs, f.x + tx * hs, f.z + tz * hs, T.drum.top - 0.05, 1.6, 0.45, 3);
  }
  // octagonal colonnades: curtains between the columns on every face
  for (const L of [T.oct1, T.oct2]) {
    const h = L.top - L.y;
    for (const f of octFaces(L.half - 0.2)) {
      const tx = Math.cos(f.a), tz = -Math.sin(f.a), hs = f.side / 2;
      const cols = L.perFace === 1 ? [0] : Array.from({ length: L.perFace }, (_, k) => (k - (L.perFace - 1) / 2) * (f.side / L.perFace));
      const stops = [-hs, ...cols.flatMap((c) => [c - 0.5, c + 0.5]), hs];
      for (let k = 0; k < stops.length; k += 2) {
        if (stops[k + 1] - stops[k] < 0.4) continue;
        curtain(f.x + tx * stops[k], f.z + tz * stops[k], f.x + tx * stops[k + 1], f.z + tz * stops[k + 1], L.top - 0.05, h * 0.45, h * 0.2);
      }
      swags(f.x - tx * hs * 1.1, f.z - tz * hs * 1.1, f.x + tx * hs * 1.1, f.z + tz * hs * 1.1, L.top + 0.95, 1.4, 0.35, 2);
    }
  }
  // lantern openings
  for (const f of octFaces(T.lantern.half - 0.3)) {
    const tx = Math.cos(f.a), tz = -Math.sin(f.a), hs = f.side / 2 - 0.3;
    curtain(f.x - tx * hs, f.z - tz * hs, f.x + tx * hs, f.z + tz * hs, T.lantern.top - 0.05, 2.2, 1.0);
  }
  const n = pts.length / 3;
  if (n < target) throw new Error(`novagems: only ${n} spots for ${target} gems`);
  // even subset to hit the sourced count exactly (never reuse a spot)
  const out = new Float32Array(target * 3);
  for (let i = 0; i < target; i++) {
    const j = Math.floor((i * n) / target);
    out[i * 3] = pts[j * 3]; out[i * 3 + 1] = pts[j * 3 + 1]; out[i * 3 + 2] = pts[j * 3 + 2];
  }
  return { points: out, available: n };
}

let towerGroup: THREE.Group | null = null;
export const getTower = () => (towerGroup ??= tagEra(buildTower().group(), "1915") as THREE.Group);
registerSolid("1915", getTower);

export default function Tower() {
  const group = useMemo(() => getTower(), []);
  return <primitive object={group} />;
}
