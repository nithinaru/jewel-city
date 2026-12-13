"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { Builder } from "@/lib/builder";
import { MAT } from "@/lib/materials";
import world from "@/lib/world.json";

const FT = 0.3048;
// heights and the arch come from facts.json (435 ft, arch 110 x 60 ft). the stage proportions in between
// are measured off Willard Worden's 1915 photo (refs/ref-tower-worden-1915.jpg) using the arch as the ruler.
export const TOWER = {
  top: world.tower.height, // 132.6
  archW: world.tower.arch[0], // 18.3
  archH: world.tower.arch[1], // 33.5
  baseW: 125 * FT, // 38.1
  baseH: 145 * FT, // 44.2
  stages: [
    // y0, colonnade height, column ring radius (square half-width for stage 1), core radius, columns, square?
    { y: 49.0, h: 12.5, ring: 13.4, core: 10.4, cols: 7, square: true },
    { y: 68.2, h: 12.0, ring: 10.6, core: 8.2, cols: 16, square: false },
    { y: 87.0, h: 11.0, ring: 7.9, core: 5.9, cols: 14, square: false },
    { y: 101.0, h: 8.6, ring: 5.5, core: 3.9, cols: 10, square: false },
  ],
};

function figure(b: Builder, mat: THREE.Material, x: number, y: number, z: number, s = 1) {
  b.box(mat, x, y, z, 1.4 * s, 0.8 * s, 1.4 * s);
  b.cyl(mat, x, y + 0.8 * s, z, 0.32 * s, 0.5 * s, 2.0 * s, 8);
  b.add(mat, new THREE.SphereGeometry(0.28 * s, 8, 6), x, y + 3.05 * s, z);
}

