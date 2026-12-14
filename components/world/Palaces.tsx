"use client";
import { useMemo } from "react";
import { tagEra } from "@/lib/era";
import { registerSolid } from "@/lib/solid";
import * as THREE from "three";
import { Builder } from "@/lib/builder";
import { column, drum, keystone, lantern, pilasterColumn, ribbedDome, urn } from "@/lib/kit";
import { MAT } from "@/lib/materials";
import { cypress, leafMaterial } from "@/lib/trees";

const PORTAL_CYPRESS = cypress(14, 1.25);
import world from "@/lib/world.json";

const FT = 0.3048;

// arched windows lit from inside at night (the colortype's rows of glowing arches). intensity set per look
export const windowGlow = new THREE.MeshStandardMaterial({ color: "#3b3229", emissive: "#ffb85c", emissiveIntensity: 0, roughness: 0.4 });
windowGlow.userData.jcSolo = true;
export function archPane(w: number, h: number) {
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
  return new THREE.ShapeGeometry(s, 8);
}
type P = (typeof world.palaces)[number];

// shared heights (official guide): 70 ft cornice, 113 ft gables, 160 ft central domes
const CORNICE = 70 * FT, GABLE = 113 * FT, DOME = 160 * FT;

function facade(b: Builder, M: ReturnType<typeof mats>, cx: number, cz: number, len: number, ry: number, portal: boolean) {
  // outer arcade wall with round-headed niches; pink wall shows through behind
  const bay = 9.0, nb = Math.max(3, Math.floor(len / bay));
  const step = len / nb;
  const arches: { cx: number; w: number; h: number }[] = [];
  const mid = Math.floor(nb / 2);
  for (let i = 0; i < nb; i++) {
    const ax = -len / 2 + step * (i + 0.5);
    if (portal && Math.abs(i - mid) <= 1) continue;
    arches.push({ cx: ax, w: 4.2, h: 10.5 });
  }
  if (portal) arches.push({ cx: -len / 2 + step * (mid + 0.5), w: 13, h: 19 });
  const t = 1.4;
  const dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  b.archWall(M.stone, cx, 1.2, cz, len, CORNICE - 1.2, t, arches, ry);
  // a lit window at the back of each small niche, on the pink wall behind
  for (const a of arches) {
    if (a.w > 6) continue;
    const ux = Math.cos(ry), uz = -Math.sin(ry);
    b.add(M.win, archPane(2.3, 5.2), cx + ux * a.cx - dir.x * 0.64, 5.4, cz + uz * a.cx - dir.z * 0.64, ry);
  }
  // keystones over the niches, engaged columns on the piers between them (the arcade order)
  const ux = Math.cos(ry), uz = -Math.sin(ry), face = t / 2 + 0.02;
  const small = arches.filter((a) => a.w < 6).sort((p, q) => p.cx - q.cx);
  for (const a of arches) keystone(b, M.trim, cx + ux * a.cx + dir.x * face, 1.2 + a.h - Math.min(1.1, a.w * 0.12), cz + uz * a.cx + dir.z * face, Math.min(1.1, a.w * 0.12) * 1.2, ry);
  for (let k = 0; k < small.length; k++) {
    const u = small[k].cx + step / 2;
    if (u > len / 2 - 1 || (k + 1 < small.length && small[k + 1].cx - small[k].cx > step * 1.5)) continue;
    pilasterColumn(b, M.stone, M.trim, cx + ux * u + dir.x * face, 1.2, cz + uz * u + dir.z * face, 0.5, 13.2, ry);
  }
  // the cornice (stepped: bed molding under the corona) + parapet line, urns over every other pier
  const sx = Math.abs(Math.cos(ry)) > 0.5;
  b.box(M.trim, cx + dir.x * 0.45, CORNICE - 0.7, cz + dir.z * 0.45, sx ? len + 1 : 2.0, 0.7, sx ? 2.0 : len + 1);
  b.box(M.trim, cx + dir.x * 0.6, CORNICE, cz + dir.z * 0.6, Math.abs(Math.cos(ry)) > 0.5 ? len + 2 : 2.6, 1.0, Math.abs(Math.cos(ry)) > 0.5 ? 2.6 : len + 2);
  for (let k = 0; k < small.length; k += 2) {
    const u = small[k].cx + step / 2;
    if (u > len / 2 - 2) continue;
    urn(b, M.trim, cx + ux * u + dir.x * 0.2, CORNICE + 2.6, cz + uz * u + dir.z * 0.2, 1.5);
  }
  b.box(M.stone, cx, CORNICE + 1.0, cz, Math.abs(Math.cos(ry)) > 0.5 ? len : 1.6, 1.6, Math.abs(Math.cos(ry)) > 0.5 ? 1.6 : len);
  if (portal) {
    // portal block rising above the cornice, with an ultramarine half-dome recess
    const px = cx + dir.x * 0.4, pz = cz + dir.z * 0.4;
    const pw = step * 3;
    const sideX = Math.abs(Math.cos(ry)) > 0.5;
    b.box(M.stone, px, CORNICE + 2.6, pz, sideX ? pw : 4, 8.5, sideX ? 4 : pw);
    b.box(M.trim, px, CORNICE + 11.1, pz, sideX ? pw + 1.5 : 5, 1.0, sideX ? 5 : pw + 1.5);
    const back = new THREE.Vector3(-dir.x * 3.0, 0, -dir.z * 3.0);
    b.add(M.blue, new THREE.SphereGeometry(6.5, 20, 10, 0, Math.PI, 0, Math.PI / 2), cx + back.x, 1.2 + 19 - 6.5, cz + back.z, ry + Math.PI, 0, 0, [-1, 1, 1]);
    b.box(M.recess, cx + back.x * 1.6, 1.2, cz + back.z * 1.6, sideX ? 13 : 0.4, 12.5, sideX ? 0.4 : 13);
    // a pair of cypresses in front of the portal ("like sentinels in front of the arches")
    for (const s of [-1, 1]) {
      const off = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry)).multiplyScalar(s * 9.5);
      b.add(leafMaterial(), PORTAL_CYPRESS, cx + dir.x * 5 + off.x, 0, cz + dir.z * 5 + off.z, ry + s);
    }
  }
}

