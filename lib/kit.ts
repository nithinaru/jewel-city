import * as THREE from "three";
import { Builder } from "./builder";

// beaux-arts kit pieces. everything goes through a Builder, so each material ends up as one merged mesh.
// proportions follow the usual orders: base ~0.5 d, shaft tapers to ~0.85 at the top, capital ~1 d.

// a dome with raised ribs running from the drum to the crown
export function ribbedDome(b: Builder, dome: THREE.Material, rib: THREE.Material, x: number, y: number, z: number, r: number, h: number, ribs = 16, seg = 32) {
  b.dome(dome, x, y, z, r, h, seg);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = (i / 14) * Math.PI / 2 * 0.96;
    pts.push(new THREE.Vector3(Math.cos(t) * r * 1.012, Math.sin(t) * h * 1.012, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.TubeGeometry(curve, 14, Math.max(0.12, r * 0.022), 4, false);
  for (let k = 0; k < ribs; k++) b.add(rib, tube.clone(), x, y, z, (k / ribs) * Math.PI * 2);
}

// a drum: pilasters all the way round, an arched window between each pair, a base ring and a cornice
export function drum(b: Builder, stone: THREE.Material, trim: THREE.Material, win: THREE.Material, pane: THREE.BufferGeometry | null, x: number, y: number, z: number, r: number, h: number, n = 12) {
  b.cyl(stone, x, y, z, r, r, h, Math.max(24, n * 2));
  b.cyl(trim, x, y, z, r + 0.35, r + 0.45, 0.7, Math.max(24, n * 2));
  b.cyl(trim, x, y + h - 0.9, z, r + 0.6, r + 0.3, 0.9, Math.max(24, n * 2));
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    // pilaster
    b.add(stone, new THREE.BoxGeometry(r * 0.13, h - 1.6, 0.5), x + ca * (r + 0.15), y + 0.7 + (h - 1.6) / 2, z + sa * (r + 0.15), Math.PI / 2 - a);
    // window, facing out, halfway between pilasters
    if (pane) {
      const a2 = a + Math.PI / n;
      b.add(win, pane.clone(), x + Math.cos(a2) * (r + 0.04), y + h * 0.28, z + Math.sin(a2) * (r + 0.04), Math.PI / 2 - a2);
    }
  }
}

// an open lantern on top of a dome: a ring of little columns, a cap, a small dome and a finial
export function lantern(b: Builder, stone: THREE.Material, trim: THREE.Material, cap: THREE.Material, x: number, y: number, z: number, r: number) {
  const h = r * 1.6;
  b.cyl(trim, x, y, z, r * 1.15, r * 1.25, r * 0.25, 16);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.cyl(stone, x + Math.cos(a) * r, y + r * 0.25, z + Math.sin(a) * r, r * 0.09, r * 0.11, h, 6);
  }
  b.cyl(stone, x, y + r * 0.25, z, r * 0.62, r * 0.62, h, 12); // the glazed core
  b.cyl(trim, x, y + r * 0.25 + h, z, r * 1.2, r * 1.1, r * 0.22, 16);
  b.dome(cap, x, y + r * 0.47 + h, z, r * 0.95, r * 0.8, 16);
  b.cyl(trim, x, y + r * 1.25 + h, z, r * 0.05, r * 0.16, r * 0.6, 6);
  b.add(trim, new THREE.SphereGeometry(r * 0.16, 8, 6), x, y + r * 1.95 + h, z);
}

// a free-standing column: square plinth + torus base, tapered shaft, flared capital + abacus
export function column(b: Builder, shaft: THREE.Material, trim: THREE.Material, x: number, y: number, z: number, r: number, h: number, seg = 12) {
  const base = r * 0.9, cap = r * 2.1;
  b.box(trim, x, y, z, r * 2.7, base * 0.45, r * 2.7);
  b.add(trim, new THREE.TorusGeometry(r * 1.08, r * 0.2, 5, seg).rotateX(Math.PI / 2), x, y + base * 0.45 + r * 0.18, z);
  b.cyl(shaft, x, y + base * 0.45, z, r * 0.86, r, h - base * 0.45 - cap * 0.55, seg);
  const ty = y + h - cap * 0.55;
  b.cyl(trim, x, ty, z, r * 1.32, r * 0.88, cap * 0.38, seg); // the bell
  b.box(trim, x, ty + cap * 0.38, z, r * 2.75, cap * 0.17, r * 2.75); // abacus
}

