import type * as THREE from "three";

// what the gpu did last frame + a rolling fps, for the [P] readout, the auto quality and window.__jc.perf
export const PERF = { fps: 60, ms: 16.7, calls: 0, tris: 0, textures: 0, geometries: 0, programs: 0, dpr: 1, tier: 0 };
let acc = 0, n = 0;
export function perfFrame(gl: THREE.WebGLRenderer, dt: number) {
  const i = gl.info;
  PERF.calls = i.render.calls; PERF.tris = i.render.triangles;
  PERF.textures = i.memory.textures; PERF.geometries = i.memory.geometries; PERF.programs = i.programs?.length ?? 0;
  i.reset();
  acc += dt; n++;
  if (acc >= 0.5) { PERF.fps = n / acc; PERF.ms = (acc / n) * 1000; acc = 0; n = 0; }
}

// auto quality: start at a resolution the gpu can likely hold, then every second nudge the render scale
// down if we're under ~52 fps and back up when there's headroom. tier 1+ also halves the ao.
// ?q=hi pins full resolution (for stills), ?q=lo the floor
const MAXPX = 3.4e6; // pixels we aim to start at (a macbook at ~1.35x)
export const Q = { min: 0.6, max: 2, dpr: 1, settle: 0, good: 0, pinned: false };
export function initQuality(w: number, h: number, deviceDpr: number, phone: boolean) {
  const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("q") : null;
  Q.max = Math.min(deviceDpr, phone ? 1.5 : 2);
  Q.dpr = Math.max(Q.min, Math.min(Q.max, Math.sqrt(MAXPX / (w * h)), phone ? 1.25 : 2));
  if (q === "hi") { Q.dpr = Q.max; Q.pinned = true; }
  if (q === "lo") { Q.dpr = Q.min; Q.pinned = true; }
  PERF.dpr = Q.dpr;
  return Q.dpr;
}
// returns a new dpr when it should change, else null. dt-based so a hidden tab doesn't count
export function qualityTick(dt: number, busy: boolean): number | null {
  if (Q.pinned || busy) { Q.settle = 0; return null; }
  Q.settle += dt;
  if (Q.settle < 1.2) return null;
  Q.settle = 0;
  const f = PERF.fps;
  let next = Q.dpr;
  if (f < 50) next = Q.dpr * Math.max(0.7, f / 58);
  else if (f < 57) next = Q.dpr * 0.92; // step down a little before it gets visibly rough
  else if (f > 59) { if (++Q.good >= 3) { next = Q.dpr * 1.08; Q.good = 0; } }
  else Q.good = 0;
  next = Math.round(Math.max(Q.min, Math.min(Q.max, next)) * 100) / 100;
  if (Math.abs(next - Q.dpr) < 0.02) return null;
  Q.dpr = next; PERF.dpr = next;
  PERF.tier = next < 0.85 ? 2 : next < 1.1 ? 1 : 0;
  return next;
}

// anything that adds static geometry after load asks for one more sun shadow redraw
export const SHADOW_DIRTY = { v: false };