export function buildTower() {
  const b = new Builder();
  const M = { stone: MAT.tower(), trim: MAT.towerTrim(), recess: MAT.recess(), blue: MAT.shadowBlue(), core: MAT.towerCore(), burnt: MAT.burnt(), turq: MAT.turquoise(), statue: MAT.statue(), gold: MAT.towerGold(), roof: MAT.roof() };
  const { baseW: W, baseH: H, archW, archH } = TOWER;
  const t = 3.2; // wall thickness for the arch faces

  // --- base block: big arch through north-south, smaller arches east-west
  b.box(M.stone, 0, 0, 0, W + 2.4, 1.6, W + 2.4); // plinth
  for (const sgn of [1, -1]) {
    b.archWall(M.stone, 0, 1.6, sgn * (W / 2 - t / 2), W, H - 1.6, t, [{ cx: 0, w: archW, h: archH - 1.6 }]);
    b.archWall(M.stone, sgn * (W / 2 - t / 2), 1.6, 0, W - 2 * t, H - 1.6, t, [{ cx: 0, w: 9.5, h: 17 }], Math.PI / 2);
  }
  // fill the corners (solid piers) and the passage
  const pierW = (W - archW) / 2;
  for (const sx of [1, -1]) {
    b.box(M.stone, sx * (archW / 2 + pierW / 2), 1.6, 0, pierW, H - 1.6, W - 2 * t);
  }
  b.box(M.stone, 0, archH, 0, archW, H - archH, W - 2 * t);
  b.vault(M.blue, 0, archH - archW / 2, 0, archW / 2 - 0.05, W - 2 * t);
  for (const sx of [1, -1]) b.box(M.recess, sx * (archW / 2 - 0.05), 1.6, 0, 0.1, archH - archW / 2 - 1.6, W - 2 * t);
  // coupled columns either side of the big arch, both faces
  for (const sz of [1, -1]) for (const sx of [1, -1]) for (const off of [1.6, 4.1]) {
    const x = sx * (archW / 2 + off + 0.6), z = sz * (W / 2 + 0.9);
    b.box(M.trim, x, 1.6, z, 2.2, 2.2, 2.2);
    b.cyl(M.trim, x, 3.8, z, 0.78, 0.86, 28.5, 14);
    b.box(M.burnt, x, 32.3, z, 2.0, 1.4, 2.0); // burnt orange capitals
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
  // statues along the attic (the base carried armored figures)
  for (let i = -3; i <= 3; i++) for (const s of [1, -1]) {
    figure(b, M.statue, i * 5.0, 49.0, s * (W / 2 - 1.2), 1.0);
    figure(b, M.statue, s * (W / 2 - 1.2), 49.0, i * 5.0, 1.0);
  }
  // corner pavilions with little domes
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const x = sx * (W / 2 - 3.4), z = sz * (W / 2 - 3.4);
    b.box(M.stone, x, 49.0, z, 6.2, 1.2, 6.2);
    for (const cx of [1, -1]) for (const cz of [1, -1]) b.cyl(M.trim, x + cx * 2.3, 50.2, z + cz * 2.3, 0.38, 0.42, 6.6, 10);
    b.box(M.core, x, 50.2, z, 3.6, 6.6, 3.6);
    b.box(M.trim, x, 56.8, z, 6.6, 1.1, 6.6);
    b.cyl(M.stone, x, 57.9, z, 2.4, 2.6, 2.4, 16);
    b.dome(M.turq, x, 60.3, z, 2.5, 3.0, 20);
    b.cyl(M.trim, x, 63.2, z, 0.2, 0.35, 2.3, 8);
  }

  // --- stages above: colonnades wrapped around a core, entablature + balustrade, then the next stage
  TOWER.stages.forEach((s, i) => {
    const colR = i === 0 ? 0.62 : i === 1 ? 0.5 : i === 2 ? 0.42 : 0.32;
    const capH = 1.0;
    // floor slab
    if (s.square) b.box(M.trim, 0, s.y - 0.6, 0, s.ring * 2 + 2.6, 0.6, s.ring * 2 + 2.6);
    else b.cyl(M.trim, 0, s.y - 0.6, 0, s.ring + 1.2, s.ring + 1.3, 0.6, 32);
    // core walls: warm ivory, a step darker than the columns (the refs read ivory, not dark)
    if (s.square) b.box(M.core, 0, s.y, 0, s.core * 2, s.h, s.core * 2);
    else b.cyl(M.core, 0, s.y, 0, s.core, s.core, s.h, 24);
    // columns
    if (s.square) {
      for (let k = 0; k < s.cols; k++) {
        const u = -s.ring + (k + 0.5) * ((s.ring * 2) / s.cols);
        for (const [x, z] of [[u, s.ring], [u, -s.ring], [s.ring, u], [-s.ring, u]] as [number, number][]) {
          b.cyl(M.trim, x, s.y, z, colR * 0.9, colR, s.h - capH, 12);
          b.box(M.burnt, x, s.y + s.h - capH, z, colR * 2.6, capH, colR * 2.6);
        }
      }
    } else {
      for (let k = 0; k < s.cols; k++) {
        const a = (k / s.cols) * Math.PI * 2;
        const x = Math.cos(a) * s.ring, z = Math.sin(a) * s.ring;
        b.cyl(i === 2 ? M.turq : M.trim, x, s.y, z, colR * 0.9, colR, s.h - capH, 10);
        b.box(M.burnt, x, s.y + s.h - capH, z, colR * 2.6, capH, colR * 2.6, -a);
      }
    }
    // entablature + cornice + balustrade
    const top = s.y + s.h;
    if (s.square) {
      b.box(M.stone, 0, top, 0, s.ring * 2 + 2.0, 1.8, s.ring * 2 + 2.0);
      b.box(M.trim, 0, top + 1.8, 0, s.ring * 2 + 3.0, 0.7, s.ring * 2 + 3.0);
      b.box(M.stone, 0, top + 2.5, 0, s.ring * 2 + 1.6, 1.4, s.ring * 2 + 1.6);
      // eagles / figures on the corners and along the parapet
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        const x = sx * (s.ring + 0.4), z = sz * (s.ring + 0.4);
        b.box(M.statue, x, top + 3.9, z, 1.6, 2.2, 1.6);
        b.box(M.statue, x, top + 5.3, z, 4.2, 0.5, 1.0, sx * sz > 0 ? Math.PI / 4 : -Math.PI / 4); // wings
      }
      for (let k = -2; k <= 2; k++) for (const sgn of [1, -1]) {
        figure(b, M.statue, k * 4.6, top + 3.9, sgn * (s.ring + 0.2), 0.8);
        figure(b, M.statue, sgn * (s.ring + 0.2), top + 3.9, k * 4.6, 0.8);
      }
    } else {
      b.cyl(M.stone, 0, top, 0, s.ring + 0.9, s.ring + 0.9, 1.5, 32);
      b.cyl(M.trim, 0, top + 1.5, 0, s.ring + 1.5, s.ring + 1.3, 0.6, 32);
      b.cyl(M.stone, 0, top + 2.1, 0, s.ring + 0.7, s.ring + 0.7, 1.2, 32);
      // little urns/figures around the balustrade
      const n = Math.round(s.ring * 1.4);
      for (let k = 0; k < n; k++) {
        const a = ((k + 0.5) / n) * Math.PI * 2;
        if (i === 1) figure(b, M.statue, Math.cos(a) * (s.ring + 0.3), top + 3.3, Math.sin(a) * (s.ring + 0.3), 0.6);
        else b.cyl(M.burnt, Math.cos(a) * (s.ring + 0.3), top + 3.3, Math.sin(a) * (s.ring + 0.3), 0.15, 0.35, 1.2, 8);
      }
    }
  });

  // --- lantern, cap and the armillary sphere on top
  b.cyl(M.trim, 0, 113.4, 0, 3.6, 3.8, 0.6, 24);
  b.cyl(M.core, 0, 114.0, 0, 2.4, 2.4, 5.0, 16);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.cyl(M.trim, Math.cos(a) * 3.1, 114.0, Math.sin(a) * 3.1, 0.24, 0.27, 5.0, 8);
  }
  b.cyl(M.stone, 0, 119.0, 0, 3.6, 3.4, 1.0, 24);
  b.dome(M.turq, 0, 120.0, 0, 3.4, 2.4, 24);
  b.cyl(M.trim, 0, 122.0, 0, 1.0, 1.6, 1.6, 12);
  for (let k = 0; k < 4; k++) { // four atlas figures holding the sphere
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    figure(b, M.statue, Math.cos(a) * 1.3, 123.0, Math.sin(a) * 1.3, 0.75);
  }
  const sy = TOWER.top - 4.6 - 0.3;
  b.add(M.gold, new THREE.SphereGeometry(2.0, 20, 14), 0, sy, 0);
  for (const [rx, rz] of [[Math.PI / 2, 0], [Math.PI / 2, Math.PI / 3], [Math.PI / 2, -Math.PI / 3], [0, 0]] as [number, number][]) {
    b.add(M.gold, new THREE.TorusGeometry(4.3, 0.22, 6, 40), 0, sy, 0, 0, rx, rz);
  }
  b.add(M.gold, new THREE.TorusGeometry(4.3, 0.3, 6, 40), 0, sy, 0, 0, Math.PI / 2 - 0.41, 0, [1, 1, 1]); // ecliptic band
  b.cyl(M.gold, 0, TOWER.top - 0.6, 0, 0.08, 0.2, 0.6, 6);

  // flanking colonnades: todd says colonnades flanked the tower east and west across the court's width
  const wingLen = 48, wingD = 14;
  for (const sx of [1, -1]) {
    const cx = sx * (W / 2 + wingLen / 2);
    b.box(M.trim, cx, 0, 0, wingLen, 1.0, wingD + 1.5);
    for (let k = 0; k < 14; k++) for (const sz of [1, -1]) {
      const x = cx - wingLen / 2 + 1.7 + k * ((wingLen - 3.4) / 13);
      b.cyl(M.trim, x, 1.0, sz * wingD / 2, 0.55, 0.6, 11.5, 12);
      b.box(M.burnt, x, 12.5, sz * wingD / 2, 1.5, 0.8, 1.5);
    }
    b.box(M.stone, cx, 13.3, 0, wingLen, 2.2, wingD + 1.8);
    b.box(M.trim, cx, 15.5, 0, wingLen + 0.6, 0.6, wingD + 2.6);
    b.box(M.roof, cx, 16.1, 0, wingLen - 1, 0.5, wingD - 1);
    b.box(M.recess, cx, 1.0, -wingD / 2 + 0.6, wingLen - 2, 12.3, 0.3); // back wall (court side) in pastel pink
  }
  return b;
}

