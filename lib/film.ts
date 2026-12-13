import * as THREE from "three";
import type { TimeKey } from "./look";

// ?film=1: a fixed 22 s shot for the launch video. everything on screen is a pure function of the film clock,
// so ?film=1&t=12.5 gives the same frame every run.
// 2026 street at golden hour → the fair rises at 3 s → glide in → climb past the tower → blue hour → night → wide over the bay
export const FILM_DURATION = 22;
export const MORPH_AT = 3.0, MORPH_LEN = 2.4;
const TIMES: [number, TimeKey, number][] = [[12, "blue", 2.2], [15, "night", 2.2]]; // [starts, look, blend s]

// [t, camera, look-at]. starts in the real street at x = -42 that runs past where the tower stood.
// the low part of the path was raycast-checked against the 1915 palms + lamps so the camera never grazes one
const KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [-42, 1.7, 178], [-14, 22, 0]],
  [3.4, [-42, 1.8, 152], [-10, 26, 0]],
  [7, [-31, 3.0, 112], [-4, 34, 0]],
  [10, [-16, 14, 72], [0, 60, 0]],
  [13, [14, 62, 52], [0, 95, 0]],
  [16, [52, 128, 40], [0, 110, -40]],
  [19, [95, 150, 105], [-40, 55, -250]],
  [22, [130, 158, 150], [-70, 35, -380]],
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
