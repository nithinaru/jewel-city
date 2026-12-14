import * as THREE from "three";

// collision built from the real geometry, one grid per era. every triangle that crosses body height
// (0.3-2.0 m off the ground) blocks walking, so piers, columns, walls and statues are solid exactly where
// they're drawn and arches are open exactly where they're open. a flood fill from the outside marks what
// you can actually reach; anything walled in counts as inside a building. a height map (top of whatever
// covers each cell) handles the camera and flying.
export type SolidEra = "1915" | "2026";
export const CELL = 0.5;
const LO = 0.3, HI = 2.0; // the body slab: anything in here stops you. lower = a step, higher = a ledge you walk under
export const SHORE = -440; // the bay starts here (z), for both eras

type Grid = {
  x0: number; z0: number; nx: number; nz: number;
  wall: Uint8Array; // 1 = something solid at body height
  reach: Uint8Array; // 1 = you can get here from outside without squeezing through a crack
  hgt: Uint8Array; // top of whatever covers the cell, whole meters (0 = open sky)
};

type Source = { era: SolidEra | "both"; get: () => THREE.Object3D };
type Circle = { era: SolidEra | "both"; x: number; z: number; r: number; h: number };
type Poly = { era: SolidEra | "both"; pts: [number, number][]; h: number };
const sources: Source[] = [];
const circles: Circle[] = [];
const polys: Poly[] = [];
const grids: Partial<Record<SolidEra, Grid>> = {};

export function registerSolid(era: SolidEra | "both", get: () => THREE.Object3D) { sources.push({ era, get }); }
export function addSolidCircles(era: SolidEra | "both", list: [number, number, number][], h = 4) {
  for (const [x, z, r] of list) circles.push({ era, x, z, r, h });
}
export function addSolidPolys(era: SolidEra | "both", list: { pts: [number, number][]; h: number }[]) {
  for (const p of list) polys.push({ era, ...p });
}

// bounds of each era's grid (outside it is open ground or bay)
const BOUNDS: Record<SolidEra, [number, number, number, number]> = {
  "1915": [-760, -450, 640, 300],
  "2026": [-900, -450, 780, 760],
};

const ceilH = (y: number) => Math.min(255, Math.max(0, Math.ceil(y)));

