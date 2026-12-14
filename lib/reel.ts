import * as THREE from "three";
import type { TimeKey } from "./look";
import type { Pose } from "@/components/walker";

// ?film=1&shot=<id>: one shot of the launch reel. like the main film, every frame is a pure function of the
// clock, so a capture script can step t by 1/60 s and get the same frame every run
type V3 = [number, number, number];
export type ReelShot = {
  dur: number;
  era: "1915" | "2026";
  time: TimeKey;
  fov?: number;
  cam: [number, V3, V3][]; // [t, position, look-at]
  morph?: { at: number; len: number }; // press E mid-shot: the wave starts under the camera
  who?: { keys: [number, V3][]; pose: Pose; speed: number; bank?: number; poses?: [number, Pose][] }; // the fairgoer's path
  chase?: { back: number; up: number; side?: number; look?: number; lookUp?: number }; // camera rides behind the fairgoer
  lights?: { at: number; len: number; to: number };
  look?: { ambientIntensity?: number; exposure?: number; skyHorizon?: string }; // per-shot lift, e.g. so a night shot reads as a thumbnail // searchlights switch on mid-shot (0 before, ramps to `to`)
  clock?: number; // offsets the world clock (boats, art smith) so the shot catches the right moment
};

// 2-key moves ease gently in and out (half linear, so they never stop dead); longer ones ride a spline
const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return 0.45 * c + 0.55 * c * c * (3 - 2 * c); };
const curves = new WeakMap<object, THREE.CatmullRomCurve3>();
function along(keys: [number, V3][], t: number, out: THREE.Vector3) {
  const t0 = keys[0][0], t1 = keys[keys.length - 1][0];
  if (keys.length === 2) {
    const k = ease((t - t0) / (t1 - t0 || 1));
    return out.set(...keys[0][1]).lerp(new THREE.Vector3(...keys[1][1]), k);
  }
  let c = curves.get(keys);
  if (!c) { c = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k[1])), false, "centripetal"); curves.set(keys, c); }
  const tc = Math.min(t1, Math.max(t0, t));
  let i = 0; while (i < keys.length - 2 && tc > keys[i + 1][0]) i++;
  const f = (tc - keys[i][0]) / (keys[i + 1][0] - keys[i][0] || 1);
  return c.getPoint((i + f) / (keys.length - 1), out);
}

export function reelCamera(s: ReelShot, t: number, pos: THREE.Vector3, target: THREE.Vector3) {
  if (s.chase && s.who) {
    // behind the fairgoer along a smoothed heading (averaged over half a second, so turns don't whip the lens)
    const { back, up, side = 0, look = 6, lookUp = 0 } = s.chase;
    const p = along(s.who.keys, t, new THREE.Vector3()), a = along(s.who.keys, t + 0.25, new THREE.Vector3()), b = along(s.who.keys, t - 0.25, new THREE.Vector3());
    const hx = a.x - b.x, hz = a.z - b.z, hl = Math.hypot(hx, hz) || 1, fx = hx / hl, fz = hz / hl;
    pos.set(p.x - fx * back + fz * side, p.y + up, p.z - fz * back - fx * side);
    target.set(p.x + fx * look, p.y + 1 + lookUp, p.z + fz * look);
    return;
  }
  along(s.cam.map((k) => [k[0], k[1]] as [number, V3]), t, pos);
  along(s.cam.map((k) => [k[0], k[2]] as [number, V3]), t, target);
}

const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
export function reelLights(s: ReelShot, t: number) {
  return s.lights ? s.lights.to * smooth((t - s.lights.at) / s.lights.len) : undefined;
}

export function reelEra(s: ReelShot, t: number) {
  if (!s.morph) return { era: s.era, eraT: s.era === "1915" ? 1 : 0 };
  const k = smooth((t - s.morph.at) / s.morph.len), to = s.era === "1915" ? "2026" : "1915";
  const from = s.era === "1915" ? 1 : 0;
  return { era: (t >= s.morph.at ? to : s.era) as "1915" | "2026", eraT: from + ((to === "1915" ? 1 : 0) - from) * k };
}

