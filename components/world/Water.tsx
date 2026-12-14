"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { eraUp } from "@/lib/era";
import { G } from "@/lib/game";
import { BACKDROP, NO_MIRROR } from "@/lib/layers";
import * as THREE from "three";
import { logDepthFrag, logDepthVert } from "@/lib/logdepth";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { NOISE_GLSL, U } from "@/lib/materials";

// still pool water: planar mirror with fresnel, a faint wind ripple and a deep green-black body.
// hdr reflection (Reflector renders into a half float target), so lit stone stays bright in it.
const shader = {
  name: "PoolWater",
  uniforms: {
    color: { value: new THREE.Color("#ffffff") },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    uTime: U.uTime,
    uDeep: { value: new THREE.Color("#0e1a17") },
    uFlood: U.uFlood,
    uSky: { value: new THREE.Color("#f5d5a2") },
    uRipple: { value: 0.0058 },
  },
  vertexShader: logDepthVert(/* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv; varying vec3 vWPos;
    void main(){
      vUv = textureMatrix * vec4(position, 1.0);
      vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`),
  fragmentShader: logDepthFrag(/* glsl */ `
    uniform sampler2D tDiffuse; uniform vec3 uDeep; uniform float uTime; uniform vec3 uSky; uniform float uRipple;
    varying vec4 vUv; varying vec3 vWPos;
    ${NOISE_GLSL}
    void main(){
      vec3 V = normalize(cameraPosition - vWPos);
      float cosT = max(V.y, 0.0);
      float fres = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);
      // two drifting noise layers nudge the lookup: barely-there wind on the surface
      vec2 p = vWPos.xz;
      vec2 w = vec2(jcNoise(vec3(p * 0.35, uTime * 0.25)), jcNoise(vec3(p * 0.35 + 7.1, uTime * 0.22))) - 0.5;
      w += (vec2(jcNoise(vec3(p * 1.7, uTime * 0.6)), jcNoise(vec3(p * 1.7 + 3.3, uTime * 0.55))) - 0.5) * 0.4;
      vec4 uv = vUv; uv.xy += w * uv.w * uRipple;
      vec3 refl = texture2DProj(tDiffuse, uv).rgb;
      // not a perfect mirror: reflection loses some light and picks up a sky sheen where the ripple tilts it
      float sheen = smoothstep(0.08, 0.3, length(w)) * 0.18;
      vec3 col = mix(uDeep, refl * 0.72 + uSky * sheen, clamp(fres + 0.15, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }`),
};

export const waterSky = shader.uniforms.uSky;

export function makePool(geo: THREE.BufferGeometry, ripple = 0.0058, size = 512) {
  const r = new Reflector(geo, { textureWidth: size, textureHeight: size, clipBias: 0.003, shader, multisample: 0 });
  (r.material as THREE.ShaderMaterial).uniforms.uRipple.value = ripple;
  // the mirror skips the backdrop layer (far city, gems, boats...): nobody sees those in a garden pool
  const base = r.getReflectionCamera.bind(r);
  r.getReflectionCamera = (cam: THREE.Camera) => { const c = base(cam); c.layers.disable(BACKDROP); c.layers.disable(NO_MIRROR); return c; };
  return r;
}

const show = (o: THREE.Object3D, v: boolean) => { o.visible = v; };
const centers = new WeakMap<THREE.BufferGeometry, THREE.Vector2>();
function center(g: THREE.BufferGeometry) {
  let c = centers.get(g);
  if (!c) { g.computeBoundingBox(); const b = g.boundingBox!; c = new THREE.Vector2((b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2); centers.set(g, c); }
  return c;
}

export default function Water({ geometry }: { geometry: THREE.BufferGeometry }) {
  const mesh = useMemo(() => {
    const m = makePool(geometry);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.05;
    return m;
  }, [geometry]);
  // the 1915 pools: gone once the wave passes them (the mirror can't sink, so it just goes)
  useFrame(() => {
    const c = center(geometry);
    show(mesh, eraUp(c.x, c.y, "1915", G.eraT) > 0.5);
  });
  return <primitive object={mesh} />;
}