function makeGrid(era: SolidEra): Grid {
  const [bx0, bz0, bx1, bz1] = BOUNDS[era];
  const nx = Math.ceil((bx1 - bx0) / CELL), nz = Math.ceil((bz1 - bz0) / CELL);
  const g: Grid = { x0: bx0, z0: bz0, nx, nz, wall: new Uint8Array(nx * nz), reach: new Uint8Array(nx * nz), hgt: new Uint8Array(nx * nz) };
  const { wall, hgt } = g;
  const cx = (x: number) => Math.floor((x - bx0) / CELL), cz = (z: number) => Math.floor((z - bz0) / CELL);
  const markH = (ix: number, iz: number, h: number) => {
    if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) return;
    const i = iz * nx + ix; if (h > hgt[i]) hgt[i] = h;
  };
  const markW = (ix: number, iz: number) => { if (ix >= 0 && iz >= 0 && ix < nx && iz < nz) wall[iz * nx + ix] = 1; };
  // a segment in xz: every cell it touches
  const line = (ax: number, az: number, bx: number, bz: number, fn: (ix: number, iz: number) => void) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (CELL * 0.4)));
    for (let k = 0; k <= n; k++) { const t = k / n; fn(cx(ax + (bx - ax) * t), cz(az + (bz - az) * t)); }
  };
  // a filled triangle in xz (cell centers inside), only worth it when it has some area
  const fill = (ax: number, az: number, bx: number, bz: number, qx: number, qz: number, fn: (ix: number, iz: number) => void) => {
    const area = (bx - ax) * (qz - az) - (qx - ax) * (bz - az);
    if (Math.abs(area) < CELL * CELL * 0.5) return;
    const s = Math.sign(area);
    const i0 = Math.max(0, cx(Math.min(ax, bx, qx))), i1 = Math.min(nx - 1, cx(Math.max(ax, bx, qx)));
    const j0 = Math.max(0, cz(Math.min(az, bz, qz))), j1 = Math.min(nz - 1, cz(Math.max(az, bz, qz)));
    for (let j = j0; j <= j1; j++) {
      const pz = bz0 + (j + 0.5) * CELL;
      for (let i = i0; i <= i1; i++) {
        const px = bx0 + (i + 0.5) * CELL;
        const e0 = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) * s;
        const e1 = ((qx - bx) * (pz - bz) - (px - bx) * (qz - bz)) * s;
        const e2 = ((ax - qx) * (pz - qz) - (px - qx) * (az - qz)) * s;
        if (e0 >= 0 && e1 >= 0 && e2 >= 0) fn(i, j);
      }
    }
  };

  // --- triangles from the registered meshes
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const clip: number[][] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const minY = Math.min(a.y, b.y, c.y), maxY = Math.max(a.y, b.y, c.y);
    if (maxY < LO) return; // flat on the ground: paving, pool floors
    const h = ceilH(maxY);
    const mh = (ix: number, iz: number) => markH(ix, iz, h);
    line(a.x, a.z, b.x, b.z, mh); line(b.x, b.z, c.x, c.z, mh); line(c.x, c.z, a.x, a.z, mh);
    fill(a.x, a.z, b.x, b.z, c.x, c.z, mh);
    if (minY > HI) return; // all of it overhead
    // flat faces (plinth tops, ledges) don't block by themselves: the sides under them do
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = c.x - a.x, wy = c.y - a.y, wz = c.z - a.z;
    const ny = ux * wz - uz * wx, nl = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx) || 1;
    if (Math.abs(ny / nl) > 0.8) return;
    // clip to the body slab, then mark the outline (and the inside, for slanted faces)
    clip.length = 0;
    const pts = [[a.x, a.y, a.z], [b.x, b.y, b.z], [c.x, c.y, c.z]];
    const cut = (inp: number[][], lim: number, keepAbove: boolean) => {
      const out: number[][] = [];
      for (let i = 0; i < inp.length; i++) {
        const p = inp[i], q = inp[(i + 1) % inp.length];
        const pin = keepAbove ? p[1] >= lim : p[1] <= lim, qin = keepAbove ? q[1] >= lim : q[1] <= lim;
        if (pin) out.push(p);
        if (pin !== qin) { const t = (lim - p[1]) / (q[1] - p[1]); out.push([p[0] + (q[0] - p[0]) * t, lim, p[2] + (q[2] - p[2]) * t]); }
      }
      return out;
    };
    const poly = cut(cut(pts, LO, true), HI, false);
    if (poly.length < 2) return;
    for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; line(p[0], p[2], q[0], q[2], markW); }
    for (let i = 1; i + 1 < poly.length; i++) fill(poly[0][0], poly[0][2], poly[i][0], poly[i][2], poly[i + 1][0], poly[i + 1][2], markW);
  };
  for (const s of sources) {
    if (s.era !== "both" && s.era !== era) continue;
    const root = s.get();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || o.userData.noSolid) return;
      const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index, M = mesh.matrixWorld;
      const n = idx ? idx.count : pos.count;
      for (let k = 0; k < n; k += 3) {
        for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(pos, idx ? idx.getX(k + j) : k + j).applyMatrix4(M);
        tri(v[0], v[1], v[2]);
      }
    });
  }
  // --- trunks + footprints registered as shapes
  for (const c of circles) {
    if (c.era !== "both" && c.era !== era) continue;
    const r = Math.max(c.r, CELL * 0.5), h = ceilH(c.h);
    for (let j = cz(c.z - r); j <= cz(c.z + r); j++) for (let i = cx(c.x - r); i <= cx(c.x + r); i++) {
      const px = bx0 + (i + 0.5) * CELL, pz = bz0 + (j + 0.5) * CELL;
      if (Math.hypot(px - c.x, pz - c.z) <= r + CELL * 0.35) { markW(i, j); markH(i, j, h); }
    }
  }
  for (const p of polys) {
    if (p.era !== "both" && p.era !== era) continue;
    const h = ceilH(p.h), P = p.pts;
    const mw = (i: number, j: number) => { markW(i, j); markH(i, j, h); };
    for (let k = 0; k < P.length; k++) { const [ax, az] = P[k], [qx, qz] = P[(k + 1) % P.length]; line(ax, az, qx, qz, mw); }
    for (let k = 1; k + 1 < P.length; k++) fill(P[0][0], P[0][1], P[k][0], P[k][1], P[k + 1][0], P[k + 1][1], () => {});
  }
  // the bay
  for (let j = 0; j < nz; j++) { if (bz0 + (j + 1) * CELL > SHORE) break; for (let i = 0; i < nx; i++) wall[j * nx + i] = 1; }

  // --- what you can reach: flood from the grid's edge through cells with a little clearance around them
  // (so a crack between two walls doesn't leak into a building), then give back the cells next to walls
  const N = nx * nz, open = new Uint8Array(N);
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i;
    if (wall[k] | wall[k - 1] | wall[k + 1] | wall[k - nx] | wall[k + nx] | wall[k - nx - 1] | wall[k - nx + 1] | wall[k + nx - 1] | wall[k + nx + 1]) continue;
    open[k] = 1;
  }
  const reach = g.reach, q = new Int32Array(N);
  let head = 0, tail = 0;
  const seed = (k: number) => { if (open[k] && !reach[k]) { reach[k] = 1; q[tail++] = k; } };
  for (let i = 1; i < nx - 1; i++) { seed(nx + i); seed((nz - 2) * nx + i); }
  for (let j = 1; j < nz - 1; j++) { seed(j * nx + 1); seed(j * nx + nx - 2); }
  while (head < tail) {
    const k = q[head++];
    seed(k - 1); seed(k + 1); seed(k - nx); seed(k + nx);
  }
  // cells hugging a wall: reachable if a neighbor is, and not a wall themselves
  const extra: number[] = [];
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i;
    if (reach[k] || wall[k]) continue;
    if (reach[k - 1] | reach[k + 1] | reach[k - nx] | reach[k + nx] | reach[k - nx - 1] | reach[k - nx + 1] | reach[k + nx - 1] | reach[k + nx + 1]) extra.push(k);
  }
  for (const k of extra) reach[k] = 2; // 2 = reachable but tight
  // the grid's own edge row counts as open ground
  for (let i = 0; i < nx; i++) { if (!wall[i]) reach[i] = 1; if (!wall[(nz - 1) * nx + i]) reach[(nz - 1) * nx + i] = 1; }
  for (let j = 0; j < nz; j++) { if (!wall[j * nx]) reach[j * nx] = 1; if (!wall[j * nx + nx - 1]) reach[j * nx + nx - 1] = 1; }
  return g;
}

