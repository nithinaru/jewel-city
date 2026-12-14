import roads from "./roads.json";

// 2026 street furniture placed along the real road centerlines (lib/roads.json, from overture):
// streetlights on the sidewalk every ~32 m both sides, cars parked along the curb on the smaller streets.
// deterministic, so the ground shader's light pools land exactly under the lamps.
export const WIDTH = [16, 12, 10, 6]; // curb to curb by road class, meters
const R = (roads as unknown as { r: number[][] }).r;
function hash(n: number) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

export type Prop = { x: number; z: number; a: number; k: number }; // a = y rotation for the mesh, k = variant
let cache: { lamps: Prop[]; cars: Prop[] } | null = null;

export function streetProps() {
  if (cache) return cache;
  const lamps: Prop[] = [], cars: Prop[] = [];
  let id = 0;
  for (const r of R) {
    const cls = r[0], w = WIDTH[cls];
    if (cls === 3) continue; // service alleys: no lamps, no parking
    // walk the polyline at a fixed step, carrying leftover distance across segments
    let acc = 0, accCar = 0;
    const total = (() => { let L = 0; for (let i = 1; i + 3 < r.length; i += 2) L += Math.hypot(r[i + 2] - r[i], r[i + 3] - r[i + 1]); return L; })();
    let run = 0;
    for (let i = 1; i + 3 < r.length; i += 2) {
      const ax = r[i], az = r[i + 1], bx = r[i + 2], bz = r[i + 3];
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, a = Math.atan2(-uz, ux); // car +x along the street
      for (let s = 32 - acc; s < L; s += 32) {
        const d = run + s; if (d < 10 || total - d < 10) continue;
        for (const side of [-1, 1]) {
          const off = w / 2 + 1.3;
          lamps.push({ x: ax + ux * s + nx * off * side, z: az + uz * s + nz * off * side, a: Math.atan2(-nx * side, -nz * side), k: 0 }); // arm (+z) reaches over the street
        }
      }
      acc = (acc + L) % 32;
      if (cls >= 1) for (let s = 6.2 - accCar; s < L; s += 6.2) {
        const d = run + s; if (d < 14 || total - d < 14) continue;
        for (const side of [-1, 1]) {
          id++;
          if (hash(id) > 0.55) continue;
          const off = w / 2 - 1.15;
          cars.push({ x: ax + ux * s + nx * off * side, z: az + uz * s + nz * off * side, a: a + (side < 0 ? Math.PI : 0), k: Math.floor(hash(id * 3.3) * 1000) });
        }
      }
      accCar = (accCar + L) % 6.2;
      run += L;
    }
  }
  return (cache = { lamps, cars });
}
