"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Builder } from "@/lib/builder";
import { column, ribbedDome } from "@/lib/kit";
import { finish } from "@/lib/materials";
import { tagEra } from "@/lib/era";
import { registerSolid } from "@/lib/solid";
import { cypress, leafMaterial, leafyTree } from "@/lib/trees";
import { chunked } from "@/lib/chunks";
import world from "@/lib/world.json";

// the palace of fine arts: the one building still standing, so it's the hero of the before/after.
// sizes from facts.json (todd2: rotunda 163.5 ft outside, 90 ft inside, dome 160.5 ft; octagonal on eight
// piers). colors from brechin + james: pale green peristyle columns, ochre groups of four, pompeian red
// gallery wall, burnt orange dome over a turquoise guilloche. sculpture: zimm's relief panels on the attic,
// ellerhusen's figures at the corners and his women looking into the flower boxes on the colonnade.
// it's one building in both eras: the materials age (rain streaks, grime, moss) as the era wave passes
const FT = 0.3048;
const [RX, RZ] = world.fineArts.rotunda;
const R_OUT = (163.5 * FT) / 2, R_IN = (90 * FT) / 2, TOP = 160.5 * FT;

// 1915 fresh paint → 2026 weathered concrete (the 1964-74 recast)
const M = {
  stone: () => finish({ color: "#e6d6b6", age: "#cbb898", grain: 0.07, grainScale: 0.5, flood: 0.9, tex: "plaster", texScale: 2.4, texAmt: 0.6 }),
  trim: () => finish({ color: "#efe3c9", age: "#d2c2a3", grain: 0.05, flood: 0.95, tex: "plaster", texScale: 2.0, texAmt: 0.5 }),
  green: () => finish({ color: "#b8c19c", age: "#c8b79a", grain: 0.06, flood: 0.8, tex: "plaster", texScale: 2.0, texAmt: 0.5 }),
  ochre: () => finish({ color: "#cf9a55", age: "#c7a578", grain: 0.07, flood: 0.85, tex: "plaster", texScale: 2.0, texAmt: 0.5 }),
  red: () => finish({ color: "#a65a45", age: "#c4ae8e", grain: 0.06, courses: 1.3, flood: 0.5, tex: "plaster", texScale: 2.6, texAmt: 0.6 }),
  dome: () => finish({ color: "#c9733b", age: "#c58a5f", roughness: 0.65, grain: 0.06, flood: 0.85, tex: "plaster", texScale: 2.0, texAmt: 0.35 }),
  turq: () => finish({ color: "#4f9c8e", age: "#7e9a8a", roughness: 0.6, grain: 0.05, flood: 0.6 }),
  relief: () => finish({ color: "#ddc9a4", age: "#bfae8f", grain: 0.1, grainScale: 2, flood: 1.0, tex: "plaster", texScale: 1.0, texAmt: 0.5 }),
  shade: () => finish({ color: "#8f6a52", age: "#9a8a72", grain: 0.05, flood: 0.3, recess: 0.25 }),
  greens: () => finish({ color: "#56703a", roughness: 0.9, grain: 0.25, grainScale: 3, flood: 0.25 }),
};