let solidEra: SolidEra = "1915";
export const setSolidEra = (e: SolidEra) => { solidEra = e; };
export const getSolidEra = () => solidEra;
// nothing gets built until the scene says every source is registered: an early caller (the minimap mounts
// before the 3d chunk) gets an empty grid, not cached, instead of a half-built one that sticks
let ready = false;
const EMPTY: Grid = { x0: 0, z0: 0, nx: 0, nz: 0, wall: new Uint8Array(0), reach: new Uint8Array(0), hgt: new Uint8Array(0) };
const listeners = new Set<() => void>();
export const onGridsBuilt = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export function grid(era: SolidEra = solidEra) {
  if (!ready) return EMPTY;
  return (grids[era] ??= makeGrid(era));
}
// build both up front (title screen) so an era switch never waits on it
export function buildGrids() {
  ready = true;
  grid("1915"); grid("2026");
  for (const fn of listeners) fn();
}
export const gridsBuilt = () => !!grids["1915"] && !!grids["2026"];

// cell lookups. outside the grid: open ground, or the bay north of the shore
function cellAt(g: Grid, x: number, z: number) {
  const i = Math.floor((x - g.x0) / CELL), j = Math.floor((z - g.z0) / CELL);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return -1;
  return j * g.nx + i;
}
const water = (z: number) => z < SHORE;

