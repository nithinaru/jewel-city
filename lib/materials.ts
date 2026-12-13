import * as THREE from "three";

// uniforms shared by every patched material, so one write changes the whole world
export const U = {
  uTime: { value: 0 },
  uFlood: { value: 0 },
  uFloodColor: { value: new THREE.Color("#ffd9a8") },
  uRecessColor: { value: new THREE.Color("#ffc2a0") },
};

export const NOISE_GLSL = /* glsl */ `
float jcHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float jcNoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(jcHash(i), jcHash(i + vec3(1,0,0)), f.x), mix(jcHash(i + vec3(0,1,0)), jcHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(jcHash(i + vec3(0,0,1)), jcHash(i + vec3(1,0,1)), f.x), mix(jcHash(i + vec3(0,1,1)), jcHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float jcFbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * jcNoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

export type Finish = {
  color: string;
  roughness?: number;
  metalness?: number;
  grain?: number; // world-space color variation strength
  grainScale?: number;
  courses?: number; // stone block coursing height in meters, 0 = none
  flood?: number; // how strongly night floodlights hit this surface
  recess?: number; // glows rose at night (archway recesses)
  contact?: number; // darkening near the ground
  emissive?: string;
  emissiveIntensity?: number;
  side?: THREE.Side;
};

const cache = new Map<string, THREE.MeshStandardMaterial>();

export function finish(f: Finish): THREE.MeshStandardMaterial {
  const key = JSON.stringify(f);
  const hit = cache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({
    color: f.color, roughness: f.roughness ?? 0.85, metalness: f.metalness ?? 0,
    emissive: f.emissive ?? "#000000", emissiveIntensity: f.emissiveIntensity ?? 1, side: f.side ?? THREE.FrontSide,
  });
  const grain = f.grain ?? 0.08, scale = f.grainScale ?? 0.6, courses = f.courses ?? 0;
  const flood = f.flood ?? 0, recess = f.recess ?? 0, contact = f.contact ?? 0.25;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 jcW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          jcW = instanceMatrix * jcW;
        #endif
        vWPos = (modelMatrix * jcW).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWPos;
        uniform float uTime; uniform float uFlood; uniform vec3 uFloodColor; uniform vec3 uRecessColor;
        ${NOISE_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float jcG = jcFbm(vWPos * ${scale.toFixed(3)});
        diffuseColor.rgb *= mix(1.0 - ${grain.toFixed(3)}, 1.0 + ${grain.toFixed(3)}, jcG);
        ${courses > 0 ? `float jcC = abs(fract(vWPos.y / ${courses.toFixed(3)}) - 0.5);
        diffuseColor.rgb *= mix(0.93, 1.0, smoothstep(0.0, 0.035, 0.5 - jcC));` : ""}
        diffuseColor.rgb *= mix(1.0 - ${contact.toFixed(3)}, 1.0, smoothstep(0.0, 2.2, vWPos.y));`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        {
          vec3 jcN = inverseTransformDirection(normal, viewMatrix);
          float up = max(jcN.y, 0.0);
          // hidden floods (ryan's system): set low and behind banners, aimed up the walls. so each wall gets
          // scallops of light at the base that fade and merge going up. the tower (flood > 1.2) is lit from
          // searchlights on the roofs around it, so it stays bright all the way up.
          float tower = step(1.2, ${flood.toFixed(3)});
          float hp = exp(-max(vWPos.y, 0.0) / 16.0) * 0.85 + 0.15;
          float ht = mix(0.62, 0.85, smoothstep(5.0, 125.0, vWPos.y)); // roof searchlights converge high: brighter toward the top
          float h = mix(hp, ht, tower);
          float sc = 0.5 + 0.5 * cos(6.2832 * (vWPos.x + vWPos.z) / 13.0);
          float scallop = mix(1.0, 0.45 + 0.75 * sc * sc, exp(-max(vWPos.y, 0.0) / 9.0) * (1.0 - tower));
          float facing = 1.0 - 0.8 * up;
          vec3 towerCol = mix(vec3(1.0, 0.9, 0.8), vec3(1.0, 0.99, 0.97), smoothstep(5.0, 110.0, vWPos.y)); // a touch warmer at the base, white up top
          vec3 fc = mix(uFloodColor, towerCol, tower);
          totalEmissiveRadiance += fc * uFlood * ${flood.toFixed(3)} * h * scallop * facing * mix(diffuseColor.rgb, vec3(0.95), 0.5 * tower); // the floodlit tower reads white, not cream
          totalEmissiveRadiance += uRecessColor * uFlood * ${recess.toFixed(3)} * diffuseColor.rgb;
        }`);
  };
  m.customProgramCacheKey = () => key;
  cache.set(key, m);
  return m;
}

// guérin's palette (facts.json > palette_1915 and colortypes_samples)
export const PAL = {
  travertine: "#dccdab", // colortypes sample #d3c5a2, lifted a touch: plates are aged
  travertineShade: "#cbb894",
  pink: "#d9a99a", // "pastel pink walls"
  ultramarine: "#3b4f8f", // "ceilings and shells are ultramarine blue"
  burntOrange: "#c9772f", // "burnt orange" domes and capitals
  domeGold: "#d9b25e", // colortypes PoFA dome sample #e3c868
  roofRed: "#a8492b", // colortypes tile roof #b44a28
  glassGreen: "#9fbf86", // horticulture dome #d3e190 under sky
  copperGreen: "#7fa16a", // festival hall dome #acc074
  turquoise: "#5fa3a0",
  lawn: "#4f6b2e",
  sand: "#9a5d37", // "rich cinnamon brown"
  asphalt: "#5b544c",
  lampGreen: "#36513f",
  cypress: "#1f3324",
  palm: "#557a36",
  trunk: "#6b5a45",
};

export const MAT = {
  travertine: () => finish({ color: PAL.travertine, grain: 0.07, grainScale: 0.45, courses: 1.25, flood: 0.85 }),
  travertinePlain: () => finish({ color: PAL.travertine, grain: 0.06, grainScale: 0.5, flood: 0.85 }),
  tower: () => finish({ color: PAL.travertine, grain: 0.06, grainScale: 0.5, courses: 1.1, flood: 1.6, contact: 0.2 }),
  towerTrim: () => finish({ color: "#e8dcc0", grain: 0.04, flood: 1.7 }),
  recess: () => finish({ color: PAL.pink, grain: 0.05, flood: 0.25, recess: 0.22 }),
  shadowBlue: () => finish({ color: PAL.ultramarine, grain: 0.04, flood: 0.1, recess: 0.15 }),
  burnt: () => finish({ color: PAL.burntOrange, roughness: 0.6, grain: 0.05, flood: 0.8 }),
  domeGold: () => finish({ color: PAL.domeGold, roughness: 0.5, metalness: 0.1, grain: 0.04, flood: 0.7 }),
  roof: () => finish({ color: PAL.roofRed, roughness: 0.8, grain: 0.12, grainScale: 1.2, flood: 0.25 }),
  glass: () => finish({ color: PAL.glassGreen, roughness: 0.25, metalness: 0.2, grain: 0.05, flood: 0.4 }),
  copper: () => finish({ color: PAL.copperGreen, roughness: 0.5, metalness: 0.15, grain: 0.06, flood: 0.6 }),
  turquoise: () => finish({ color: PAL.turquoise, roughness: 0.6, grain: 0.04, flood: 0.9 }),
  pink: () => finish({ color: PAL.pink, grain: 0.06, courses: 1.25, flood: 0.55 }),
  // tower-only finishes: flood > 1.2 puts them on the roof searchlights, not the low wall floods
  towerCore: () => finish({ color: "#c9b18c", grain: 0.05, flood: 1.25, contact: 0.1 }),
  towerGold: () => finish({ color: PAL.domeGold, roughness: 0.4, metalness: 0.3, grain: 0.04, flood: 1.5 }),
  // the plates' red + green accents on the tower, red pointed domes, terracotta sculpture
  towerRed: () => finish({ color: "#a8382c", roughness: 0.7, grain: 0.06, flood: 1.3 }),
  towerGreen: () => finish({ color: "#4f8460", roughness: 0.7, grain: 0.06, flood: 1.3 }),
  towerRedDome: () => finish({ color: "#b3452f", roughness: 0.6, grain: 0.08, flood: 1.35 }),
  towerSculpt: () => finish({ color: "#b07658", roughness: 0.75, grain: 0.12, grainScale: 2, flood: 1.3 }),
  // palace domes: green + red like the night colortype; flood > 1.2 so they read lit up high
  domeGreen: () => finish({ color: "#6f9b68", roughness: 0.55, metalness: 0.1, grain: 0.05, flood: 1.25 }),
  domeRed: () => finish({ color: "#a9533b", roughness: 0.6, grain: 0.06, flood: 1.25 }),
  statue: () => finish({ color: "#b8873f", roughness: 0.55, metalness: 0.2, grain: 0.1, grainScale: 2, flood: 1.2 }),
  lamp: () => finish({ color: PAL.lampGreen, roughness: 0.5, metalness: 0.3, grain: 0.05 }),
  cypress: () => finish({ color: PAL.cypress, roughness: 0.95, grain: 0.25, grainScale: 1.8, contact: 0.1 }),
  foliage: () => finish({ color: PAL.palm, roughness: 0.9, grain: 0.22, grainScale: 2.2, contact: 0.1, side: THREE.DoubleSide, flood: 1.0 }),
  trunk: () => finish({ color: PAL.trunk, roughness: 0.95, grain: 0.18, grainScale: 3, courses: 0.35, flood: 0.5 }),
  hill: () => finish({ color: "#6d6a52", roughness: 1, grain: 0.18, grainScale: 0.004, contact: 0 }),
};