// novagem anchor points: strands hung between the columns and rows along the cornices. count from facts.json
export function gemPoints(target: number) {
  const pts: number[] = [];
  const { baseW: W, archW, archH } = TOWER;
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  // strands hang a little unevenly: jitter breaks the grid so it doesn't moire at distance
  const col = (x: number, y: number, z: number) => pts.push(x + rnd() * 0.07, y + rnd() * 0.12, z + rnd() * 0.07);
  const K = 0.68; // strand spacing scale, tuned so there's a spot for every sourced gem
  const strandsSquare = (half: number, y0: number, y1: number, dx: number, dy: number) => {
    for (let y = y0; y <= y1; y += dy * K) for (let u = -half; u <= half; u += dx * K) {
      col(u, y, half); col(u, y, -half); col(half, y, u); col(-half, y, u);
    }
  };
  const strandsRound = (r: number, y0: number, y1: number, dx: number, dy: number) => {
    const n = Math.round((Math.PI * 2 * r) / (dx * K));
    for (let y = y0; y <= y1; y += dy * K) for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + y * 0.37;
      col(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  };
  // base: attic band, frieze and around the arch
  strandsSquare(W / 2 + 0.75, 36.0, 40.6, 0.32, 0.36);
  strandsSquare(W / 2 - 0.3, 45.4, 48.6, 0.34, 0.36);
  for (const sz of [1, -1]) for (let a = 0; a <= Math.PI; a += 0.012 * K) for (const rr of [archW / 2 + 0.6, archW / 2 + 1.3]) {
    col(Math.cos(a) * rr, archH - archW / 2 + Math.sin(a) * rr, sz * (W / 2 + 0.5));
  }
  // stages: curtains in front of the colonnades + rows on the entablatures
  TOWER.stages.forEach((s, i) => {
    const r = s.ring + 0.95, y0 = s.y + 1.5, y1 = s.y + s.h + 1.6;
    const dx = i === 0 ? 0.3 : 0.27, dy = 0.3;
    if (s.square) strandsSquare(r, y0, y1, dx, dy); else strandsRound(r, y0, y1, dx, dy);
  });
  strandsRound(3.9, 114.2, 119.4, 0.26, 0.28);
  // pick an even subset to hit the sourced count exactly (never reuse a spot)
  const n = pts.length / 3;
  if (n < target) throw new Error(`novagems: only ${n} spots for ${target} gems`);
  const out = new Float32Array(target * 3);
  for (let i = 0; i < target; i++) {
    const j = Math.floor((i * n) / target);
    out[i * 3] = pts[j * 3]; out[i * 3 + 1] = pts[j * 3 + 1]; out[i * 3 + 2] = pts[j * 3 + 2];
  }
  return { points: out, available: n };
}

export default function Tower() {
  const group = useMemo(() => buildTower().group(), []);
  return <primitive object={group} />;
}