// is this spot inside something (a building, walled-in ground, the bay)?
export function solidAt(x: number, z: number, era: SolidEra = solidEra) {
  const g = grid(era), k = cellAt(g, x, z);
  if (k < 0) return water(z);
  return g.wall[k] === 1 || g.reach[k] === 0;
}
// how high is whatever covers this spot (0 = open ground)
export function topAt(x: number, z: number, era: SolidEra = solidEra) {
  const g = grid(era), k = cellAt(g, x, z);
  if (k < 0) return 0;
  return g.wall[k] === 1 || g.reach[k] === 0 ? g.hgt[k] : 0;
}

// distance to the nearest solid cell taller than minH, out to pad (negative = inside one)
export function distance(x: number, z: number, minH = 0, pad = 6) {
  const g = grid(), k = cellAt(g, x, z);
  if (k >= 0 && (g.wall[k] === 1 || g.reach[k] === 0) && g.hgt[k] > minH) return -CELL * 0.5;
  if (k < 0 && water(z) && minH < 0.4) return -CELL * 0.5;
  let best = pad;
  const r = Math.ceil(pad / CELL), i0 = Math.floor((x - g.x0) / CELL), j0 = Math.floor((z - g.z0) / CELL);
  for (let dj = -r; dj <= r; dj++) {
    const j = j0 + dj; if (j < 0 || j >= g.nz) continue;
    for (let di = -r; di <= r; di++) {
      const i = i0 + di; if (i < 0 || i >= g.nx) continue;
      const kk = j * g.nx + i;
      if (!(g.wall[kk] === 1 || g.reach[kk] === 0) || g.hgt[kk] <= minH) continue;
      const qx = Math.max(g.x0 + i * CELL, Math.min(x, g.x0 + (i + 1) * CELL)), qz = Math.max(g.z0 + j * CELL, Math.min(z, g.z0 + (j + 1) * CELL));
      const d = Math.hypot(x - qx, z - qz);
      if (d < best) best = d;
    }
  }
  if (minH < 0.4 && z - SHORE < best) best = Math.max(0, z - SHORE);
  return best;
}

export const inside = (x: number, z: number) => solidAt(x, z);

// roofs over halls you can walk into: the grid only knows walls, so a flyer needs to be told the hall has a lid
type Roof = { era: SolidEra | "both"; x0: number; z0: number; x1: number; z1: number; lo: number; hi: number; poly?: number[][] };
const roofs: Roof[] = [];
export function addRoof(era: SolidEra | "both", x0: number, z0: number, x1: number, z1: number, lo: number, hi: number) { roofs.push({ era, x0, z0, x1, z1, lo, hi }); }
// a roof over any footprint (the fine arts gallery is a crescent)
export function addRoofPoly(era: SolidEra | "both", poly: number[][], lo: number, hi: number) {
  const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
  roofs.push({ era, x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs), lo, hi, poly });
}
const inPoly = (p: number[][], x: number, z: number) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
};
export function roofAt(x: number, z: number, era: SolidEra = solidEra) {
  for (const r of roofs) if ((r.era === "both" || r.era === era) && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && (!r.poly || inPoly(r.poly, x, z))) return r;
  return null;
}

