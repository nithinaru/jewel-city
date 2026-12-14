import world from "./world.json";

// where the v3 card spots sit (shared by the cards, the map pins and the world builders)
const FT = 0.3048;
const tp = world.palaces.find((p) => p.id === "palace_of_transportation")!;
const SF = world.southFacadeZ, SG = world.southGardens.size[1];
export const SPOT3 = {
  transportation: { x: tp.x, z: tp.z, w: tp.w, d: tp.d },
  energy: { x: 0, z: SF + 34 + SG * 0.45 }, // matches GARDEN.fountain
  column: { x: world.court.x * 0.5, z: -1200 * FT }, // "from the Tower of Jewels to the Column of Progress, it is nearly twelve hundred feet" (cheney)
  pennsylvania: { x: -712, z: 40 }, // with the state buildings, west of the fine arts
};
type Shape = { kind: "rect"; x: number; z: number; hw: number; hd: number } | { kind: "circle"; x: number; z: number; r: number };
export const V3_SPOTS: Record<string, Shape> = {
  ford_line: { kind: "rect", x: tp.x, z: tp.z, hw: tp.w / 2 - 8, hd: tp.d / 2 - 8 }, // inside the hall
  fountain_of_energy: { kind: "circle", x: SPOT3.energy.x, z: SPOT3.energy.z, r: 17 },
};
// cards for things that are built in a later step get their spot when they exist
export const LATER: Record<string, Shape> = {
  column_of_progress: { kind: "circle", x: SPOT3.column.x, z: SPOT3.column.z, r: 8 },
  liberty_bell: { kind: "rect", x: SPOT3.pennsylvania.x, z: SPOT3.pennsylvania.z, hw: 22, hd: 14 },
};