function mats() {
  return { domeGreen: MAT.domeGreen(), domeRed: MAT.domeRed(), win: windowGlow, stone: MAT.travertine(), trim: MAT.travertinePlain(), pink: MAT.pink(), recess: MAT.recess(), blue: MAT.shadowBlue(), roof: MAT.roof(), dome: MAT.domeGold(), burnt: MAT.burnt(), cypress: MAT.cypress(), glass: MAT.glass(), copper: MAT.copper(), turq: MAT.turquoise() };
}

function palace(b: Builder, M: ReturnType<typeof mats>, p: P, i: number) {
  const { x, z, w, d } = p;
  b.box(M.trim, x, 0, z, w + 1.6, 1.2, d + 1.6); // plinth
  b.box(M.pink, x, 1.2, z, w - 2.8, CORNICE - 1.4, d - 2.8); // body behind the arcade (pastel pink walls)
  const southFacing = z > -200; // south row faces the gardens
  facade(b, M, x, z + d / 2 - 0.7, w, 0, southFacing);
  facade(b, M, x, z - d / 2 + 0.7, w, Math.PI, !southFacing);
  facade(b, M, x + w / 2 - 0.7, z, d, Math.PI / 2, true);
  facade(b, M, x - w / 2 + 0.7, z, d, -Math.PI / 2, true);
  // roofs: red tile slopes over the outer halls, a clerestory up to the gables, a central dome
  const rw = w - 6, rd = d - 6;
  b.prism(M.roof, x, CORNICE + 0.2, z - rd * 0.36, rw, rd * 0.26, 5.5);
  b.prism(M.roof, x, CORNICE + 0.2, z + rd * 0.36, rw, rd * 0.26, 5.5);
  b.prism(M.roof, x - rw * 0.4, CORNICE + 0.2, z, rd * 0.46, rw * 0.18, 5.5, Math.PI / 2);
  b.prism(M.roof, x + rw * 0.4, CORNICE + 0.2, z, rd * 0.46, rw * 0.18, 5.5, Math.PI / 2);
  const cw = w * 0.5, cd = d * 0.42;
  b.box(M.stone, x, CORNICE, z, cw, GABLE - CORNICE - 6, cd);
  b.prism(M.roof, x, GABLE - 6, z, cw + 1, cd + 1, 6);
  // clerestory: a row of arched windows along the long sides of the raised center
  for (const sz of [1, -1]) for (let k = 0; k < Math.floor(cw / 6); k++) {
    const wx = x - cw / 2 + 3 + k * 6;
    b.add(M.win, archPane(2.4, 5.2), wx, CORNICE + 4, z + sz * (cd / 2 + 0.05), sz > 0 ? 0 : Math.PI);
  }
  for (const s of [-1, 1]) b.prism(M.stone, x + s * (cw / 2 + 0.2), GABLE - 6.3, z, 0.6, cd + 1.6, 6.6); // gable ends
  if (p.id === "palace_of_machinery") return; // machinery had naves, no central dome
  // central dome: a windowed drum with pilasters, a ribbed dome, an open lantern on top
  drum(b, M.stone, M.trim, M.win, archPane(1.6, 3.4), x, GABLE - 2, z, 10.5, 7.3, 12);
  const domeH = DOME - GABLE - 7.8 - 3.2;
  ribbedDome(b, i % 2 ? M.domeRed : M.domeGreen, M.trim, x, GABLE + 5.3, z, 10.5, domeH, 16, 32);
  lantern(b, M.stone, M.trim, i % 2 ? M.domeRed : M.domeGreen, x, GABLE + 5.3 + domeH - 0.4, z, 1.9);
}