// ---------- figures, built once and merged (everything non-indexed with position/normal/uv)
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
function place(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: [number, number, number] = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(...s));
  return ni(g).applyMatrix4(m);
}
// a draped standing figure, 1 m tall (scale it). faces +z
let STAND: THREE.BufferGeometry | null = null;
export function standing() {
  if (STAND) return STAND;
  const robe = new THREE.LatheGeometry([[0.001, 0], [0.17, 0], [0.15, 0.2], [0.12, 0.45], [0.11, 0.6], [0.001, 0.62]].map(([r, h]) => new THREE.Vector2(r, h)), 9);
  const parts = [
    place(robe, 0, 0, 0),
    place(new THREE.CylinderGeometry(0.075, 0.1, 0.24, 8), 0, 0.72, 0),
    place(new THREE.SphereGeometry(0.068, 8, 6), 0, 0.9, 0.01),
    place(new THREE.CylinderGeometry(0.025, 0.03, 0.34, 5), 0.11, 0.66, 0.04, 0.3, 0, 0.25),
    place(new THREE.CylinderGeometry(0.025, 0.03, 0.4, 5), -0.11, 0.78, 0.02, -0.2, 0, -0.5), // one arm raised
  ];
  return (STAND = mergeGeometries(parts.map((g) => { if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }))!);
}
// ellerhusen's women: leaning in over the box edge, head bowed onto the arms. faces +z (into the box)
let WEEP: THREE.BufferGeometry | null = null;
function weeping() {
  if (WEEP) return WEEP;
  const robe = new THREE.LatheGeometry([[0.001, 0], [0.16, 0], [0.14, 0.25], [0.11, 0.5], [0.1, 0.58], [0.001, 0.6]].map(([r, h]) => new THREE.Vector2(r, h)), 9);
  const lean = 0.55;
  const parts = [
    place(robe, 0, 0, 0),
    place(new THREE.CylinderGeometry(0.075, 0.1, 0.26, 8), 0, 0.68, 0.07, lean),
    place(new THREE.SphereGeometry(0.066, 8, 6), 0, 0.8, 0.18, lean),
    place(new THREE.BoxGeometry(0.3, 0.06, 0.1), 0, 0.77, 0.24), // folded arms on the rim
    place(new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6), 0, 0.5, -0.08, -0.15), // drapery falling behind
  ];
  return (WEEP = mergeGeometries(parts.map((g) => { if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }))!);
}

// octagon prism with faces (not corners) toward the lagoon and the other 45° directions
function oct(b: Builder, mat: THREE.Material, y: number, h: number, apTop: number, apBot = apTop) {
  const k = 1 / Math.cos(Math.PI / 8);
  b.add(mat, new THREE.CylinderGeometry(apTop * k, apBot * k, h, 8), RX, y + h / 2, RZ, Math.PI / 8);
}

