import { gridsBuilt } from "./solid";
import { useSyncExternalStore } from "react";
import * as THREE from "three";
import type { TimeKey } from "./look";
import { BORDER, setSolidEra } from "./colliders";
import { findSpot, SPOTS } from "./spots";

let pendingSpot: string | null = null;
// called once at mount (spot without collision) and again once the grids exist (spot moved clear of walls)
export function resolveStart() {
  const at = pendingSpot ? findSpot(pendingSpot) : null;
  if (gridsBuilt()) pendingSpot = null;
  if (at) { G.player.set(at.x, 0, at.z); G.yaw = at.yaw; }
}
import { FILM_DURATION, filmCharacter, filmEra, filmTime, setReel } from "./film";
import { SHOTS } from "./reel";
import { STATS } from "./stats";
import { PERF } from "./perf";

// one mutable game state. per-frame stuff (player, camera) is mutated in place; things the ui shows go
// through set() so react re-renders
export type Era = "1915" | "2026";

// where Play drops you: just inside the main (scott street) gate on the garden's main axis, the fountain of
// energy ahead and the tower of jewels filling the sky behind it
export const START = { x: 0, z: 192, yaw: 0 };
// ?era=2026 with no spot: marina blvd by the green, houses on the left, the golden gate ahead (from inside the
// district real house heights hide the bridge, so the green is where you actually see it)
export const START_2026 = { x: -120, z: -368, yaw: 1.42 };

export const G = {
  started: false,
  era: "1915" as Era,
  eraT: 1, // 1 = fully 1915, 0 = fully 2026
  time: "golden" as TimeKey,
  envTime: "golden" as TimeKey, // which look the environment map was captured in
  card: null as string | null,
  player: new THREE.Vector3(START.x, 0, START.z),
  yaw: START.yaw,
  pitch: 0.2, // camera looks a little up: the tower is tall
  speed: 0, // m/s, for the walk cycle
  mode: "walk" as "walk" | "air" | "glide",
  camera: new THREE.Vector3(),
  character: true,
  sun: { elevation: 8, intensity: 15 },
  lamps: 0,
  beams: 0,
  gems: 0,
  film: null as { t: number; duration: number; paused: boolean } | null,
};

// what the server rendered: hydration has to match this before the url's state shows
const SERVER = { ...G };

type UiKey = "started" | "era" | "time" | "card" | "envTime" | "mode";
const subs = new Set<() => void>();
export function set<K extends UiKey>(k: K, v: (typeof G)[K]) {
  if (G[k] === v) return;
  G[k] = v;
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function useGame<T>(pick: (g: typeof G) => T): T {
  return useSyncExternalStore(subscribe, () => pick(G), () => pick(SERVER));
}

// E: flip the era. the morph itself is stepped by Scene's EraDirector
export const toggleEra = () => set("era", G.era === "1915" ? "2026" : "1915");

// test + debug hook (see SPEC.md "Test hooks"). read-only views plus teleport/project for setup
type Hooks = {
  teleport?: (x: number, z: number, yaw: number) => void;
  view?: (v: number[] | null) => void;
  project?: (x: number, y: number, z: number) => { x: number; y: number };
  inside?: (x: number, z: number) => boolean;
};
export const hooks: Hooks = {};
// shareable links: ?era=, ?time= (read by Scene) and ?spot= load straight into that state, no title screen
if (typeof window !== "undefined") {
  const q = new URLSearchParams(window.location.search);
  const era = q.get("era"), spot = q.get("spot")?.replace(/-/g, "_") ?? null, time = q.get("time");
  if (time === "blue" || time === "night") { G.time = time; G.envTime = time; }
  if (era === "2026") { G.era = "2026"; G.eraT = 0; setSolidEra("2026"); }
  // spots need the collision grid, which needs the world built: Scene calls resolveStart() once it is
  pendingSpot = spot;
  if (era === "2026") { G.player.set(START_2026.x, 0, START_2026.z); G.yaw = START_2026.yaw; }
  if (q.get("film") === "1") {
    const shot = SHOTS[q.get("shot") ?? ""] ?? null;
    setReel(shot);
    const dur = shot?.dur ?? FILM_DURATION;
    const t = Math.min(dur, Math.max(0, Number(q.get("t") ?? 0) || 0));
    G.film = { t, duration: dur, paused: q.has("t") };
    G.character = false; G.started = true;
    const e = filmEra(t), tm = filmTime(t);
    G.era = e.era; G.eraT = e.eraT; setSolidEra(e.era);
    G.time = tm.time; G.envTime = tm.settled;
  }
  if (era === "1915" || era === "2026" || (spot && spot in SPOTS) || ["golden", "blue", "night"].includes(time ?? "")) G.started = true;
}

if (typeof window !== "undefined") {
  const v3 = (v: THREE.Vector3) => ({ x: v.x, y: v.y, z: v.z });
  const jc = {} as Record<string, unknown>;
  const get = (k: string, f: () => unknown) => Object.defineProperty(jc, k, { get: f, enumerable: true });
  get("era", () => G.era); get("eraT", () => G.eraT); get("time", () => G.time); get("card", () => G.card);
  get("player", () => (hooks.project ? v3(G.player) : undefined)); get("yaw", () => G.yaw); get("camera", () => v3(G.camera));
  get("character", () => G.character); get("filmChar", () => (G.film ? filmCharacter(G.film.t)?.pos.toArray() ?? null : null)); get("sun", () => ({ ...G.sun })); get("lamps", () => G.lamps);
  get("border", () => ({ ...BORDER }));
  get("layers", () => ({ palaces: G.eraT, marina: 1 - G.eraT, bridge: 1 - G.eraT, fineArts: 1 }));
  get("model", () => STATS.model); get("pose", () => STATS.pose); get("lantern", () => STATS.lantern);
  get("world", () => ({ tex: STATS.tex, houses: STATS.houses, boats: { ...STATS.boats }, lamps: STATS.lamps, cars: STATS.cars, fog: STATS.fog, lagoon: STATS.lagoon, crowd: STATS.crowd, props: STATS.props, life: { ...STATS.life }, hall: { ...STATS.hall }, gallery: { ...STATS.gallery }, conservatory: { ...STATS.conservatory } }));
  get("perf", () => ({ ...PERF }));
  get("mode", () => G.mode); get("speed", () => G.speed); get("pitch", () => G.pitch);
  get("locked", () => typeof document !== "undefined" && !!document.pointerLockElement);
  get("beams", () => G.beams); get("gems", () => G.gems); get("film", () => (G.film ? { t: G.film.t, duration: G.film.duration } : null));
  jc.teleport = (x: number, z: number, yaw: number) => hooks.teleport?.(x, z, yaw);
  jc.project = (x: number, y: number, z: number) => hooks.project?.(x, y, z);
  jc.view = (...v: number[]) => hooks.view?.(v.length ? v : null);
  jc.filmT = (t: number) => { if (G.film) { G.film.t = t; G.film.paused = true; } }; // capture scripts step the clock
  jc.inside = (x: number, z: number) => hooks.inside?.(x, z) ?? false;
  (window as unknown as { __jc: unknown }).__jc = jc;
}
