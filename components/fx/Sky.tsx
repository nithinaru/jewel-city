"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { logDepthFrag, logDepthVert } from "@/lib/logdepth";
import { NOISE_GLSL, U } from "@/lib/materials";

// sky dome: horizon -> zenith gradient, a warm glow around the sun and a haze band that matches the fog,
// so far geometry melts into it. no stars, ever.
export const skyUniforms = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uFog: { value: new THREE.Color() },
  uSunI: { value: 1 },
  uGain: { value: 1 },
  uDrift: U.uTime, // clouds drift on the world clock (film-safe: it runs on the film clock there)
};

const vert = /* glsl */ `
  varying vec3 vDir;
  void main(){
    vDir = normalize(position);
    // a real sphere (not pinned to the far plane) so the pool reflector's clip plane keeps it
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const frag = /* glsl */ `
  uniform vec3 uSunDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uFog; uniform float uSunI; uniform float uGain; uniform float uDrift;
  varying vec3 vDir;
  ${NOISE_GLSL}
  void main(){
    vec3 d = normalize(vDir);
    float h = d.y;
    float up = clamp(h, 0.0, 1.0);
    // three stops: warm haze at the horizon, pale clear blue in the middle, deep blue overhead (no purple mud)
    vec3 mid = mix(vec3(dot(uZenith, vec3(0.33))), uZenith, 0.55) * 1.35 + vec3(0.02, 0.05, 0.08) * uSunI; // no blue lift at night
    vec3 col = up < 0.38 ? mix(uHorizon, mid, smoothstep(0.0, 0.38, up)) : mix(mid, uZenith, smoothstep(0.38, 0.95, up));
    float mu = max(dot(d, uSunDir), 0.0);
    // forward scattering glow, wider near the horizon
    col += uGlow * (pow(mu, 6.0) * 0.55 + pow(mu, 48.0) * 0.6) * (0.4 + 0.6 * (1.0 - up));
    // sun disk (a real light source, may bloom)
    col += uGlow * smoothstep(0.99955, 0.99975, mu) * 22.0 * uSunI;
    // thin high cloud: stretched fbm on a dome, lit warm on the sun side, gone near the zenith
    if (h > 0.0) {
      vec2 cuv = d.xz / (h + 0.12) * 0.62 + vec2(uDrift * 0.0035, uDrift * 0.0012); // slow drift off the ocean
      float c = jcFbm(vec3(cuv.x * 0.9, cuv.y * 2.6, 3.7 + uDrift * 0.0015)); // and slowly change shape
      c = smoothstep(0.46, 0.74, c) * smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.35, 0.7, h));
      vec3 cloudCol = mix(uHorizon * 1.08, uGlow * 1.3, pow(mu, 3.0)) + uZenith * 0.15;
      col = mix(col, cloudCol, c * 0.62);
    }
    // low glow where the fair's light hits the haze (night) / warm dust (day)
    col += uGlow * exp(-max(h, 0.0) * 14.0) * 0.35;
    // haze band at the horizon blends into the fog color
    col = mix(col, uFog, smoothstep(0.16, 0.0, abs(h)) * 0.7);
    if (h < 0.0) col = mix(uFog, uFog * 0.6, clamp(-h * 4.0, 0.0, 1.0));
    gl_FragColor = vec4(col * uGain, 1.0);
  }
`;

// the sky alone, for baking environment maps (own uniforms so the live sky isn't touched)
export function skyScene(u: typeof skyUniforms) {
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ vertexShader: logDepthVert(vert), fragmentShader: logDepthFrag(frag), uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  m.scale.setScalar(40000); m.frustumCulled = false;
  scene.add(m);
  return scene;
}

export default function Sky() {
  const mat = useMemo(() => new THREE.ShaderMaterial({ vertexShader: logDepthVert(vert), fragmentShader: logDepthFrag(frag), uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false }), []);
  return (
    <mesh material={mat} renderOrder={-10} frustumCulled={false} scale={40000}>
      <sphereGeometry args={[1, 48, 24]} />
    </mesh>
  );
}
