import marina from "./marina.json";
import { addSolidCircles, addSolidPolys } from "./solid";

// collision lives in lib/solid.ts now (built from the real geometry). this keeps the old entry points
export { distance, inside, resolve, setSolidEra, solidAt, topAt, nearestSafe, safeAt, buildGrids, gridsBuilt, roofAt } from "./solid";

// the soft edge of the world: haze starts at r0, you can never get past r1 (see SPEC "Test hooks")
export const BORDER = { x: -60, z: -80, r0: 690, r1: 830 };

// 2026 street trees (same list Marina plants)
addSolidCircles("2026", (marina as unknown as { t: [number, number, number][] }).t.map(([x, z, s]) => [x, z, 0.3 * s] as [number, number, number]), 5);

let treesIn = false;
// trunks, masts, lamp posts that live on instanced meshes (the grid only reads merged meshes)
export function addTrunks(list: [number, number, number][], h = 4) {
  if (treesIn) return;
  addSolidCircles("1915", list, h);
}
export const trunksDone = () => { treesIn = true; };
export function addColliders(list: { pts: [number, number][]; h: number; era: "1915" | "2026" | "both" }[]) {
  for (const c of list) addSolidPolys(c.era, [{ pts: c.pts, h: c.h }]);
}