const A = new THREE.Vector3(), B = new THREE.Vector3();
export function reelCharacter(s: ReelShot, t: number) {
  if (!s.who) return null;
  const { keys, speed, bank = 0, poses } = s.who;
  let pose = s.who.pose;
  if (poses) for (const [at, ps] of poses) if (t >= at) pose = ps;
  const p = along(keys, t, new THREE.Vector3());
  along(keys, t + 0.05, A); along(keys, t - 0.05, B);
  const dx = A.x - B.x, dz = A.z - B.z, dy = A.y - B.y;
  const yaw = Math.atan2(-dx, -dz), pitch = pose === "glide" ? Math.atan2(dy, Math.hypot(dx, dz)) : 0;
  // banking: how fast the heading turns
  along(keys, t + 0.15, A);
  const yaw2 = Math.atan2(-(A.x - p.x), -(A.z - p.z));
  let dyaw = yaw2 - yaw; while (dyaw > Math.PI) dyaw -= 2 * Math.PI; while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
  return { pos: p, yaw, pose, speed, pitch, roll: THREE.MathUtils.clamp(-dyaw * bank, -0.7, 0.7) };
}

// the launch reel, in cut order. camera keys are world meters; the tower sits at the origin, the bay is -z
export const SHOTS: Record<string, ReelShot> = {
  // matches the 1915 jewel city poster: south gardens at dusk, tower left, palaces off to the right
  poster: { dur: 3, era: "1915", time: "blue", fov: 45, cam: [[0, [-150, 5, 175], [75, 30, 55]], [3, [-141, 5, 167], [75, 30, 55]]] },
  // the low sun behind the tower
  sun: { dur: 2.6, era: "1915", time: "golden", fov: 42, cam: [[0, [175, 55, -105], [0, 70, 0]], [2.6, [158, 52, -92], [0, 70, 0]]] },
  // drone over the south gardens: palace row, the domes
  palaces: { dur: 2.6, era: "1915", time: "golden", fov: 50, cam: [[0, [-330, 70, 330], [-250, 10, 120]], [2.6, [-215, 70, 330], [-135, 10, 120]]] },
  // low past the fountain of energy and the crowds
  crowd: { dur: 2.4, era: "1915", time: "golden", fov: 50, cam: [[0, [34, 3.2, 170], [0, 6, 123]], [2.4, [22, 3, 160], [-4, 6, 123]]] },
  // drone across the lagoon to the palace of fine arts, fresh in 1915
  pofa: { dur: 2.6, era: "1915", time: "golden", fov: 48, cam: [[0, [-468, 36, -52], [-624, 18, -132]], [2.6, [-492, 30, -74], [-624, 18, -132]]] },
  // gameplay: down the ford line in the palace of transportation
  ford: { dur: 2.6, era: "1915", time: "golden", fov: 55, cam: [[0, [0, 0, 0], [0, 0, 0]], [1, [0, 0, 0], [0, 0, 0]]],
    who: { keys: [[0, [121, 0, -206]], [2.6, [124.6, 0, -207]]], pose: "walk", speed: 1.4 }, chase: { back: 3.2, up: 1.5, side: 0.9, look: 6 } },
  // through the arch of the setting sun
  arch: { dur: 2.8, era: "1915", time: "golden", fov: 50, cam: [[0, [-50, 2.8, -160], [-110, 21, -156]], [2.8, [-55, 2.7, -160], [-110, 21, -156]]],
    who: { keys: [[0, [-61, 0, -158]], [2.8, [-65, 0, -157.5]]], pose: "walk", speed: 1.4 } },
  // past sousa's band
  band: { dur: 2.6, era: "1915", time: "golden", fov: 46, cam: [[0, [263, 4.2, -122], [266, 5, -160]], [2.6, [259, 4, -123], [266, 5, -160]]],
    who: { keys: [[0, [257.5, 0, -139]], [2.6, [261, 0, -139.5]]], pose: "walk", speed: 1.4 } },
  // take off and bank round the tower
  flight: { dur: 3.4, era: "1915", time: "golden", fov: 55,
    cam: [[0.0,  [39.4,  2.2,  74.2],  [23.5,  1.5,  64.5]],  [0.425,  [33.0,  19.4,  74.2],  [18.2,  18.7,  63.6]],  [0.85,  [13.9,  30.7,  77.1],  [2.5,  30.0,  63.6]],  [1.275,  [-4.6,  40.9,  75.9],  [-12.2,  40.2,  60.4]],  [1.7,  [-22.4,  48.2,  72.6],  [-26.2,  47.5,  55.8]],  [2.125,  [-39.0,  48.2,  65.2],  [-38.7,  47.5,  48.0]],  [2.55,  [-53.3,  48.2,  54.1],  [-48.9,  47.5,  37.4]],  [2.975,  [-64.7,  48.2,  39.9],  [-56.4,  47.5,  24.8]],  [3.4,  [-72.3,  48.2,  23.5],  [-60.7,  47.5,  10.7]]],
    who: { keys: [[0.0,  [26.7,  0,  73.3]],  [0.425,  [20.7,  17.2,  72.3]],  [0.85,  [2.8,  28.5,  72.3]],  [1.275,  [-13.9,  38.7,  68.6]],  [1.7,  [-29.8,  46,  63.4]],  [2.125,  [-43.9,  46,  54.5]],  [2.55,  [-55.6,  46,  42.5]],  [2.975,  [-64.1,  46,  28.1]],  [3.4,  [-68.9,  46,  12.2]]], pose: "air", speed: 12, bank: 1.6, poses: [[0, "air"], [0.45, "glide"]] } },
  // night: the floodlit tower and the beams
  night: { dur: 2.6, era: "1915", time: "night", fov: 40, cam: [[0, [205, 62, 125], [12, 60, -20]], [2.6, [190, 60, 115], [12, 60, -20]]] },
  // art smith looping over the bay with his flares
  smith: { dur: 2.6, era: "1915", time: "night", fov: 40, clock: 1.6, cam: [[0, [-200, 40, 250], [150, 90, -350]], [2.6, [-192, 42, 238], [150, 90, -350]]] },
  // press E: the fair sinks, today's marina rises
  morph: { dur: 3.4, era: "1915", time: "golden", fov: 50, morph: { at: 0.6, len: 2.4 }, cam: [[0, [-80, 45, 260], [0, 25, 0]], [3.4, [-60, 45, 245], [0, 25, 0]]] },
  // 2026: walk up to the palace of fine arts, the one building that survived
  // hook: the marina today, the fair rises around the palace of fine arts, then the 48 searchlights come on
  rise: { dur: 3.4, era: "2026", time: "night", fov: 50, look: { ambientIntensity: 0.65, exposure: 1.2 }, morph: { at: 0.25, len: 1.7 }, lights: { at: 2.0, len: 0.5, to: 1.0 },
    cam: [[0, [-880, 150, 130], [-250, 75, -250]], [3.4, [-850, 135, 70], [-200, 85, -280]]] },
  // 8 s thread clip: today's marina holds, the fair rises, then holds on 1915
  rise8: { dur: 8.3, era: "2026", time: "golden", fov: 50, morph: { at: 2.2, len: 3.0 },
    cam: [[0, [-100, 46, 275], [0, 25, 0]], [8.3, [-52, 44, 238], [0, 27, 0]]] },
  end: { dur: 3.6, era: "2026", time: "golden", fov: 50, cam: [[0, [-521, 1.7, -12], [-624, 21, -132]], [3.6, [-526.5, 4.6, -22.5], [-624, 24, -132]]],
    who: { keys: [[0, [-523.6, 0, -16.5]], [3.6, [-527, 0, -21]]], pose: "walk", speed: 1.4 } },
};
