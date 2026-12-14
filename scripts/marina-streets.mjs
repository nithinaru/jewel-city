// adds street fronts + street trees to lib/marina.json (run after build-world.mjs).
// f[i] = edge indices of building i that face open ground (a street, a yard, the green): those get bays + garages.
// t = [x, z, size] street trees on the sidewalks in front of those edges
import fs from "node:fs";

const M = JSON.parse(fs.readFileSync("lib/marina.json", "utf8"));
const B = M.b.map(([h, ...xy]) => { const p = []; for (let i = 0; i < xy.length; i += 2) p.push([xy[i], xy[i + 1]]); return { h, p }; });

const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const CELL = 20, grid = new Map();
B.forEach((b, i) => {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [x, z] of b.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) {
    const k = gx + "," + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
  }
});
const solid = (x, z) => { for (const i of grid.get(Math.floor(x / CELL) + "," + Math.floor(z / CELL)) ?? []) if (inPoly(x, z, B[i].p)) return true; return false; };
const clear = (x, z, r) => !solid(x, z) && [0, 1, 2, 3, 4, 5, 6, 7].every((k) => !solid(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r));

// fair stuff that stays in 2026 (fine arts) + where the 2026 start looks at the bridge: no trees there
const W = JSON.parse(fs.readFileSync("lib/world.json", "utf8"));
const [rx, rz] = W.fineArts.rotunda;

// real streets (overture segments), same projection as build-world.mjs
const fp = JSON.parse(fs.readFileSync("data/ppie_footprints.geojson", "utf8"));
const LAT0 = 37.80292, LON0 = -122.4484, MLAT = 111132, MLON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const toM = (lat, lon) => [(lon - LON0) * MLON, (lat - LAT0) * MLAT];
const axis = (fp.properties.fair_axis_deg * Math.PI) / 180;
const tw = fp.features.find((x) => x.properties.id === "tower_of_jewels").properties.rect_m.center_ll;
const [tx, ty] = toM(tw[0], tw[1]);
const toW = (lat, lon) => { const [x, y] = toM(lat, lon), dx = x - tx, dy = y - ty, c = Math.cos(-axis), s = Math.sin(-axis); return [dx * c - dy * s, -(dx * s + dy * c)]; };
const ROADS = new Set(["residential", "tertiary", "secondary", "primary", "trunk", "unclassified", "service"]);
const segs = [], SC = 30, sgrid = new Map();
for (const ft of JSON.parse(fs.readFileSync("data/raw/overture_segments.geojson", "utf8")).features) {
  if (ft.properties.subtype !== "road" || !ROADS.has(ft.properties.class) || ft.geometry.type !== "LineString") continue;
  const pts = ft.geometry.coordinates.map(([lon, lat]) => toW(lat, lon));
  for (let k = 0; k < pts.length - 1; k++) {
    const sgi = segs.push([...pts[k], ...pts[k + 1]]) - 1, [ax, az, bx, bz] = segs[sgi];
    for (let gx = Math.floor(Math.min(ax, bx) / SC) - 1; gx <= Math.floor(Math.max(ax, bx) / SC) + 1; gx++) for (let gz = Math.floor(Math.min(az, bz) / SC) - 1; gz <= Math.floor(Math.max(az, bz) / SC) + 1; gz++) {
      const key = gx + "," + gz; if (!sgrid.has(key)) sgrid.set(key, []); sgrid.get(key).push(sgi);
    }
  }
}
const roadDist = (x, z) => {
  let d = 1e9;
  for (const i of sgrid.get(Math.floor(x / SC) + "," + Math.floor(z / SC)) ?? []) {
    const [ax, az, bx, bz] = segs[i], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
    d = Math.min(d, Math.hypot(x - ax - ex * u, z - az - ez * u));
  }
  return d;
};
console.log("road segments", segs.length);

const f = [], t = [];
const treeOK = (x, z) => t.every(([a, b]) => Math.hypot(a - x, b - z) > 7.5) && Math.hypot(x - rx, z - rz) > 110 && z > -370;
B.forEach((b, i) => {
  let p = b.p, area = 0;
  for (let k = 0; k < p.length; k++) { const [ax, az] = p[k], [bx, bz] = p[(k + 1) % p.length]; area += ax * bz - bx * az; }
  const ccw = area > 0; // same flip Marina.tsx does, so edge k means the same edge there
  if (!ccw) p = [...p].reverse();
  const fronts = [];
  for (let k = 0; k < p.length; k++) {
    const [ax, az] = p[k], [bx, bz] = p[(k + 1) % p.length];
    const ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
    if (L < 4) continue;
    const nx = ez / L, nz = -ex / L; // outward for this winding
    const open = [0.2, 0.5, 0.8].every((s) => !solid(ax + ex * s + nx * 3, az + ez * s + nz * 3) && !solid(ax + ex * s + nx * 7, az + ez * s + nz * 7));
    // a street front: open ground, and a real road centerline within ~18 m of the facade
    const street = [4, 8, 12, 16].some((o) => roadDist(ax + ex * 0.5 + nx * o, az + ez * 0.5 + nz * o) < 3.5);
    if (!open || !street) continue;
    fronts.push(k);
    // sidewalk trees ~3.6 m out from the facade, one per ~9 m of frontage
    for (let s = 4.5; s < L - 2; s += 9) {
      const x = ax + (ex * s) / L + nx * 3.6, z = az + (ez * s) / L + nz * 3.6;
      if (clear(x, z, 2.2) && treeOK(x, z) && roadDist(x, z) > 4.5) t.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round((0.75 + ((i * 37 + k * 11) % 10) / 20) * 100) / 100]);
    }
  }
  f.push(fronts);
});
M.f = f; M.t = t;
fs.writeFileSync("lib/marina.json", JSON.stringify(M));
console.log("buildings", B.length, "with a street front", f.filter((x) => x.length).length, "trees", t.length);