// half-column set against a wall (faces +z before rotation)
export function pilasterColumn(b: Builder, shaft: THREE.Material, trim: THREE.Material, x: number, y: number, z: number, r: number, h: number, ry: number) {
  const s = Math.sin(ry), c = Math.cos(ry);
  const g = (geo: THREE.BufferGeometry, mat: THREE.Material, yy: number) => b.add(mat, geo, x + s * r * 0.35, yy, z + c * r * 0.35, ry);
  g(new THREE.BoxGeometry(r * 2.6, r * 0.5, r * 1.6).translate(0, r * 0.25, 0), trim, y);
  g(new THREE.CylinderGeometry(r * 0.86, r, h - r * 1.6, 10, 1, false, -Math.PI / 2, Math.PI).translate(0, (h - r * 1.6) / 2, 0), shaft, y + r * 0.5);
  g(new THREE.CylinderGeometry(r * 1.3, r * 0.88, r * 0.8, 10, 1, false, -Math.PI / 2, Math.PI).translate(0, r * 0.4, 0), trim, y + h - r * 1.1);
  g(new THREE.BoxGeometry(r * 2.7, r * 0.35, r * 1.7).translate(0, r * 0.17, 0), trim, y + h - r * 0.3);
}

// an urn on a little pedestal
const URN = [[0, 0], [0.32, 0], [0.32, 0.12], [0.18, 0.2], [0.16, 0.34], [0.36, 0.52], [0.42, 0.72], [0.34, 0.9], [0.26, 0.96], [0.3, 1.02], [0.0, 1.06]] as [number, number][];
export function urn(b: Builder, mat: THREE.Material, x: number, y: number, z: number, s: number) {
  b.box(mat, x, y, z, s * 0.75, s * 0.5, s * 0.75);
  b.add(mat, new THREE.LatheGeometry(URN.map(([r, h]) => new THREE.Vector2(r * s, h * s)), 10), x, y + s * 0.5, z);
}

// a balustrade: plinth rail, lathe balusters, top rail, a pier every few meters. runs along +x before rotation
const BAL = [[0, 0], [0.09, 0], [0.09, 0.06], [0.05, 0.12], [0.11, 0.35], [0.06, 0.6], [0.05, 0.66], [0.09, 0.7], [0.09, 0.76], [0, 0.76]] as [number, number][];
let balGeo: THREE.BufferGeometry | null = null;
export function balustrade(b: Builder, mat: THREE.Material, x: number, y: number, z: number, len: number, ry: number, h = 1.05) {
  const c = Math.cos(ry), s = -Math.sin(ry);
  const at = (u: number) => [x + c * u, z + s * u] as const;
  b.add(mat, new THREE.BoxGeometry(len, 0.16, 0.42).translate(0, 0.08, 0), x, y, z, ry);
  b.add(mat, new THREE.BoxGeometry(len, 0.14, 0.48).translate(0, h - 0.07, 0), x, y, z, ry);
  balGeo ??= new THREE.LatheGeometry(BAL.map(([r, hh]) => new THREE.Vector2(r, hh * ((h - 0.3) / 0.76))), 6);
  const n = Math.floor(len / 0.32);
  for (let i = 0; i < n; i++) {
    const u = -len / 2 + (i + 0.5) * (len / n);
    if (Math.abs(((u + len / 2) % 4.5) - 2.25) > 2.0) { const [px, pz] = at(u); b.box(mat, px, y, pz, 0.4, h, 0.4, ry); continue; } // pier
    const [px, pz] = at(u);
    b.add(mat, balGeo.clone(), px, y + 0.16, pz);
  }
}

// a keystone at the crown of an arch (faces +z before rotation)
export function keystone(b: Builder, mat: THREE.Material, x: number, y: number, z: number, w: number, ry: number) {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.32, 0); s.lineTo(w * 0.32, 0); s.lineTo(w * 0.5, w * 1.2); s.lineTo(-w * 0.5, w * 1.2); s.lineTo(-w * 0.32, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false });
  b.add(mat, g, x, y, z, ry);
}
