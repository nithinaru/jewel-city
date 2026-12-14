import facts from "@/data/facts.json";
import world from "./world.json";
import { POI_2026, V3_SPOTS } from "./spots3";

// which hero landmark you're standing near: within 25 m of its footprint shows the card, 32 m hides it
const SHOW = 25, HIDE = 32;
type Shape = { kind: "rect"; x: number; z: number; hw: number; hd: number } | { kind: "circle"; x: number; z: number; r: number } | { kind: "poly"; pts: number[][] };
const FT = 0.3048;
const SHAPES: Record<string, Shape> = {
  tower_of_jewels: { kind: "rect", x: world.tower.x, z: world.tower.z, hw: 19, hd: 19 },
  palace_of_fine_arts: { kind: "poly", pts: world.fineArts.ring as number[][] },
  palace_of_horticulture: { kind: "rect", x: world.horticulture.pos[0], z: world.horticulture.pos[1], hw: world.horticulture.size[0] / 2, hd: world.horticulture.size[1] / 2 },
  festival_hall: { kind: "rect", x: world.festivalHall.pos[0], z: world.festivalHall.pos[1], hw: 46, hd: 40 },
  court_of_the_universe: { kind: "circle", x: world.court.x, z: world.court.z, r: world.court.r + (60 * FT) / 2 },
  ...V3_SPOTS,
  ...POI_2026,
};

function dist(s: Shape, x: number, z: number) {
  if (s.kind === "circle") return Math.hypot(x - s.x, z - s.z) - s.r;
  if (s.kind === "rect") {
    const dx = Math.abs(x - s.x) - s.hw, dz = Math.abs(z - s.z) - s.hd;
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
  }
  let best = Infinity, inside = false;
  const p = s.pts;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[j], [bx, bz] = p[i];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
    best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return inside ? -best : best;
}

type L = { name: string; eras: string[]; card?: { text: string; photo: string | null; source?: string; then_now?: string } };
const SRC = facts.sources as unknown as Record<string, { title: string; author: string }>;
const LM = facts.landmarks as unknown as Record<string, L>;
export const cardEras = (id: string) => LM[id]?.eras ?? [];
export const CARD_IDS = Object.keys(SHAPES).filter((id) => LM[id]?.card);
export const cardFor = (id: string) => {
  const c = LM[id].card!, s = c.source ? SRC[c.source] : undefined;
  // cards without an archive photo still say where the line comes from
  return { name: LM[id].name, ...c, cite: !c.photo && s ? `${s.author}, ${s.title}` : null };
};

// keeps the current card until you're clearly away from it, so it doesn't flicker at the edge
export function nearestCard(x: number, z: number, era: string, current: string | null) {
  if (current && LM[current].eras.includes(era) && dist(SHAPES[current], x, z) < HIDE) return current;
  let best: string | null = null, bd = SHOW;
  for (const id of CARD_IDS) {
    if (!LM[id].eras.includes(era)) continue;
    const d = dist(SHAPES[id], x, z);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}

// hero landmarks that exist in an era, with a point to put a map pin on
export function landmarksFor(era: string) {
  return Object.keys(SHAPES).filter((id) => LM[id]?.eras.includes(era)).map((id) => {
    const s = SHAPES[id];
    const c = s.kind === "poly" ? { x: s.pts.reduce((a, p) => a + p[0], 0) / s.pts.length, z: s.pts.reduce((a, p) => a + p[1], 0) / s.pts.length } : { x: s.x, z: s.z };
    return { id, name: LM[id].name, ...c };
  });
}
