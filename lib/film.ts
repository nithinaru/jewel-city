import * as THREE from "three";
import type { TimeKey } from "./look";
import { solidAt } from "./solid";
import { reelCamera, reelCharacter, reelEra, reelLights, type ReelShot } from "./reel";

// the launch reel: when a shot is active, the film functions below play it instead of the main film
let REEL: ReelShot | null = null;
export function setReel(s: ReelShot | null) { REEL = s; }
export const reelFov = () => REEL?.fov ?? 55;
export const reelClock = () => REEL?.clock ?? 0;
export const reelLook = () => REEL?.look;
export const reelLightsNow = (t: number) => (REEL ? reelLights(REEL, t) : undefined);

// ?film=1: a fixed 24 s shot for the launch video. everything on screen is a pure function of the film clock,
// so ?film=1&t=12.5 gives the same frame every run:
// low across the palace of fine arts lagoon in the 2026 marina at golden hour, the one building that's still
// there → the same shot morphs to 1915 (the stone goes from weathered to fresh paint, the fair's trees shrink
// back to saplings) → the fairgoer walks to the water and takes off at 7 s, the camera chases the glide up
// over the lagoon and east along the bay front over the palaces → the fairgoer peels off at 14 s while the
// camera swings round the tower → blue hour at 15.5 s, night at 18.5 s → it settles south-east of the tower
// looking north-west: floodlit tower, the scintillator beams, the bay and the golden gate strait behind
export const FILM_DURATION = 24;
export const MORPH_AT = 1.6, MORPH_LEN = 3.0;
export const TAKEOFF = 7, PEEL = 14;
const TIMES: [number, TimeKey, number][] = [[15.5, "blue", 2.2], [18.5, "night", 2.6]]; // [starts, look, blend s]

// [t, camera, look-at]. starts at the south end of the lagoon (the ?spot=palace-of-fine-arts view)
const KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [-524, 1.8, -4], [-624, 21, -132]],
  [2.5, [-526, 1.8, -7], [-624, 22, -132]],
  [5.0, [-528, 1.9, -10], [-622, 23, -130]],
  [7.0, [-530, 2.3, -14], [-605, 24, -120]],
  [8.5, [-540, 14, -52], [-575, 26, -125]],
  [9.5, [-532, 30, -98], [-420, 40, -130]],
  [11.5, [-410, 50, -125], [-220, 52, -70]],
  [13.5, [-250, 60, -60], [0, 60, 0]],
  [15.5, [-125, 66, 55], [0, 70, 0]],
  [18, [20, 70, 172], [0, 75, 0]],
  [21, [150, 70, 165], [0, 82, 0]],
  [24, [215, 72, 158], [0, 88, -10]],
];
const posCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k[1])), false, "centripetal");
const tgtCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k[2])), false, "centripetal");

const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

// curve parameter for a film time: linear between keys (the curve itself smooths the path)
function u(t: number) {
  const c = Math.min(FILM_DURATION, Math.max(0, t));
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [t0] = KEYS[i], [t1] = KEYS[i + 1];
    if (c <= t1) return (i + (c - t0) / (t1 - t0)) / (KEYS.length - 1);
  }
  return 1;
}

export function filmShot(t: number, pos: THREE.Vector3, target: THREE.Vector3) {
  if (REEL) { reelCamera(REEL, t, pos, target); return; }
  const k = u(t);
  posCurve.getPoint(k, pos);
  tgtCurve.getPoint(k, target);
  // during the glide the lens leans toward the flyer, so they stay in frame through the turns
  const w = smooth((t - TAKEOFF - 0.6) / 1.2) * (1 - smooth((t - PEEL + 0.6) / 1.2));
  if (w > 0) { const c = filmCharacter(t); if (c) target.lerp(c.pos, 0.55 * w); }
}

// where the E wave starts: under the camera the moment it fires
export function filmOrigin(pos: THREE.Vector3, tmp: THREE.Vector3) { filmShot(REEL ? REEL.morph?.at ?? 0 : MORPH_AT, pos, tmp); }