// push a circle of radius r out of every solid cell it overlaps. minY: only cells taller than this block
// (walking: 0; flying: your height). returns the corrected position
export function resolve(x: number, z: number, r: number, minY = -1): [number, number] {
  const g = grid();
  for (let it = 0; it < 4; it++) {
    let moved = false;
    const i0 = Math.floor((x - r - g.x0) / CELL), i1 = Math.floor((x + r - g.x0) / CELL);
    const j0 = Math.floor((z - r - g.z0) / CELL), j1 = Math.floor((z + r - g.z0) / CELL);
    let bestD = r, px = 0, pz = 0;
    for (let j = j0; j <= j1; j++) {
      if (j < 0 || j >= g.nz) continue;
      for (let i = i0; i <= i1; i++) {
        if (i < 0 || i >= g.nx) continue;
        const k = j * g.nx + i;
        const solid = minY < 0 ? g.wall[k] === 1 : (g.wall[k] === 1 || g.reach[k] === 0) && g.hgt[k] > minY;
        if (!solid) continue;
        const ax = g.x0 + i * CELL, az = g.z0 + j * CELL;
        const qx = Math.max(ax, Math.min(x, ax + CELL)), qz = Math.max(az, Math.min(z, az + CELL));
        let dx = x - qx, dz = z - qz, d = Math.hypot(dx, dz);
        if (d < 1e-6) { // center inside the cell: out through the nearest side
          const l = x - ax, rr = ax + CELL - x, t = z - az, b = az + CELL - z, m = Math.min(l, rr, t, b);
          dx = m === l ? -1 : m === rr ? 1 : 0; dz = m === t ? -1 : m === b ? 1 : 0; d = -m;
        } else { dx /= d; dz /= d; }
        if (d < bestD) { bestD = d; px = dx; pz = dz; }
      }
    }
    if (bestD < r) { x += px * (r - bestD + 1e-3); z += pz * (r - bestD + 1e-3); moved = true; }
    if (minY < 0.4 && z < SHORE + r) { z = SHORE + r; moved = true; }
    if (!moved) break;
  }
  return [x, z];
}

// is this a fine place to stand (reachable, a little room around it, not the bay)?
export function safeAt(x: number, z: number, era: SolidEra = solidEra) {
  if (water(z + 0.5)) return false;
  const g = grid(era), k = cellAt(g, x, z);
  if (k < 0) return true;
  const i = k % g.nx, j = (k / g.nx) | 0;
  if (g.reach[k] !== 1 || g.wall[k]) return false;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const ii = i + di, jj = j + dj;
    if (ii < 0 || jj < 0 || ii >= g.nx || jj >= g.nz) continue;
    if (g.wall[jj * g.nx + ii]) return false;
  }
  return true;
}

// nearest place you can stand: a breadth-first walk out from (x, z). null if nothing within maxR
export function nearestSafe(x: number, z: number, era: SolidEra = solidEra, maxR = 400): { x: number; z: number } | null {
  if (safeAt(x, z, era)) return { x, z };
  const g = grid(era);
  const i0 = Math.floor((x - g.x0) / CELL); let j0 = Math.floor((z - g.z0) / CELL);
  if (i0 < 0 || j0 < 0 || i0 >= g.nx || j0 >= g.nz) { // outside the grid: only the bay can be in the way
    return { x, z: Math.max(z, SHORE + 2) };
  }
  if (water(z)) { j0 = Math.max(j0, Math.ceil((SHORE + 2 - g.z0) / CELL)); }
  const maxC = Math.ceil(maxR / CELL);
  // rings of growing radius (cheap and exact enough: we pick the closest safe cell on the first ring that has one)
  for (let r = 1; r <= maxC; r++) {
    let best = -1, bd = Infinity;
    for (let dj = -r; dj <= r; dj++) {
      const step = Math.abs(dj) === r ? 1 : 2 * r;
      for (let di = -r; di <= r; di += step) {
        const i = i0 + di, j = j0 + dj;
        if (i < 1 || j < 1 || i >= g.nx - 1 || j >= g.nz - 1) continue;
        const px = g.x0 + (i + 0.5) * CELL, pz = g.z0 + (j + 0.5) * CELL;
        if (!safeAt(px, pz, era)) continue;
        const d = Math.hypot(px - x, pz - z);
        if (d < bd) { bd = d; best = j * g.nx + i; }
      }
    }
    if (best >= 0) {
      const i = best % g.nx, j = (best / g.nx) | 0;
      return { x: g.x0 + (i + 0.5) * CELL, z: g.z0 + (j + 0.5) * CELL };
    }
  }
  return null;
}

// dev probe hook
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") (window as unknown as { __solid: unknown }).__solid = { grid, solidAt, topAt, nearestSafe, safeAt, CELL };