function horticulture(b: Builder, M: ReturnType<typeof mats>) {
  const [x, z] = world.horticulture.pos;
  const [L, D] = world.horticulture.size;
  const R = world.horticulture.domeD / 2, top = world.horticulture.domeH;
  b.box(M.trim, x, 0, z, L + 2, 1.2, D + 2);
  b.box(M.stone, x, 1.2, z, L, 12, D * 0.8);
  b.box(M.trim, x, 13.2, z, L + 1.5, 0.9, D * 0.8 + 1.5);
  b.prism(M.glass, x, 14.1, z, L - 4, D * 0.7, 6);
  b.cyl(M.stone, x, 1.2, z, R + 4, R + 4.5, 20, 32);
  b.cyl(M.trim, x, 21.2, z, R + 5, R + 4.6, 1.2, 32);
  ribbedDome(b, M.glass, M.copper, x, 22.4, z, R, top - 22.4 - 6.4, 28, 40); // glass dome on copper ribs
  b.cyl(M.copper, x, top - 6.4, z, 4.8, 3.6, 6.4, 16); // "the basket atop is over thirty-three feet in diameter"
  // eight smaller domes and half-domes around it (official guide)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const dx = Math.cos(a) * (R + 12), dz = Math.sin(a) * (R + 6) * 0.9;
    b.cyl(M.stone, x + dx, 1.2, z + dz, 5, 5, 14, 16);
    b.dome(M.glass, x + dx, 15.2, z + dz, 5, 5, 16);
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) { // tall spires at the corners of the pool front
    b.cyl(M.trim, x + s * (L / 2 - 6), 0, z + e * (D / 2 - 2), 1.2, 2.0, 30, 8);
    b.cyl(M.burnt, x + s * (L / 2 - 6), 30, z + e * (D / 2 - 2), 0.05, 1.0, 8, 8);
  }
}

function festivalHall(b: Builder, M: ReturnType<typeof mats>) {
  const [x, z] = world.festivalHall.pos;
  const R = world.festivalHall.domeD / 2, top = world.festivalHall.top, lan = world.festivalHall.lantern;
  const domeTop = top - lan;
  b.box(M.trim, x, 0, z, 92, 1.2, 80);
  b.box(M.stone, x, 1.2, z, 88, 18, 74);
  b.box(M.trim, x, 19.2, z, 90, 1.0, 76);
  b.cyl(M.stone, x, 1.2, z, R + 1.5, R + 2, 26, 32);
  b.cyl(M.trim, x, 27.2, z, R + 2.4, R + 2.2, 1.2, 32);
  ribbedDome(b, M.copper, M.trim, x, 28.4, z, R, domeTop - 28.4, 20, 40);
  // lantern 65 ft (todd)
  b.cyl(M.stone, x, domeTop, z, 3.2, 3.6, lan * 0.45, 12);
  b.cyl(M.trim, x, domeTop + lan * 0.45, z, 2.2, 2.8, lan * 0.25, 12);
  b.cyl(M.burnt, x, domeTop + lan * 0.7, z, 0.15, 2.0, lan * 0.3, 10);
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const cx = x + s * 36, cz = z + e * 30;
    b.cyl(M.stone, cx, 19.2, cz, 6, 6, 8, 16);
    b.dome(M.copper, cx, 27.2, cz, 6, 7, 20);
    b.cyl(M.burnt, cx, 34.2, cz, 0.1, 0.8, 4, 8);
  }
  // the big arched window facing the gardens
  b.box(M.recess, x - R - 1.2, 2, z, 0.6, 22, 22);
}

