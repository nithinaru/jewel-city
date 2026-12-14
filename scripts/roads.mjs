// real 2026 streets for the map + the street geometry: overture road segments → lib/roads.json
// r = [[class, x0, z0, x1, z1, ...], ...] in scene meters (same projection as build-world.mjs), clipped to the world
import fs from "node:fs";
const fp = JSON.parse(fs.readFileSync("data/ppie_footprints.geojson", "utf8"));
const LAT0 = 37.80292, LON0 = -122.4484, MLAT = 111132, MLON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const toM = (lat, lon) => [(lon - LON0) * MLON, (lat - LAT0) * MLAT];
const axis = (fp.properties.fair_axis_deg * Math.PI) / 180;
const tw = fp.features.find((x) => x.properties.id === "tower_of_jewels").properties.rect_m.center_ll;
const [tx, ty] = toM(tw[0], tw[1]);
const toW = (lat, lon) => { const [x, y] = toM(lat, lon), dx = x - tx, dy = y - ty, c = Math.cos(-axis), s = Math.sin(-axis); return [dx * c - dy * s, -(dx * s + dy * c)]; };
const CLS = { primary: 0, secondary: 0, trunk: 0, tertiary: 1, residential: 2, unclassified: 2, service: 3 };
const B = { x: -60, z: -80, r: 900 };
const out = [];
for (const ft of JSON.parse(fs.readFileSync("data/raw/overture_segments.geojson", "utf8")).features) {
  const p = ft.properties;
  if (p.subtype !== "road" || !(p.class in CLS) || ft.geometry.type !== "LineString") continue;
  const pts = ft.geometry.coordinates.map(([lon, lat]) => toW(lat, lon));
  if (!pts.some(([x, z]) => Math.hypot(x - B.x, z - B.z) < B.r)) continue;
  const row = [CLS[p.class]];
  for (const [x, z] of pts) row.push(Math.round(x * 10) / 10, Math.round(z * 10) / 10);
  out.push(row);
}
fs.writeFileSync("lib/roads.json", JSON.stringify({ note: "overture road segments (incl. openstreetmap), scene meters. class 0 major, 1 tertiary, 2 residential, 3 service", r: out }));
console.log("roads", out.length, (fs.statSync("lib/roads.json").size / 1024).toFixed(0) + " KB");
