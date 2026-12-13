import * as THREE from "three";
import world from "./world.json";

// lighting presets. golden hour is the default; night is the showpiece.
export type TimeKey = "golden" | "blue" | "night";

export type Look = {
  sunAzimuth: number; // degrees from true north, clockwise
  sunElevation: number; // degrees
  sunColor: string;
  sunIntensity: number;
  skyZenith: string;
  skyHorizon: string;
  skyGlow: string; // around the sun
  skyGain: number; // sky brightness vs sunlit walls
  ambient: string;
  ambientIntensity: number;
  fogColor: string;
  fogDensity: number;
  fogFalloff: number;
  exposure: number;
  flood: number; // night floodlighting on walls, 0..1
  beams: number; // searchlight beams, 0..1
  lamps: number; // lamp globes, 0..1
};

export const LOOKS: Record<TimeKey, Look> = {
  golden: {
    sunAzimuth: 240, sunElevation: 8, sunColor: "#ffa258", sunIntensity: 15,
    skyZenith: "#7b95b6", skyHorizon: "#f5d5a2", skyGlow: "#ffb066", skyGain: 2.4,
    ambient: "#8fa6c8", ambientIntensity: 0.3,
    fogColor: "#e2b98e", fogDensity: 0.0012, fogFalloff: 0.01,
    exposure: 0.5, flood: 0, beams: 0, lamps: 0,
  },
  blue: {
    sunAzimuth: 262, sunElevation: -5, sunColor: "#6d7fae", sunIntensity: 0.0,
    skyZenith: "#1d2c52", skyHorizon: "#8a8fb2", skyGlow: "#c79a92", skyGain: 1.6,
    ambient: "#7b8fc4", ambientIntensity: 0.5,
    fogColor: "#5b6688", fogDensity: 0.0013, fogFalloff: 0.01,
    exposure: 1.3, flood: 0.55, beams: 0.35, lamps: 1,
  },
  night: {
    sunAzimuth: 270, sunElevation: -30, sunColor: "#000000", sunIntensity: 0,
    skyZenith: "#0e1026", skyHorizon: "#4a3566", skyGlow: "#6a4a7a", skyGain: 1.0,
    ambient: "#3a4870", ambientIntensity: 0.12,
    fogColor: "#241f44", fogDensity: 0.0016, fogFalloff: 0.008,
    exposure: 0.85, flood: 1, beams: 1, lamps: 1,
  },
};

const AXIS = THREE.MathUtils.degToRad(world.fairAxisDeg);
// true north and east as scene directions (the scene is rotated onto the fair grid)
export const NORTH = new THREE.Vector3(Math.sin(AXIS), 0, -Math.cos(AXIS));
export const EAST = new THREE.Vector3(Math.cos(AXIS), 0, Math.sin(AXIS));

export function sunDirection(look: Look, out = new THREE.Vector3()) {
  const a = THREE.MathUtils.degToRad(look.sunAzimuth);
  const e = THREE.MathUtils.degToRad(look.sunElevation);
  out.copy(NORTH).multiplyScalar(Math.cos(a)).addScaledVector(EAST, Math.sin(a)).multiplyScalar(Math.cos(e));
  out.y = Math.sin(e);
  return out.normalize();
}

export function timeFromUrl(): TimeKey {
  if (typeof window === "undefined") return "golden";
  const t = new URLSearchParams(window.location.search).get("time");
  return t === "night" || t === "blue" ? t : "golden";
}
