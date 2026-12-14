"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { ERA, ERA_GLSL } from "@/lib/era";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { backdrop } from "@/lib/layers";
import { logDepthFrag, logDepthVert } from "@/lib/logdepth";
import facts from "@/data/facts.json";
import { gemPoints } from "./Tower";
import { U } from "@/lib/materials";
import { G } from "@/lib/game";

// novagems: faceted glass "jewels" backed with mirrors, hung on wires so they swing and flash
// (facts.json > tower_of_jewels.novagem_construction). count + colors come from facts.json too.
const COUNT = facts.landmarks.tower_of_jewels.facts.novagems.value as number; // 102,000
const COLORS: Record<string, [number, number, number, number]> = {
  // rgb + share. colors from the official guide's list (facts.json > novagem_colors); the shares are ours,
  // mostly clear glass, since the tower read pale and glittering, not like confetti
  diamond: [0.95, 0.96, 1.0, 0.64], topaz: [1.0, 0.8, 0.5, 0.1], ruby: [1.0, 0.55, 0.55, 0.09],
  emerald: [0.6, 0.95, 0.72, 0.09], sapphire: [0.6, 0.7, 1.0, 0.08],
};

export const gemUniforms = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color("#ffffff") },
  uSunI: { value: 1 },
  uSkyZenith: { value: new THREE.Color() },
  uSkyHorizon: { value: new THREE.Color() },
  uNight: { value: 0 },
  uSkyGain: { value: 1 },
  uPx: { value: 900 },
  // night: searchlights on nearby roofs aimed at the tower (todd: 54 of them). a handful of representative directions
  uSpot: { value: [0, 1, 2, 3, 4, 5].map((i) => new THREE.Vector3(Math.cos(i * 1.05 + 0.4) * 0.8, 0.45 - (i % 2) * 0.25, Math.sin(i * 1.05 + 0.4) * 0.8).normalize()) },
};