// triumphal arches of the rising and setting sun, east and west sides of the court of the universe:
// 60 x 127 ft footprint, 157 ft high, barrel vault 52 ft wide x 92 ft high (todd)
function courtArches(b: Builder, M: ReturnType<typeof mats>) {
  const { x: cx, z: cz, r } = world.court;
  const H = 157 * FT, wd = 60 * FT, ln = 127 * FT, vw = 52 * FT, vh = 92 * FT;
  for (const s of [-1, 1]) {
    const x = cx + s * (r + wd / 2);
    for (const e of [-1, 1]) b.archWall(M.stone, x + e * (wd / 2 - 1.2), 0, cz, ln, H * 0.78, 2.4, [{ cx: 0, w: vw, h: vh }], Math.PI / 2);
    b.box(M.stone, x, vh, cz, wd - 2.4, H * 0.78 - vh, ln);
    b.vault(M.blue, x, vh - vw / 2, cz, vw / 2 - 0.1, wd - 2.4, Math.PI / 2);
    b.box(M.trim, x, H * 0.78, cz, wd + 1.5, 1.4, ln + 1.5);
    b.box(M.stone, x, H * 0.78 + 1.4, cz, wd - 1, H * 0.22 - 4, ln - 6);
    // the nations of the east / west groups on top, as a massed silhouette
    b.box(MAT.statue(), x, H - 2.6, cz, 6, 6, 12);
    b.box(MAT.statue(), x, H - 2.6, cz - 9, 3, 4.5, 4);
    b.box(MAT.statue(), x, H - 2.6, cz + 9, 3, 4.5, 4);
  }
}

