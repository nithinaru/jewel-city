"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { logDepthFrag, logDepthVert } from "@/lib/logdepth";
import { NOISE_GLSL, U } from "@/lib/materials";
import world from "@/lib/world.json";
import { TOWER } from "./Tower";

// soft additive cones. they only read where the fog would catch them: brightest near the lamp, fading with
// distance, softer at the edges, broken up by drifting fog density.
export const beamUniforms = { uBeams: { value: 0 }, uFogTint: { value: new THREE.Color("#e6dcff") } };

const vert = /* glsl */ `
  attribute vec3 aOrigin; attribute vec3 aAxis; attribute vec3 aColor; attribute float aPower; attribute vec3 aCone;
  varying vec3 vWPos; varying vec3 vAxis; varying vec3 vOrigin; varying vec3 vColor; varying float vPower; varying vec3 vCone;
  void main(){
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWPos = w.xyz; vColor = aColor; vPower = aPower; vAxis = aAxis; vOrigin = aOrigin; vCone = aCone;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
// the mesh is only a loose hull. the glow comes from how close the view ray passes the beam's center line,
// compared with the cone's radius there: a soft gaussian with no hard silhouette.
const frag = /* glsl */ `
  uniform float uBeams; uniform float uTime; uniform vec3 uFogTint;
  varying vec3 vWPos; varying vec3 vAxis; varying vec3 vOrigin; varying vec3 vColor; varying float vPower; varying vec3 vCone;
  ${NOISE_GLSL}
  void main(){
    vec3 C = cameraPosition, D = normalize(vWPos - C), A = normalize(vAxis), w = C - vOrigin;
    float b = dot(D, A), d = dot(D, w), e = dot(A, w);
    float den = max(1.0 - b * b, 1e-4);
    float s = (b * e - d) / den, t = (e - b * d) / den;
    float L = vCone.z;
    t = clamp(t, 0.0, L);
    vec3 Q = vOrigin + A * t, R = C + D * max(s, 0.0);
    float dist = length(R - Q);
    float rad = mix(vCone.x, vCone.y, t / L);
    float prof = exp(-dist * dist / (rad * rad) * 2.2);
    // hot at the lamp, long soft tail, gone at the end
    float fall = (0.25 + 1.4 / (1.0 + t * 0.008)) * (1.0 - smoothstep(0.45 * L, L, t)) * smoothstep(0.0, 6.0, t);
    float fog = 0.6 + 0.8 * jcFbm(Q * 0.01 + vec3(uTime * 0.02, 0.0, uTime * 0.013));
    // a wider beam spreads the same light: keep the core brightness honest
    float thick = clamp(rad / 18.0, 0.5, 2.5);
    vec3 c = mix(vColor, uFogTint, 0.3) * vPower * prof * fall * fog * thick * uBeams;
    gl_FragColor = vec4(c, 1.0);
  }
