import * as THREE from "three";
import type { TimeKey } from "./look";

// ?film=1: a fixed 22 s shot for the launch video. everything on screen is a pure function of the film clock,
// so ?film=1&t=12.5 gives the same frame every run. the camera stays at street height the whole way:
// 2026 street at golden hour → the fair rises at 3 s → a walking-pace push up the garden toward the tower →
// blue hour at 9 s, night at 12 s → beams + the lit tower → a slow tilt up to the crown
export const FILM_DURATION = 22;
export const MORPH_AT = 3.0, MORPH_LEN = 2.4;
const TIMES: [number, TimeKey, number][] = [[9, "blue", 2.2], [12, "night", 2.4]]; // [starts, look, blend s]

// [t, camera, look-at]. walks up the real street at x ≈ -44 (in 1915 the garden walk west of the main axis)
// at ~2.2 m/s, eye height creeping from 1.7 to 4 m. it keeps 3.5 m off the garden lamp posts at x = -36.5
const KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [-44, 1.7, 198], [-16, 20, 0]],
  [3, [-44, 1.75, 191], [-15, 22, 0]],
  [6, [-43.5, 1.85, 184], [-14, 25, 0]],
  [9, [-42, 2.0, 177], [-12, 29, 0]],
  [12, [-40, 2.3, 170], [-10, 34, 0]],
  [15, [-37.5, 2.8, 163], [-7, 46, 0]],
  [18, [-35.5, 3.4, 157], [-3, 78, 0]],
  [22, [-34, 4.0, 151], [0, 126, 0]],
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