const vert = /* glsl */ `
  attribute float aPhase;
  attribute vec3 aTint;
  uniform float uTime;
  uniform float uPx;
  varying vec3 vWPos;
  varying vec3 vTint;
  varying float vDim;
  varying float vPhase;
  ${ERA_GLSL}
  mat3 rotY(float a){ float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
  mat3 rotX(float a){ float c = cos(a), s = sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
  void main(){
    // swing on the wire: twist around the hanging axis + a little pendulum tilt, each gem its own phase
    float t = uTime;
    float twist = aPhase * 6.2831 + sin(t * (0.7 + aPhase * 0.9) + aPhase * 40.0) * 0.9 + sin(t * 2.3 + aPhase * 17.0) * 0.25;
    float tilt = sin(t * (1.1 + aPhase) + aPhase * 9.0) * 0.18;
    vec3 p = rotY(twist) * rotX(tilt) * position;
    vec4 center = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    // keep far gems at least ~1.3px so they don't vanish, and dim them to keep energy the same
    vec4 cv = viewMatrix * center;
    float size = 0.06 * projectionMatrix[1][1] / max(-cv.z, 0.01) * uPx;
    float grow = max(1.0, 1.3 / max(size, 1e-4));
    vDim = 1.0 / (grow * grow);
    vec4 w = modelMatrix * instanceMatrix * vec4(p * grow, 1.0);
    float up = jcEraUp(center.xz, 0.0); // they sink with the tower
    w.y = w.y * up - 5.0 * (1.0 - up);
    vWPos = w.xyz;
    vTint = aTint;
    vPhase = aPhase;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const frag = /* glsl */ `
  uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uSunI;
  uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform float uNight; uniform float uSkyGain; uniform float uFlood; uniform vec3 uFloodColor;
  uniform vec3 uSpot[6];
  uniform float uTime;
  varying vec3 vWPos; varying vec3 vTint; varying float vDim; varying float vPhase;
  void main(){
    vec3 N = normalize(cross(dFdx(vWPos), dFdy(vWPos))); // flat facets
    vec3 V = normalize(cameraPosition - vWPos);
    if (dot(N, V) < 0.0) N = -N;
    vec3 R = reflect(-V, N);
    // sky in the reflection
    vec3 sky = mix(uSkyHorizon, uSkyZenith, clamp(R.y * 1.4, 0.0, 1.0));
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    // light through the glass, bounced off the mirror back: tinted body color
    float through = 0.8 + 0.2 * max(dot(N, uSunDir), 0.0); // the silvered back evens it out: no frosty speckle
    vec3 ivory = mix(vec3(1.0, 0.93, 0.8), vTint, 0.18); // cut glass over a silvered back: warm, pale
    vec3 body = ivory * (sky * uSkyGain * 0.6 + uSunColor * uSunI * 0.62 * through);
    // the glint: mirror-backed facets throw sun straight back
    float g = pow(max(dot(R, uSunDir), 0.0), 50.0);
    g *= 0.15 + 2.0 * pow(fract(vPhase * 91.7), 4.0); // a few gems flash hard, most just shimmer
    vec3 col = body + sky * fres * 0.6 + uSunColor * uSunI * g * 70.0 * sqrt(vDim) * mix(vec3(1.0), vTint, 0.55);
    // night: floodlit glow + glints from searchlights around the tower
    vec3 nightCol = mix(vec3(1.0, 0.93, 0.8), vTint, 0.45) * uFloodColor * uFlood * 0.85; // lit glass + mirror backing: brighter than the stone it hangs on
    for (int i = 0; i < 6; i++) {
      float gs = pow(max(dot(R, uSpot[i]), 0.0), 70.0);
      nightCol += mix(vec3(1.0), vTint * vTint * vTint, 0.8) * gs * 12.0 * vDim * uFlood;
    }
    col = mix(col, nightCol + sky * fres * 0.3, uNight);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// the count the test hook reports: set once the instanced mesh exists
function reportGems(n: number) { G.gems = n; }

export default function Novagems() {
  const { size, viewport } = useThree();
  const mesh = useMemo(() => {
    const { points, available } = gemPoints(COUNT);
    if (process.env.NODE_ENV !== "production") console.info(`novagems: ${COUNT} placed from ${available} anchor spots`);
    // a brilliant-ish faceted gem: squashed octahedron with a flat table, ~5 cm across
    // only the front half of the octahedron (4 facets, not 8): the back sits against the tower and at 5 cm
    // nobody sees it turn. drawn double sided so a gem twisted round still shows its facets
    const R = 0.03, v = [[R, 0, 0], [0, R, 0], [-R, 0, 0], [0, -R, 0]], tip = [0, 0, R];
    const pos: number[] = [];
    for (let i = 0; i < 4; i++) pos.push(...v[i], ...v[(i + 1) % 4], ...tip);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.scale(1, 1.35, 0.7);
    const phase = new Float32Array(COUNT), tint = new Float32Array(COUNT * 3);
    const keys = Object.keys(COLORS);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < COUNT; i++) {
      phase[i] = rnd();
      let r = rnd(), k = keys[0];
      for (const key of keys) { r -= COLORS[key][3]; if (r <= 0) { k = key; break; } }
      tint.set(COLORS[k].slice(0, 3), i * 3);
    }
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
    geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
    const mat = new THREE.ShaderMaterial({ vertexShader: logDepthVert(vert), fragmentShader: logDepthFrag(frag), uniforms: { ...gemUniforms, ...ERA, uTime: U.uTime, uFlood: U.uFlood, uFloodColor: U.uFloodColor }, side: THREE.DoubleSide });
    const m = new THREE.InstancedMesh(geo, mat, COUNT);
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < COUNT; i++) {
      mtx.makeTranslation(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]);
      m.setMatrixAt(i, mtx);
    }
    // cull as one blob around the tower (the shader swings + grows them a little, so pad the sphere)
    m.computeBoundingSphere(); m.boundingSphere!.radius += 6;
    return backdrop(m); // the pool mirror + shadow map skip 102k gems

  }, []);
  useEffect(() => reportGems(mesh.count), [mesh]);
  useFrame(() => { gemUniforms.uPx.value = size.height * viewport.dpr * 0.5; });
  return <primitive object={mesh} />;
}
