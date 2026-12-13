import world from "./world.json";
import marina from "./marina.json";

// 2d footprints you can't walk (or put the camera) through. polygons + circles in scene meters, each with a
// height (low copings block walking but not the camera) and the era it exists in
export type Era3 = "1915" | "2026" | "both";
type Base = { h: number; era: Era3; x0: number; z0: number; x1: number; z1: number };
export type Poly = Base & { kind: "poly"; pts: [number, number][] };
export type Circle = Base & { kind: "circle"; x: number; z: number; r: number };
export type Collider = Poly | Circle;

const FT = 0.3048;
const all: Collider[] = [];

function poly(pts: [number, number][], h: number, era: Era3 = "1915") {
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  all.push({ kind: "poly", pts, h, era, x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) });
}
function rect(cx: number, cz: number, w: number, d: number, h: number, era: Era3 = "1915") {
  poly([[cx - w / 2, cz - d / 2], [cx + w / 2, cz - d / 2], [cx + w / 2, cz + d / 2], [cx - w / 2, cz + d / 2]], h, era);
}
function circle(x: number, z: number, r: number, h: number, era: Era3 = "1915") {
  all.push({ kind: "circle", x, z, r, h, era, x0: x - r, z0: z - r, x1: x + r, z1: z + r });
}

// --- 1915, mirroring what components/world/* actually builds
for (const p of world.palaces) rect(p.x, p.z, p.w + 1.6, p.d + 1.6, 21); // horticulture too: Palaces builds a hall there
{ // horticulture: hall + big rotunda + the ring of small domes
  const [x, z] = world.horticulture.pos, [L, D] = world.horticulture.size, R = world.horticulture.domeD / 2;
  rect(x, z, L, D * 0.8, 13);
  circle(x, z, R + 4.5, 20);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; circle(x + Math.cos(a) * (R + 12), z + Math.sin(a) * (R + 6) * 0.9, 5, 14); }
}
{ // festival hall
  const [x, z] = world.festivalHall.pos, R = world.festivalHall.domeD / 2;
  rect(x, z, 92, 80, 19);
  circle(x, z, R + 2, 26);
}
{ // court of the universe arches: two thick walls each, you walk through the vault
  const { x: cx, z: cz, r } = world.court;
  const wd = 60 * FT, ln = 127 * FT;
  for (const s of [-1, 1]) for (const e of [-1, 1]) rect(cx + s * (r + wd / 2) + e * (wd / 2 - 1.2), cz, 2.4, ln, 40);
}
{ // palace of fine arts: the gallery crescent + the rotunda's 8 piers (walk in between them)
  poly(world.fineArts.ring as [number, number][], 17, "both");
  const [rx, rz] = world.fineArts.rotunda, R = world.fineArts.rotundaD / 2;
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; rect(rx + Math.cos(a) * (R - 3), rz + Math.sin(a) * (R - 3), 5, 5, 30, "both"); }
}
{ // tower of jewels: two solid piers either side of the arch, the coupled columns, the flanking colonnades
  const W = 38.1, archW = 18.288, pier = (W - archW) / 2;
  for (const sx of [1, -1]) rect(sx * (archW / 2 + pier / 2), 0, pier + 1.2, W + 1.2, 44);
  for (const sz of [1, -1]) for (const sx of [1, -1]) for (const off of [1.6, 4.1]) circle(sx * (archW / 2 + off + 0.6), sz * (W / 2 + 0.9), 1.1, 30);
  const wingLen = 48, wingD = 14;
  for (const sx of [1, -1]) {
    const cx = sx * (W / 2 + wingLen / 2);
    rect(cx, -wingD / 2 + 0.6, wingLen, 0.8, 12); // back wall, court side
    for (let k = 0; k < 14; k++) for (const sz of [1, -1]) circle(cx - wingLen / 2 + 1.7 + k * ((wingLen - 3.4) / 13), sz * wingD / 2, 0.6, 12);
  }
}
{ // south gardens: pools, balustrades, fountains, the cypress hedge (same numbers as Gardens.tsx)
  const FZ = world.southFacadeZ, z0 = FZ + 34, z1 = z0 + world.southGardens.size[1];
  const fz = z0 + world.southGardens.size[1] * 0.45, [L, Wd] = world.southGardens.pools, GAP = 30;
  for (const s of [-1, 1]) {
    const cx = s * (GAP + L / 2);
    rect(cx, fz, L + 2.4, Wd + 2.4, 0.5);
    circle(cx + s * (L / 2 + 6), fz, 4.8, 5);
    for (const e of [-1, 1]) rect(cx, fz + e * (Wd / 2 + 8.2), L + 18, 0.8, 1.2);
  }
  circle(0, fz, 16, 1.1);
  rect(-20, z1 + 7.5, 520, 3, 6.1);
}