// the murals under the dome: eight insets (reid, 1915; never repainted after the rebuild, so 1915 only)
function muralTexture() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#b98d55"; g.fillRect(0, 0, 1024, 256);
  const tones = ["#6c84a8", "#c79a4a", "#8c5a3c", "#9fae7c"];
  for (let i = 0; i < 8; i++) {
    const x = i * 128 + 10;
    const grd = g.createLinearGradient(0, 40, 0, 230);
    grd.addColorStop(0, i % 2 ? "#e2c27a" : "#7d97b8"); grd.addColorStop(1, tones[i % 4]);
    g.fillStyle = grd; g.fillRect(x, 40, 108, 190);
    g.fillStyle = "rgba(60,35,20,0.55)"; // a figure group in each
    for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x + 30 + k * 24, 170 - (k % 2) * 18, 9, 34, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(x + 30 + k * 24, 128 - (k % 2) * 18, 8, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = "#e9d6a8"; g.lineWidth = 5; g.strokeRect(x, 40, 108, 190);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------- the rotunda
function rotunda(b: Builder, mt: Record<keyof typeof M, THREE.Material>) {
  const BASE = 1.2, PED = 2.6, COLH = 15.2, ENT = BASE + PED + COLH; // 19 m: top of the columns
  // stepped octagonal podium
  oct(b, mt.trim, 0, 0.4, R_OUT + 2.2); oct(b, mt.trim, 0.4, 0.4, R_OUT + 1.4); oct(b, mt.stone, 0.8, 0.4, R_OUT + 0.6);
  const AP = R_OUT - 3.2; // apothem of the arch walls
  const side = 2 * AP * Math.tan(Math.PI / 8);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), ry = Math.PI / 2 - a;
    // the arch face: a deep slab with one tall round arch
    b.archWall(mt.stone, RX + ca * AP, BASE, RZ + sa * AP, side + 0.6, ENT + 2.6 - BASE, 3.4, [{ cx: 0, w: side - 5.2, h: 15.5 }], ry);
    // soffit of the arch (the inside of the opening), darker
    b.vault(mt.shade, RX + ca * AP, BASE + 15.5 - (side - 5.2) / 2, RZ + sa * AP, (side - 5.2) / 2 - 0.05, 3.3, ry);
    // archivolt ring + keystone
    const ring = new THREE.TorusGeometry((side - 5.2) / 2 + 0.35, 0.32, 5, 18, Math.PI);
    b.add(mt.trim, ring, RX + ca * (AP + 1.75), BASE + 15.5 - (side - 5.2) / 2, RZ + sa * (AP + 1.75), ry);
    b.add(mt.relief, new THREE.BoxGeometry(1.1, 1.8, 0.5), RX + ca * (AP + 1.8), BASE + 15.5 + 0.3, RZ + sa * (AP + 1.8), ry);
    // columns: a pair in front of each pier corner, on tall pedestals (the photo's paired corinthians)
    const pa = a + Math.PI / 8, pc = Math.cos(pa), ps = Math.sin(pa), prad = AP / Math.cos(Math.PI / 8) + 1.6;
    for (const off of [-1.45, 1.45]) {
      const tx = -ps * off, tz = pc * off;
      const cx = RX + pc * prad + tx, cz = RZ + ps * prad + tz;
      b.box(mt.trim, cx, BASE, cz, 2.3, PED, 2.3);
      b.box(mt.stone, cx, BASE + PED - 0.35, cz, 2.6, 0.35, 2.6);
      column(b, mt.ochre, mt.trim, cx, BASE + PED, cz, 0.78, COLH, 14);
    }
    // entablature block broken forward over each column pair, carrying a figure group on the attic level
    b.add(mt.trim, new THREE.BoxGeometry(5.4, 2.6, 3.0), RX + pc * prad, ENT + 1.3, RZ + ps * prad, Math.PI / 2 - pa);
    b.add(mt.trim, new THREE.BoxGeometry(6.0, 0.6, 3.6), RX + pc * prad, ENT + 2.9, RZ + ps * prad, Math.PI / 2 - pa);
    b.add(mt.stone, new THREE.BoxGeometry(4.4, 1.6, 2.6), RX + pc * prad, ENT + 3.2, RZ + ps * prad, Math.PI / 2 - pa); // pedestal
    for (const [du, s, rot] of [[-1.3, 3.4, 0.5], [0, 3.9, 0], [1.3, 3.4, -0.5]] as const) {
      b.add(mt.relief, standing(), RX + pc * prad - ps * du, ENT + 4.0, RZ + ps * prad + pc * du, Math.PI / 2 - pa + rot, 0, 0, [s, s, s]);
    }
  }
  // entablature ring over the arches: architrave, frieze, cornice
  oct(b, mt.trim, ENT, 1.0, R_OUT - 1.6); oct(b, mt.stone, ENT + 1.0, 1.1, R_OUT - 1.7); oct(b, mt.trim, ENT + 2.1, 0.8, R_OUT - 0.9, R_OUT - 1.5);
  // the attic with zimm's relief panels: a sunk field and a procession of figures in shallow relief
  const ATT = ENT + 2.9, ATH = 7.6, AAP = R_OUT - 3.4, aside = 2 * AAP * Math.tan(Math.PI / 8);
  oct(b, mt.stone, ATT, ATH, AAP);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), ry = Math.PI / 2 - a;
    b.add(mt.shade, new THREE.BoxGeometry(aside - 3.2, 4.6, 0.3), RX + ca * (AAP + 0.02), ATT + 1.5 + 2.3, RZ + sa * (AAP + 0.02), ry);
    b.add(mt.trim, new THREE.BoxGeometry(aside - 2.6, 0.35, 0.5), RX + ca * (AAP + 0.1), ATT + 1.3, RZ + sa * (AAP + 0.1), ry);
    b.add(mt.trim, new THREE.BoxGeometry(aside - 2.6, 0.35, 0.5), RX + ca * (AAP + 0.1), ATT + 6.2, RZ + sa * (AAP + 0.1), ry);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1) - 0.5) * (aside - 4.6);
      b.add(mt.relief, standing(), RX + ca * (AAP + 0.12) - sa * u, ATT + 1.6, RZ + sa * (AAP + 0.12) + ca * u, ry + (i % 3 - 1) * 0.35, 0, 0, [3.4, 3.9 + (i % 3) * 0.3, 1.1]);
    }
  }
  oct(b, mt.trim, ATT + ATH, 0.9, AAP + 0.7, AAP + 0.1);
  // turquoise guilloche band at the foot of the dome: a ring of interlaced loops
  const DB = ATT + ATH + 0.9, DR = AAP - 1.2;
  b.cyl(mt.turq, RX, DB, RZ, DR + 0.25, DR + 0.25, 1.3, 48);
  const loop = new THREE.TorusGeometry(0.5, 0.11, 4, 10);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    b.add(mt.trim, loop, RX + Math.cos(a) * (DR + 0.38), DB + 0.65, RZ + Math.sin(a) * (DR + 0.38), Math.PI / 2 - a);
  }
  // the dome: burnt orange, with soft ribs, and a small ring at the crown
  const DH = TOP - DB - 1.3;
  ribbedDome(b, mt.dome, mt.dome, RX, DB + 1.3, RZ, DR, DH, 16, 40);
  b.cyl(mt.trim, RX, TOP - 0.4, RZ, 1.4, 2.2, 0.8, 16);
  // inside: the underside of the dome, so walking in you see a ceiling and not the sky
  b.add(mt.stone, new THREE.CylinderGeometry(R_IN, R_IN, 0.6, 32, 1, true).scale(-1, 1, -1), RX, ENT + 2.6, RZ);
}