`;

function beam(origin: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, color: THREE.Color, power: number) {
  // hull is twice the glow radius so the gaussian fades out well before the mesh edge
  const g = new THREE.CylinderGeometry(r1 * 2, Math.max(r0 * 2, 1.5), len, 16, 1, true);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.applyQuaternion(q); g.translate(origin.x, origin.y, origin.z);
  const n = g.attributes.position.count;
  const set = (name: string, v: number[] | number) => {
    const arr = new Float32Array(n * (Array.isArray(v) ? v.length : 1));
    for (let i = 0; i < n; i++) {
      if (Array.isArray(v)) arr.set(v, i * v.length); else arr[i] = v;
    }
    g.setAttribute(name, new THREE.BufferAttribute(arr, Array.isArray(v) ? v.length : 1));
  };
  set("aOrigin", origin.toArray()); set("aAxis", dir.toArray()); set("aColor", color.toArray()); set("aPower", power);
  set("aCone", [r0, r1, len]);
  return g;
}

// the scintillator fan: two banks of 24 (todd: "two banks of 48 searchlights 36 inches"), spread like a
// peacock tail in the plane across the fair's axis, leaning out over the bay. that's how it read from the fair.
export function scintillatorDirs(t: number) {
  const dirs: THREE.Vector3[] = [];
  const across = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(0, 1, 0), bay = new THREE.Vector3(0, 0, -1);
  for (let i = 0; i < 48; i++) {
    const bank = i < 24 ? 0 : 1, k = i % 24;
    const spread = bank ? 0.62 : 0.95;
    const th = -spread * 0.8 + (k / 23) * spread * 1.9 + Math.sin(t * 0.21 + bank * 1.7 + k * 0.3) * 0.05;
    const lean = 0.06 + bank * 0.1 + Math.sin(t * 0.33 + k * 0.4) * 0.03;
    dirs.push(across.clone().multiplyScalar(Math.sin(th)).addScaledVector(up, Math.cos(th)).addScaledVector(bay, lean).normalize());
  }
  return dirs;
}

// the glow of 48 arc lamps in the haze at the source, seen over the palace roofs
function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,236,250,1)"); r.addColorStop(0.18, "rgba(214,186,250,0.45)"); r.addColorStop(0.5, "rgba(150,118,210,0.14)"); r.addColorStop(1, "rgba(90,60,160,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const sourceGlow = new THREE.SpriteMaterial({ blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false });
function glowSprite() {
  if (!sourceGlow.map) sourceGlow.map = glowTexture(); // canvas needs the browser, so made on first use
  return new THREE.Sprite(sourceGlow);
}

const HERO_BEAMS = [2, 7, 13, 19, 27, 34, 41];

export default function Beams() {
  const mesh = useMemo(() => {
    const geos: THREE.BufferGeometry[] = [];
    const [sx, sz] = world.scintillator.pos;
    const o = new THREE.Vector3(sx, 6, sz);
    const cols = ["#fff4e6", "#ffffff", "#ffe6cc", "#efe6ff", "#fff8ee", "#f2ecff"].map((c) => new THREE.Color(c));
    // each light its own width + strength (carbon arcs, hand-aimed), so it reads as 48 lamps, not a texture
    let seed = 5;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    scintillatorDirs(0).forEach((d, i) => {
      const off = new THREE.Vector3((i % 24) * 0.9 - 10, 0, i < 24 ? 0 : 2.2);
      const j = new THREE.Vector3(rnd() - 0.5, 0, rnd() - 0.5).multiplyScalar(0.09);
      // a handful of hero cones carry the fan; the rest are lamps barely catching the haze (like the plates)
      const hero = HERO_BEAMS.includes(i);
      const p = hero ? 0.9 + rnd() * 0.45 : 0.05 + rnd() * 0.12;
      const r = hero ? 70 + rnd() * 45 : 24 + rnd() * 18;
      geos.push(beam(o.clone().add(off), d.clone().add(j).normalize(), 2600, hero ? 1.2 : 0.6, r, cols[i % cols.length], 0.06 * p));
    });
    // searchlights on the palace roofs aimed at the tower (todd: 54 of them); a few show as shafts in the haze
    const tgt = new THREE.Vector3(0, 70, 0);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.3, r = 120 + (i % 3) * 40;
      const src = new THREE.Vector3(Math.cos(a) * r, 26 + (i % 2) * 6, Math.sin(a) * r * 0.8 - 40);
      const d = tgt.clone().sub(src);
      geos.push(beam(src, d.clone().normalize(), d.length() - 22, 0.4, 5, new THREE.Color("#fff1dc"), 0.005)); // stop short of the wall so they don't pile up into a hot spot
    }
    // beams off the top of the tower (todd: "mile-long beams from searchlights on top of the Tower of Jewels")
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      const d = new THREE.Vector3(Math.cos(a) * 0.9, 1.0, Math.sin(a) * 0.9).normalize(); // splayed out so they don't cross like wires
      geos.push(beam(new THREE.Vector3(0, TOWER.top - 9, 0), d, 1600, 0.4, 40, new THREE.Color("#fff6ea"), 0.018));
    }
    const merged = new THREE.BufferGeometry();
    const names = ["position", "aOrigin", "aAxis", "aColor", "aPower", "aCone"];
    const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    for (const nm of names) {
      const parts = flat.map((g) => g.attributes[nm]);
      const size = parts[0].itemSize;
      const arr = new Float32Array(parts.reduce((s, p) => s + p.count * size, 0));
      let off = 0;
      for (const p of parts) { arr.set(p.array as Float32Array, off); off += p.count * size; }
      merged.setAttribute(nm, new THREE.BufferAttribute(arr, size));
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: logDepthVert(vert), fragmentShader: logDepthFrag(frag), uniforms: { ...beamUniforms, uTime: U.uTime },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
    });
    const m = new THREE.Mesh(merged, mat);
    m.frustumCulled = false; m.renderOrder = 5;
    const glow = glowSprite();
    glow.position.set(sx, 10, sz); glow.scale.setScalar(560); glow.renderOrder = 4;
    const grp = new THREE.Group(); grp.add(m, glow);
    return grp;
  }, []);
  return <primitive object={mesh} />;
}