function fineArts(b: Builder, M: ReturnType<typeof mats>) {
  // rotunda at the anchor point (still standing today), gallery from the traced arc
  const ring = world.fineArts.ring as [number, number][];
  const s = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: 17, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  b.add(M.pink, g);
  const ax = ring.reduce((a, p) => a + p[0], 0) / ring.length, az = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  const R = world.fineArts.rotundaD / 2, H = world.fineArts.rotundaH;
  void ax; void az;
  const [rx, rz] = world.fineArts.rotunda; // the anchor point: the rotunda still stands there
  // the rotunda: an open octagon. clusters of corinthian columns at the corners carry the entablature,
  // a paneled attic sits on that, and the ochre dome on top (maybeck's design, rebuilt in concrete 1964-67)
  b.cyl(M.trim, rx, 0, rz, R + 1, R + 1.5, 2, 8);
  const COL_H = 19, ENT = 2 + COL_H;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const cx = rx + Math.cos(a) * (R - 3.2), cz = rz + Math.sin(a) * (R - 3.2);
    for (const [du, dr] of [[-1.6, 0], [1.6, 0], [0, -1.8]]) {
      const tx = -Math.sin(a), tz = Math.cos(a);
      column(b, M.stone, M.trim, cx + tx * du + Math.cos(a) * dr, 2, cz + tz * du + Math.sin(a) * dr, 0.85, COL_H, 12);
    }
  }
  b.cyl(M.trim, rx, ENT, rz, R - 0.8, R - 0.8, 2.2, 8);
  b.cyl(M.trim, rx, ENT + 2.2, rz, R + 0.2, R - 0.6, 1.1, 8);
  const ATTIC = ENT + 3.3;
  b.cyl(M.stone, rx, ATTIC, rz, R - 2.2, R - 2.0, 7, 8);
  for (let k = 0; k < 8; k++) {
    // a sunk relief panel on each face of the attic
    const a = (k / 8) * Math.PI * 2;
    const d = (R - 2.1) * Math.cos(Math.PI / 8);
    b.add(M.recess, new THREE.BoxGeometry(11, 4.2, 0.3), rx + Math.cos(a) * (d - 0.05), ATTIC + 1.4, rz + Math.sin(a) * (d - 0.05), Math.PI / 2 - a);
    b.add(MAT.statue(), new THREE.BoxGeometry(9.5, 3.4, 0.6), rx + Math.cos(a) * (d + 0.05), ATTIC + 1.8, rz + Math.sin(a) * (d + 0.05), Math.PI / 2 - a);
  }
  b.cyl(M.trim, rx, ATTIC + 7, rz, R - 1.4, R - 2.2, 1.0, 8);
  ribbedDome(b, M.burnt, M.trim, rx, ATTIC + 8, rz, R - 3.4, H - ATTIC - 8, 8, 32);
  b.cyl(M.trim, rx, H - 0.6, rz, 1.6, 2.4, 1.2, 12);

  // the colonnade: two rows of columns on a curve in front of the gallery, a long entablature on top, and
  // the "weeping women" planter boxes every fourth bay. follows the gallery's inner (lagoon-side) face
  const inner = [[-605.2, 5.9], [-602.8, -3.7], [-643, -56.9], [-646.2, -103.2], [-639.6, -137], [-621.3, -173.6], [-568.7, -225.9], [-566.4, -235]];
  const curve = new THREE.CatmullRomCurve3(inner.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const L = curve.getLength(), n = Math.floor(L / 6.4);
  const [lx, lz] = [-544, -114]; // the lagoon side
  for (const off of [14, 21]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n), tg = curve.getTangentAt(i / n);
      let nx = -tg.z, nz = tg.x;
      if (nx * (lx - p.x) + nz * (lz - p.z) < 0) { nx = -nx; nz = -nz; }
      pts.push(new THREE.Vector3(p.x + nx * off, 0, p.z + nz * off));
    }
    const CH = 14.5;
    pts.forEach((p, i) => {
      if (Math.hypot(p.x - rx, p.z - rz) < R + 4) return;
      b.box(M.trim, p.x, 0, p.z, 2.6, 1.4, 2.6);
      column(b, M.stone, M.trim, p.x, 1.4, p.z, 0.7, CH, 10);
      const q = pts[i + 1];
      if (q && Math.hypot(q.x - rx, q.z - rz) >= R + 4) {
        const len = Math.hypot(q.x - p.x, q.z - p.z), ry = Math.atan2(-(q.z - p.z), q.x - p.x);
        b.add(M.trim, new THREE.BoxGeometry(len + 0.4, 1.9, 1.9), (p.x + q.x) / 2, 1.4 + CH + 0.95, (p.z + q.z) / 2, ry);
        b.add(M.trim, new THREE.BoxGeometry(len + 0.4, 0.6, 2.5), (p.x + q.x) / 2, 1.4 + CH + 1.9 + 0.3, (p.z + q.z) / 2, ry);
      }
      if (off === 21 && i % 4 === 2) b.box(M.stone, p.x, 1.4 + CH + 2.5, p.z, 3.4, 3.8, 3.4); // planter box
    });
  }
}

export function buildPalaces() {
  const b = new Builder();
  const M = mats();
  world.palaces.forEach((p, i) => palace(b, M, p, i));
  horticulture(b, M);
  festivalHall(b, M);
  courtArches(b, M);
  return b;
}

// the palace of fine arts is the one building that's still there in 2026, so it never morphs
// built once, shared by the renderer and the collision grid
let fineArtsGroup: THREE.Group | null = null, palacesGroup: THREE.Group | null = null;
export const getFineArts = () => (fineArtsGroup ??= (() => { const b = new Builder(); fineArts(b, mats()); return b.group(); })());
export const getPalaces = () => (palacesGroup ??= tagEra(buildPalaces().group(), "1915") as THREE.Group);
registerSolid("both", getFineArts);
registerSolid("1915", getPalaces);

export function FineArts() {
  const group = useMemo(() => getFineArts(), []);
  return <primitive object={group} />;
}

export default function Palaces() {
  const group = useMemo(() => getPalaces(), []);
  return <primitive object={group} />;
}