// the bay: water past the marina shore (Context's water plane starts at z = -440). low, so the camera passes
rect(0, -440 - 2000, 8000, 4000 - 4, 0.4, "both");

// --- 2026: every marina building footprint (same data Marina.tsx extrudes), solid only in 2026
for (const [h, ...xy] of marina.b as number[][]) {
  const pts: [number, number][] = [];
  for (let i = 0; i < xy.length; i += 2) pts.push([xy[i], xy[i + 1]]);
  poly(pts, h, "2026");
}

// the soft edge of the world: haze starts at r0, you can never get past r1 (see SPEC "Test hooks")
export const BORDER = { x: -60, z: -80, r0: 690, r1: 830 };

// --- spatial grid so lookups stay cheap once the 2026 buildings are in
const CELL = 40;
const grid = new Map<string, number[]>();
function index(i: number) {
  const c = all[i];
  for (let gx = Math.floor(c.x0 / CELL); gx <= Math.floor(c.x1 / CELL); gx++)
    for (let gz = Math.floor(c.z0 / CELL); gz <= Math.floor(c.z1 / CELL); gz++) {
      const k = gx + "," + gz;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k)!.push(i);
    }
}
all.forEach((_, i) => index(i));

let treesIn = false;
// trunks, masts, lamp posts: registered once by whoever builds them
export function addTrunks(list: [number, number, number][], h = 4) {
  if (treesIn) return;
  for (const [x, z, r] of list) { circle(x, z, r, h); index(all.length - 1); }
}
export const trunksDone = () => { treesIn = true; };

export function addColliders(list: { pts: [number, number][]; h: number; era: Era3 }[]) {
  for (const c of list) { poly(c.pts, c.h, c.era); index(all.length - 1); }
}

// which era's colliders are solid right now (flips at the middle of the morph)
let solidEra: "1915" | "2026" = "1915";
export const setSolidEra = (e: "1915" | "2026") => { solidEra = e; };
const active = (c: Collider) => c.era === "both" || c.era === solidEra;

const seen = new Set<number>();
function near(x: number, z: number, pad: number, fn: (c: Collider) => void) {
  seen.clear();
  for (let gx = Math.floor((x - pad) / CELL); gx <= Math.floor((x + pad) / CELL); gx++)
    for (let gz = Math.floor((z - pad) / CELL); gz <= Math.floor((z + pad) / CELL); gz++) {
      const l = grid.get(gx + "," + gz);
      if (!l) continue;
      for (const i of l) {
        if (seen.has(i)) continue;
        seen.add(i);
        const c = all[i];
        if (!active(c) || x < c.x0 - pad || x > c.x1 + pad || z < c.z0 - pad || z > c.z1 + pad) continue;
        fn(c);
      }
    }
}

// signed distance to one collider (negative inside) and the outward direction
function sd(c: Collider, x: number, z: number): [number, number, number] {
  if (c.kind === "circle") {
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1e-6;
    return [d - c.r, dx / d, dz / d];
  }
  let best = Infinity, nx = 0, nz = 0, inside = false;
  const p = c.pts;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[j], [bx, bz] = p[i];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
    const qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(x - qx, z - qz);
    if (d < best) { best = d; nx = (x - qx) / (d || 1e-6); nz = (z - qz) / (d || 1e-6); }
  }
  return inside ? [-best, -nx, -nz] : [best, nx, nz];
}

// distance to the nearest solid thing taller than minH (negative = inside)
export function distance(x: number, z: number, minH = 0, pad = 6) {
  let best = pad;
  near(x, z, pad, (c) => { if (c.h > minH) best = Math.min(best, sd(c, x, z)[0]); });
  return best;
}

export const inside = (x: number, z: number) => distance(x, z, 0, 1) < 0;

// push a circle of radius r out of everything it overlaps. returns the corrected position
export function resolve(x: number, z: number, r: number): [number, number] {
  for (let it = 0; it < 4; it++) {
    let moved = false;
    near(x, z, r + 0.5, (c) => {
      const [d, nx, nz] = sd(c, x, z);
      if (d < r) { x += nx * (r - d); z += nz * (r - d); moved = true; }
    });
    if (!moved) break;
  }
  return [x, z];
}
