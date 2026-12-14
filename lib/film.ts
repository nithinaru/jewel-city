import * as THREE from "three";
import type { TimeKey } from "./look";

// ?film=1: a fixed 22 s shot for the launch video. everything on screen is a pure function of the film clock,
// so ?film=1&t=12.5 gives the same frame every run:
// low on a 2026 marina street at golden hour → the fair rises in a wave at 3 s → the fairgoer takes off at
// 5.5 s and the camera chases the glide up over the south gardens → the fairgoer peels off and dives at 11 s
// while the camera arcs round the tower → blue hour at 12 s, night at 15 s → it settles south-east of the
// tower looking north-west: floodlit tower, the scintillator beams, the bay and the golden gate strait behind
export const FILM_DURATION = 22;
export const MORPH_AT = 3.0, MORPH_LEN = 2.4;
export const TAKEOFF = 5.5, PEEL = 11;
const TIMES: [number, TimeKey, number][] = [[12, "blue", 2.2], [15, "night", 2.6]]; // [starts, look, blend s]

// [t, camera, look-at]. starts on the street at x ≈ -44 (the garden walk west of the main axis in 1915)
const KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [-44, 1.7, 204], [-30, 12, 0]],
  [2.5, [-44, 1.75, 198], [-28, 16, 0]],
  [5.5, [-43, 2.2, 190], [-24, 22, 0]],
  [7.5, [-43, 12, 172], [-16, 30, 40]],
  [9.5, [-22, 30, 142], [0, 40, 20]],
  [11.5, [8, 44, 128], [10, 50, 0]],
  [14, [70, 58, 140], [0, 60, 0]],
  [17, [150, 66, 160], [0, 70, 0]],
  [19.5, [196, 70, 160], [0, 80, 0]],
  [22, [215, 72, 158], [0, 88, -10]],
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
  const k = u(t);
  posCurve.getPoint(k, pos);
  tgtCurve.getPoint(k, target);
}

export function filmEra(t: number) {
  const p = (t - MORPH_AT) / MORPH_LEN;
  return { era: (t >= MORPH_AT ? "1915" : "2026") as "1915" | "2026", eraT: smooth(p) };
}

// which look we're in, which we came from, and how far through the blend (0..1, already eased)
export function filmTime(t: number): { time: TimeKey; from: TimeKey; k: number; settled: TimeKey } {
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
const AHEAD = 0.55;
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
export function filmCharacter(t: number) {
  if (t > PEEL + 2.5) return null;
  const at = (tt: number, out: THREE.Vector3) => { posCurve.getPoint(u(tt), out); return out; };
  if (t < TAKEOFF) {
    // a few meters ahead of the lens, on the ground, walking toward the tower
    at(t + AHEAD * 2, tmpA); at(t + AHEAD * 2 + 0.2, tmpB);
    const yaw = Math.atan2(tmpB.x - tmpA.x, tmpB.z - tmpA.z);
    return { pos: new THREE.Vector3(tmpA.x + 0.6, 0, tmpA.z - 4.2), yaw, pose: "walk" as const, speed: 1.5, pitch: 0 };
  }
  const tt = Math.min(t, PEEL);
  at(tt + AHEAD, tmpA); at(tt + AHEAD + 0.15, tmpB);
  const dx = tmpB.x - tmpA.x, dy = tmpB.y - tmpA.y, dz = tmpB.z - tmpA.z;
  const yaw = Math.atan2(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
  const pos = new THREE.Vector3(tmpA.x + 0.6, tmpA.y - 1.6 * smooth((t - TAKEOFF) / 1.2), tmpA.z - 4.2 * (1 - smooth((t - TAKEOFF) / 1.5)));
  if (t > PEEL) {
    // carry on along the last heading, dropping into a dive
    const k = t - PEEL, sp = Math.hypot(dx, dz) / 0.15;
    pos.x += Math.sin(yaw) * sp * k * 0.8 - k * k * 6; pos.z += Math.cos(yaw) * sp * k * 0.8; pos.y -= k * k * 9;
    return { pos, yaw: yaw - k * 0.4, pose: "glide" as const, speed: 14, pitch: -0.5 * smooth(k) };
  }
  return { pos, yaw, pose: (t < TAKEOFF + 0.4 ? "air" : "glide") as "air" | "glide", speed: 12, pitch };
}