// the colonnades: two curved rows in front of the gallery, single pale green columns linked by an entablature,
// and every few bays a group of four ochre columns lifting ellerhusen's flower box above the line
const INNER = [[-605.2, 5.9], [-602.8, -3.7], [-643, -56.9], [-646.2, -103.2], [-639.6, -137], [-621.3, -173.6], [-568.7, -225.9], [-566.4, -235]];
const LAGOON_SIDE = [-544, -114];
function colonnade(b: Builder, mt: Record<keyof typeof M, THREE.Material>) {
  const curve = new THREE.CatmullRomCurve3(INNER.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const L = curve.getLength();
  const at = (u: number, off: number) => {
    const p = curve.getPointAt(u), tg = curve.getTangentAt(u);
    let nx = -tg.z, nz = tg.x;
    if (nx * (LAGOON_SIDE[0] - p.x) + nz * (LAGOON_SIDE[1] - p.z) < 0) { nx = -nx; nz = -nz; }
    return { x: p.x + nx * off, z: p.z + nz * off, ry: Math.atan2(-tg.z, tg.x) };
  };
  const CH = 13.4, PED = 1.5, n = Math.floor(L / 6.2);
  const clear = (x: number, z: number) => Math.hypot(x - RX, z - RZ) > R_OUT + 5;
  const isGroup = (i: number) => i % 6 === 3;
  for (const off of [13.5, 22.5]) {
    for (let i = 0; i <= n; i++) {
      const p = at(i / n, off);
      if (!clear(p.x, p.z)) continue;
      if (!isGroup(i)) {
        b.box(mt.trim, p.x, 0, p.z, 2.3, PED, 2.3);
        column(b, mt.green, mt.trim, p.x, PED, p.z, 0.66, CH, 12);
      }
      const q = i < n ? at((i + 1) / n, off) : null;
      if (q && clear(q.x, q.z)) {
        const len = Math.hypot(q.x - p.x, q.z - p.z), mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, ry = Math.atan2(-(q.z - p.z), q.x - p.x);
        b.add(mt.trim, new THREE.BoxGeometry(len + 0.3, 1.1, 1.7), mx, PED + CH + 0.55, mz, ry);
        b.add(mt.stone, new THREE.BoxGeometry(len + 0.3, 0.9, 1.5), mx, PED + CH + 1.55, mz, ry);
        b.add(mt.trim, new THREE.BoxGeometry(len + 0.3, 0.5, 2.3), mx, PED + CH + 2.25, mz, ry);
      }
    }
  }
  // the groups of four + flower boxes, on the midline between the rows
  for (let i = 0; i <= n; i++) {
    if (!isGroup(i)) continue;
    for (const off of [13.5, 22.5]) {
      const c = at(i / n, off);
      if (!clear(c.x, c.z)) continue;
      const s = Math.sin(c.ry), co = Math.cos(c.ry);
      for (const [du, dv] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) {
        const x = c.x + co * du + s * dv, z = c.z - s * du + co * dv;
        b.box(mt.trim, x, 0, z, 1.9, PED + 0.6, 1.9);
        column(b, mt.ochre, mt.trim, x, PED + 0.6, z, 0.6, CH + 0.4, 12);
      }
      const top = PED + CH + 1.0 + 2.5;
      b.add(mt.trim, new THREE.BoxGeometry(5.4, top - (PED + CH + 1.0), 5.4), c.x, (top + PED + CH + 1.0) / 2, c.z, c.ry); // the block the four carry
      // the box: plinth, body with a sunk panel each side, cornice, and greenery spilling over the top
      b.add(mt.stone, new THREE.BoxGeometry(4.6, 3.4, 4.6), c.x, top + 1.7, c.z, c.ry);
      b.add(mt.shade, new THREE.BoxGeometry(4.66, 1.9, 3.2), c.x, top + 1.7, c.z, c.ry);
      b.add(mt.shade, new THREE.BoxGeometry(3.2, 1.9, 4.66), c.x, top + 1.7, c.z, c.ry);
      b.add(mt.trim, new THREE.BoxGeometry(5.2, 0.45, 5.2), c.x, top + 3.6, c.z, c.ry);
      // shrubs heaped in the box + vines hanging over the rim
      for (const [gx, gz, gr] of [[0, 0, 1.6], [-1.2, -1.1, 1.0], [1.2, -1.0, 1.1], [-1.1, 1.2, 1.05], [1.15, 1.15, 0.95]]) {
        b.add(mt.greens, new THREE.IcosahedronGeometry(gr, 1), c.x + co * gx + s * gz, top + 3.75 + gr * 0.25, c.z - s * gx + co * gz, gx, 0, 0, [1, 0.6, 1]);
      }
      for (let v = 0; v < 8; v++) {
        const va = (v / 8) * Math.PI * 2 + 0.3, vx = Math.cos(va) * 2.45, vz = Math.sin(va) * 2.45;
        b.add(mt.greens, new THREE.BoxGeometry(0.7, 1.6, 0.25), c.x + co * vx + s * vz, top + 2.9, c.z - s * vx + co * vz, c.ry + Math.atan2(vx, vz));
      }
      // four women, one per corner, faces turned in to the box
      for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const lx = du * 2.75, lz = dv * 2.75;
        const x = c.x + co * lx + s * lz, z = c.z - s * lx + co * lz;
        const face = Math.atan2(c.x - x, c.z - z);
        b.add(mt.relief, weeping(), x, top + 0.55, z, face, 0, 0, [3.1, 3.1, 3.1]);
      }
    }
  }
}

