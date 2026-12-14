// 2026 street name signs: overture road names → lib/streetnames.json, one sign per named street every ~180 m,
// placed on the corner of a crossing so it reads like a real blade sign. same projection as roads.mjs
import fs from "node:fs";
const fp = JSON.parse(fs.readFileSync("data/ppie_footprints.geojson", "utf8"));
const LAT0 = 37.80292, LON0 = -122.4484, MLAT = 111132, MLON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const toM = (lat, lon) => [(lon - LON0) * MLON, (lat - LAT0) * MLAT];
const axis = (fp.properties.fair_axis_deg * Math.PI) / 180;
const tw = fp.features.find((x) => x.properties.id === "tower_of_jewels").properties.rect_m.center_ll;
const [tx, ty] = toM(tw[0], tw[1]);
export const toW = (lat, lon) => { const [x, y] = toM(lat, lon), dx = x - tx, dy = y - ty, c = Math.cos(-axis), s = Math.sin(-axis); return [dx * c - dy * s, -(dx * s + dy * c)]; };
const B = { x: -60, z: -80, r: 680 };
const ok = { primary: 1, secondary: 1, tertiary: 1, residential: 1, trunk: 1 };
const byName = new Map();
for (const ft of JSON.parse(fs.readFileSync("data/raw/overture_segments.geojson", "utf8")).features) {
  const p = ft.properties, name = p.names?.primary;
  if (!name || p.subtype !== "road" || !ok[p.class] || ft.geometry.type !== "LineString") continue;
  const pts = ft.geometry.coordinates.map(([lon, lat]) => toW(lat, lon));
  if (!byName.has(name)) byName.set(name, []);
  byName.get(name).push(pts);
}
const out = [];
for (const [name, lines] of byName) {
  let lastAt = [];
  for (const pts of lines) for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
    for (let t = 0; t < L; t += 30) {
      const x = ax + ((bx - ax) * t) / L, z = az + ((bz - az) * t) / L;
      if (Math.hypot(x - B.x, z - B.z) > B.r) continue;
      if (lastAt.some(([px, pz]) => Math.hypot(px - x, pz - z) < 180)) continue;
      lastAt.push([x, z]);
      out.push([name, Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round(Math.atan2(bx - ax, bz - az) * 100) / 100]);
    }
  }
}
fs.writeFileSync("lib/streetnames.json", JSON.stringify({ note: "overture road names, scene meters: [name, x, z, heading]", s: out }));
console.log("signs", out.length, [...new Set(out.map((o) => o[0]))].join(", "));
const P = { "Marina Green": [37.80668056, -122.43913056], "Wave Organ": [37.80861111, -122.44027778], "Golden Gate Yacht Club": [37.80771944, -122.44260278], "Fort Mason": [37.80777778, -122.42972222], "Crissy Field": [37.8042, -122.4597], "Letterman Digital Arts Center": [37.79981, -122.44926], "Marina District": [37.803, -122.436] };
for (const [k, [la, lo]] of Object.entries(P)) { const [x, z] = toW(la, lo); console.log(k, x.toFixed(0), z.toFixed(0), "border", (Math.hypot(x - B.x, z - B.z)).toFixed(0)); }
