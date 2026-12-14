import world from "./world.json";
import { distance, BORDER } from "./colliders";

// ?spot= landing points: a clear patch near each hero landmark, facing it. centers match the landmark data
const ring = world.fineArts.ring as number[][];
const avg = (i: number) => ring.reduce((s, p) => s + p[i], 0) / ring.length;
// [x, z, distance out from the center, preferred side (radians, +z = south)]
export const SPOTS: Record<string, [number, number, number, number]> = {
  tower_of_jewels: [world.tower.x, world.tower.z, 46, Math.PI / 2],
  palace_of_fine_arts: [avg(0), avg(1), 80, 0],
  palace_of_horticulture: [world.horticulture.pos[0], world.horticulture.pos[1], 125, Math.PI / 2],
  festival_hall: [world.festivalHall.pos[0], world.festivalHall.pos[1], 98, Math.PI * 0.4],
  court_of_the_universe: [world.court.x, world.court.z, world.court.r * 0.45, Math.PI], // west side, facing the arch of the rising sun,
};

// hand-framed shots: the palace of fine arts from the south end of the lagoon, rotunda + its reflection,
// colonnade sweeping off to the left, sun from the side (golden hour comes in from the wsw)
const at = (x: number, z: number, tx: number, tz: number) => ({ x, z, yaw: Math.atan2(-(tx - x), -(tz - z)) });
const FRAMED: Record<string, { x: number; z: number; yaw: number }> = {
  palace_of_fine_arts: at(-528, -14, -624.5, -131.9),
  // inside the palace of transportation, at the head of the ford line, looking down it
  ford_line: at(124, -204.5, 150, -213),
  // in the fine arts galleries: the north room, looking down the line of doorways
  fine_arts_galleries: at(-625.9, 4.7, -652.6, -27.7),
  // under the horticulture dome, just in from the garden door, looking at the pool
  horticulture_dome: at(-349.5, 173.3 + 22, -349.5, 173.3),
};

// walks round the landmark from the preferred side until there's open ground (whatever era is solid)
export function findSpot(raw: string) {
  const id = raw.replace(/-/g, "_"); // ?spot=palace-of-fine-arts works too
  const f = FRAMED[id];
  if (f && distance(f.x, f.z, 0, 4) >= 1.5) return f;
  const s = SPOTS[id];
  if (!s) return null;
  const [cx, cz, R, a0] = s;
  for (let k = 0; k < 48; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 24);
    for (const r of [R, R * 0.85, R * 1.1]) {
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (Math.hypot(x - BORDER.x, z - BORDER.z) > BORDER.r0) continue;
      if (distance(x, z, 0, 4) < 1.5) continue;
      return { x, z, yaw: Math.atan2(-(cx - x), -(cz - z)) };
    }
  }
  return { x: cx + Math.cos(a0) * R, z: cz + Math.sin(a0) * R, yaw: a0 };
}

// the nearest clear, walkable patch to any point (map clicks, pins without a framed spot). keeps your heading
export function spotNear(x: number, z: number, yaw: number) {
  for (let r = 0; r < 60; r += 2) for (let k = 0; k < Math.max(1, r * 2); k++) {
    const a = (k / Math.max(1, r * 2)) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (Math.hypot(px - BORDER.x, pz - BORDER.z) > BORDER.r0) continue;
    if (distance(px, pz, 0, 4) >= 1.5) return { x: px, z: pz, yaw };
  }
  return null;
}