// the gallery: the curved exhibition hall behind (pompeian red in 1915), pilasters and a cornice on its
// lagoon face, three entrance portals with figures in the niches
// the lagoon face as a smooth curve, and the three entrance portals on it (the gallery inside is Gallery.tsx)
export const GALLERY_CURVE = new THREE.CatmullRomCurve3(INNER.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
export const GALLERY_CEIL = 8;
export function galleryPortals() {
  const curve = GALLERY_CURVE, L = curve.getLength(), n = Math.floor(L / 8.5), out: { x: number; z: number; nx: number; nz: number; u: number }[] = [];
  for (let i = 4; i <= n; i += 9) {
    const u = i / n, p = curve.getPointAt(u), tg = curve.getTangentAt(u);
    let nx = -tg.z, nz = tg.x;
    if (nx * (LAGOON_SIDE[0] - p.x) + nz * (LAGOON_SIDE[1] - p.z) < 0) { nx = -nx; nz = -nz; }
    if (Math.hypot(p.x - RX, p.z - RZ) < R_OUT + 2) continue;
    out.push({ x: p.x, z: p.z, nx, nz, u }); // n points out of the gallery, toward the lagoon
  }
  return out;
}

function gallery(b: Builder, mt: Record<keyof typeof M, THREE.Material>) {
  const ring = world.fineArts.ring as [number, number][];
  const s = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  // hollow: a wall along every edge of the footprint, broken where the portals open onto the lagoon
  const doors = galleryPortals();
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  const inward = area > 0 ? 1 : -1;
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (L < 0.5) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz * inward, nz = ux * inward;
    const cuts: [number, number][] = [];
    for (const d of doors) {
      const t = (d.x - ax) * ux + (d.z - az) * uz, off = Math.abs((d.x - ax) * nx + (d.z - az) * nz);
      if (t > 2.5 && t < L - 2.5 && off < 2.5) cuts.push([t - 2.2, t + 2.2]);
    }
    let t0 = -0.45;
    const ry = Math.atan2(-uz, ux);
    const seg = (a0: number, a1: number, y = 0, h = 16.5) => {
      const m = (a0 + a1) / 2;
      b.add(mt.red, new THREE.BoxGeometry(a1 - a0, h, 0.9), ax + ux * m + nx * 0.45, y + h / 2, az + uz * m + nz * 0.45, ry);
    };
    for (const [c0, c1] of cuts.sort((p, q) => p[0] - q[0])) { seg(t0, c0); seg(c0, c1, 7.5, 9); t0 = c1; }
    seg(t0, L + 0.45);
  }
  const ceil = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, z))));
  ceil.rotateX(Math.PI / 2); // (x, z) shape turned flat, facing down
  b.add(finish({ color: "#e8dcc6", age: "#d6c8ae", grain: 0.04 }), ceil, 0, GALLERY_CEIL, 0);
  const roof = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false });
  roof.rotateX(-Math.PI / 2);
  b.add(mt.trim, roof, 0, 16.5, 0);
  const curve = GALLERY_CURVE;
  const L = curve.getLength(), n = Math.floor(L / 8.5);
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = curve.getPointAt(u), tg = curve.getTangentAt(u);
    let nx = -tg.z, nz = tg.x;
    if (nx * (LAGOON_SIDE[0] - p.x) + nz * (LAGOON_SIDE[1] - p.z) < 0) { nx = -nx; nz = -nz; }
    if (Math.hypot(p.x - RX, p.z - RZ) < R_OUT + 2) continue;
    const ry = Math.atan2(nx, nz);
    if (i % 9 !== 4) b.add(mt.trim, new THREE.BoxGeometry(1.4, 16.5, 0.6), p.x + nx * 0.4, 8.25, p.z + nz * 0.4, ry);
    else b.add(mt.trim, new THREE.BoxGeometry(5.6, 9, 0.6), p.x + nx * 0.4, 12, p.z + nz * 0.4, ry); // over the door
    if (i % 9 === 4) { // a portal: framed door (open in 1915, shut today: Gallery.tsx), pediment, a figure in a niche each side
      for (const sd of [-1, 1]) b.add(mt.trim, new THREE.BoxGeometry(0.5, 7.5, 1.2), p.x + nx * 0.6 + nz * sd * 2.35, 3.75, p.z + nz * 0.6 - nx * sd * 2.35, ry);
      b.add(mt.trim, new THREE.BoxGeometry(6.0, 1.2, 1.2), p.x + nx * 0.9, 8.1, p.z + nz * 0.9, ry);
      for (const sd of [-1, 1]) {
        const tx = nz * sd * 3.4, tz = -nx * sd * 3.4;
        b.add(mt.shade, new THREE.BoxGeometry(1.6, 3.8, 0.4), p.x + nx * 0.55 + tx, 5.0, p.z + nz * 0.55 + tz, ry);
        b.add(mt.relief, standing(), p.x + nx * 0.9 + tx, 3.2, p.z + nz * 0.9 + tz, ry, 0, 0, [3.3, 3.3, 3.3]);
      }
    }
  }
  // cornice along the lagoon face
  const pts = curve.getSpacedPoints(80);
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    if (Math.hypot(p.x - RX, p.z - RZ) < R_OUT + 2) continue;
    const len = p.distanceTo(q), ry = Math.atan2(-(q.z - p.z), q.x - p.x);
    b.add(mt.trim, new THREE.BoxGeometry(len + 0.2, 1.0, 2.2), (p.x + q.x) / 2, 16.0, (p.z + q.z) / 2, ry);
  }
}