export function filmEra(t: number) {
  if (REEL) return reelEra(REEL, t);
  const p = (t - MORPH_AT) / MORPH_LEN;
  return { era: (t >= MORPH_AT ? "1915" : "2026") as "1915" | "2026", eraT: smooth(p) };
}

// which look we're in, which we came from, and how far through the blend (0..1, already eased)
export function filmTime(t: number): { time: TimeKey; from: TimeKey; k: number; settled: TimeKey } {
  if (REEL) return { time: REEL.time, from: REEL.time, k: 1, settled: REEL.time };
  let from: TimeKey = "golden", time: TimeKey = "golden", k = 1, settled: TimeKey = "golden";
  for (const [at, look, len] of TIMES) {
    if (t < at) break;
    from = time; time = look;
    k = smooth((t - at) / len);
    settled = k >= 1 ? look : from;
  }
  return { time, from, k, settled };
}

// where the fairgoer is: walking ahead of the camera, then gliding up the same line a little in front of it,
// then peeling off into a dive under the frame (gone by 13.5 s). null = not in the shot
const AHEAD = 0.16;
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
export function filmCharacter(t: number): { pos: THREE.Vector3; yaw: number; pose: "idle" | "walk" | "run" | "air" | "glide"; speed: number; pitch: number; roll?: number } | null {
  if (REEL) return reelCharacter(REEL, t);
  if (t > PEEL + 2.5) return null;
  const at = (tt: number, out: THREE.Vector3) => { posCurve.getPoint(u(tt), out); return out; };
  if (t < TAKEOFF) {
    // a few meters ahead of the lens, walking the way the camera looks (toward the water)
    at(t, tmpA);
    const tg = new THREE.Vector3(); tgtCurve.getPoint(u(t), tg);
    const hx = tg.x - tmpA.x, hz = tg.z - tmpA.z, hl = Math.hypot(hx, hz) || 1;
    const fx = hx / hl, fz = hz / hl;
    // stands, then walks off toward the lagoon and stops at its stone lip
    let walked = Math.max(0, t - 2.2) * 0.3;
    while (walked > 0 && solidAt(tmpA.x + fx * (3.4 + walked) - fz * 1.7, tmpA.z + fz * (3.4 + walked) + fx * 1.7, "1915")) walked -= 0.1;
    walked = Math.max(0, walked);
    return { pos: new THREE.Vector3(tmpA.x + fx * (3.4 + walked) - fz * 1.7, 0, tmpA.z + fz * (3.4 + walked) + fx * 1.7), yaw: Math.atan2(fx, fz), pose: (t < 2.2 ? "idle" : "walk") as "idle" | "walk", speed: t < 2.2 ? 0 : 0.5, pitch: 0 };
  }
  const start = filmCharacter(TAKEOFF - 0.001)!.pos; // before tmpA/tmpB get reused below
  const tt = Math.min(t, PEEL);
  at(tt + AHEAD, tmpA); at(tt + AHEAD + 0.15, tmpB);
  const dx = tmpB.x - tmpA.x, dy = tmpB.y - tmpA.y, dz = tmpB.z - tmpA.z;
  const yaw = Math.atan2(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
  // starts where the walk ended, eases onto the glide line just ahead of the lens
  const e = smooth((t - TAKEOFF) / 1.6);
  const pos = new THREE.Vector3(tmpA.x, tmpA.y - 1.6, tmpA.z).lerp(start, 1 - e);
  pos.y = Math.max(pos.y, start.y + (tmpA.y - 1.6 - start.y) * e);
  if (t > PEEL) {
    // carry on along the last heading, dropping into a dive
    const k = t - PEEL, sp = Math.hypot(dx, dz) / 0.15;
    pos.x += Math.sin(yaw) * sp * k * 0.8 - k * k * 6; pos.z += Math.cos(yaw) * sp * k * 0.8; pos.y -= k * k * 9;
    return { pos, yaw: yaw - k * 0.4, pose: "glide" as const, speed: 14, pitch: -0.5 * smooth(k) };
  }
  return { pos, yaw, pose: (t < TAKEOFF + 0.4 ? "air" : "glide") as "air" | "glide", speed: 12, pitch };
}