// ---------- planting: 1915 young cypresses + willows (james lists both); 2026 the same, grown huge, plus
// the big eucalyptus and the lawns' trees around the lagoon
function lagoonRing(n: number, pad: number, seed: number) {
  const out: { x: number; z: number; a: number; s: number }[] = [];
  let r = seed;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const cx = RX + 80, cz = RZ + 18;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.12;
    const wob = 1 + 0.08 * Math.sin(a * 3 + 1.2) + 0.05 * Math.sin(a * 5 + 0.4);
    const d = 1 + pad / 80 + rnd() * 0.08;
    const x = cx + Math.cos(a) * 56 * wob * d, z = cz + Math.sin(a) * 108 * wob * d;
    if (Math.cos(a) < -0.55) continue; // not on the colonnade side
    out.push({ x, z, a: rnd() * 6.28, s: 0.8 + rnd() * 0.4 });
  }
  return out;
}
function planting() {
  const young = new THREE.Group(), old = new THREE.Group();
  const cyp = cypress(8, 0.9), big = cypress(18, 1.9);
  const willow = leafyTree({ h: 7, r: 3.4, green: "#8aa35a", seed: 61, detail: 1, lobes: 7 });
  const willowOld = leafyTree({ h: 13, r: 6.5, green: "#7e9a50", seed: 61, detail: 1, lobes: 9 });
  const euc = leafyTree({ h: 24, r: 7, green: "#6f8a5c", seed: 77, detail: 1, lobes: 10 });
  const ring1 = lagoonRing(30, 9, 11), ring2 = lagoonRing(22, 16, 23);
  const items = (l: typeof ring1, k = 1) => l.map((p) => ({ x: p.x, z: p.z, a: p.a, s: [p.s * k, p.s * k, p.s * k] as [number, number, number] }));
  const leaf = leafMaterial(), bark = leafMaterial("bark");
  young.add(chunked(cyp, leaf, items(ring1.filter((_, i) => i % 2 === 0)), 400, Infinity, { cast: true }));
  young.add(chunked(willow.crown, leaf, items(ring1.filter((_, i) => i % 2 === 1)), 400, Infinity, { cast: true }));
  young.add(chunked(willow.trunk, bark, items(ring1.filter((_, i) => i % 2 === 1)), 400, Infinity, { cast: true }));
  old.add(chunked(big, leaf, items(ring1.filter((_, i) => i % 2 === 0)), 400, Infinity, { cast: true }));
  old.add(chunked(willowOld.crown, leaf, items(ring1.filter((_, i) => i % 2 === 1)), 400, Infinity, { cast: true }));
  old.add(chunked(willowOld.trunk, bark, items(ring1.filter((_, i) => i % 2 === 1)), 400, Infinity, { cast: true }));
  old.add(chunked(euc.crown, leaf, items(ring2), 400, Infinity, { cast: true }));
  old.add(chunked(euc.trunk, bark, items(ring2), 400, Infinity, { cast: true }));
  tagEra(young, "1915"); tagEra(old, "2026");
  const g = new THREE.Group(); g.add(young, old);
  return g;
}

let building: THREE.Group | null = null;
export function getFineArts() {
  if (building) return building;
  const b = new Builder();
  const mt = Object.fromEntries(Object.entries(M).map(([k, f]) => [k, f()])) as unknown as Record<keyof typeof M, THREE.Material>;
  rotunda(b, mt);
  colonnade(b, mt);
  gallery(b, mt);
  building = b.group();
  // the dome murals: 1915 only (lost to decay, and left out of the rebuild)
  const mural = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(-(R_IN - 0.3), 15, R_IN - 0.3), new THREE.MeshStandardMaterial({ map: muralTexture(), side: THREE.FrontSide, roughness: 0.9 }));
  mural.position.set(RX, 19 + 2.9 + 0.2, RZ);
  const mg = new THREE.Group(); mg.add(mural); tagEra(mg, "1915");
  const plain = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(-(R_IN - 0.3), 15, R_IN - 0.3), finish({ color: "#e0d3b8", age: "#cdbfa2", grain: 0.08, flood: 0.4 }));
  plain.position.copy(mural.position);
  const pg = new THREE.Group(); pg.add(plain); tagEra(pg, "2026");
  building.add(mg, pg);
  return building;
}
registerSolid("both", getFineArts);

let plants: THREE.Group | null = null;
const getPlanting = () => (plants ??= planting());

// one wrapper, built once: a three object can only have one parent, so never wrap the singletons twice
let all: THREE.Group | null = null;
const getAll = () => { if (!all) { all = new THREE.Group(); all.add(getFineArts(), getPlanting()); } return all; };

export default function FineArts() {
  const group = useMemo(() => getAll(), []);
  return <primitive object={group} />;
}
