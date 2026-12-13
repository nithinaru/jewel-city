"use client";
import { useMemo } from "react";
import * as THREE from "three";
import marina from "@/lib/marina.json";
import { addColliders } from "@/lib/colliders";
import { patchMorph } from "@/lib/era";
import { NOISE_GLSL, U } from "@/lib/materials";

// today's marina district: ~3,900 overture footprints (incl. openstreetmap) extruded to their mapped heights.
// pastel stucco walls, flat roofs, windows that light up at night. only rises during the 2026 morph
const WALLS = ["#ece3cf", "#efece6", "#e8d8aa", "#e9c6a6", "#cfd5d4", "#e5c9c0", "#cdd1b4", "#e1d6c4", "#f1e7d8", "#d8c9b0"];
const ROOFS = ["#8e8a84", "#7d7a75", "#9a948a", "#6f6c69"];

type B = { h: number; pts: [number, number][] };
const buildings: B[] = (marina.b as number[][]).map(([h, ...xy]) => {
  const pts: [number, number][] = [];
  for (let i = 0; i < xy.length; i += 2) pts.push([xy[i], xy[i + 1]]);
  return { h, pts };
});

let registered = false;
function registerColliders() {
  if (registered) return;
  registered = true;
  addColliders(buildings.map((b) => ({ pts: b.pts, h: b.h, era: "2026" as const })));
}

function build() {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], hgt: number[] = [];
  const c = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  const tri = (p: THREE.Vector3[], want: THREE.Vector3, color: THREE.Color, h: number) => {
    // winding follows the normal we want, whatever order the points came in
    a.subVectors(p[1], p[0]); b.subVectors(p[2], p[0]); n.crossVectors(a, b);
    const order = n.dot(want) >= 0 ? [0, 1, 2] : [0, 2, 1];
    for (const k of order) { pos.push(p[k].x, p[k].y, p[k].z); nor.push(want.x, want.y, want.z); col.push(color.r, color.g, color.b); hgt.push(h); }
  };
  const up = new THREE.Vector3(0, 1, 0);
  buildings.forEach((bl, i) => {
    let pts = bl.pts;
    let area = 0;
    for (let k = 0; k < pts.length; k++) { const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % pts.length]; area += ax * bz - bx * az; }
    if (area < 0) pts = [...pts].reverse();
    const h = bl.h, hash = (i * 2654435761) >>> 0;
    const wall = c.set(WALLS[hash % WALLS.length]).clone().multiplyScalar(0.66 + ((hash >> 8) % 13) / 100); // a bit under white so sunny walls don't clip
    const roof = new THREE.Color(ROOFS[(hash >> 4) % ROOFS.length]);
    for (let k = 0; k < pts.length; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % pts.length];
      const ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
      if (L < 0.05) continue;
      d.set(ez / L, 0, -ex / L);
      const p0 = new THREE.Vector3(ax, 0, az), p1 = new THREE.Vector3(bx, 0, bz), p2 = new THREE.Vector3(bx, h, bz), p3 = new THREE.Vector3(ax, h, az);
      tri([p0, p1, p2], d, wall, h); tri([p0, p2, p3], d, wall, h);
    }
    const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
    for (const [i0, i1, i2] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      tri([i0, i1, i2].map((k) => new THREE.Vector3(pts[k][0], h, pts[k][1])), up, roof, h);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aH", new THREE.Float32BufferAttribute(hgt, 1));
  g.computeBoundingSphere();
  return g;
}

function material() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    patchMorph(s, "2026");
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aH; varying float vH; varying vec3 vWPos; varying vec3 vWN;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvH = aH; vWPos = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normal;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uFlood; varying float vH; varying vec3 vWPos; varying vec3 vWN;
        ${NOISE_GLSL}
        float jcWin;
        float jcLit;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        // windows: 2-3.5 m bays, 3.2 m floors, on walls only and never above the roofline
        jcWin = 0.0; jcLit = 0.0;
        if (abs(vWN.y) < 0.5 && vH > 3.0) {
          // each building gets its own bay width + window shape (seeded by its height: close enough)
          float seed = jcHash(vec3(vH * 3.7, vH * 1.3, 2.0));
          float bay = mix(2.1, 3.6, seed), hw = mix(0.17, 0.3, fract(seed * 7.3));
          float u = dot(vWPos.xz, vec2(-vWN.z, vWN.x));
          vec2 cell = vec2(u / bay, (vWPos.y - 0.9) / 3.2);
          vec2 f = fract(cell);
          float inWin = step(0.5 - hw, f.x) * step(f.x, 0.5 + hw) * step(0.25, f.y) * step(f.y, mix(0.68, 0.8, fract(seed * 3.1)));
          jcWin = inWin * step(0.9, vWPos.y) * step(vWPos.y, vH - 0.9);
          jcLit = step(0.56, jcHash(vec3(floor(cell), floor(vH * 7.0) + floor(vWPos.x * 0.05))));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.19, 0.22), jcWin * 0.8);
        }
        diffuseColor.rgb *= mix(0.94, 1.04, jcNoise(vWPos * 0.4));`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * jcWin * jcLit * uFlood * 1.5;
        // street lights: a warm sodium wash on the lower walls, fading up toward the roofs, plus city skyglow
        float wash = (1.0 - smoothstep(0.0, 11.0, vWPos.y)) * mix(0.6, 1.0, jcNoise(vWPos * 0.08));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.58) * uFlood * (0.2 * wash + 0.04);`);
  };
  m.customProgramCacheKey = () => "jcMarina";
  return m;
}

export default function Marina() {
  const mesh = useMemo(() => {
    registerColliders();
    const m = new THREE.Mesh(build(), material());
    m.castShadow = true; m.receiveShadow = true;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (s) => patchMorph(s, "2026");
    depth.customProgramCacheKey = () => "jcEraDepth2026";
    m.customDepthMaterial = depth;
    m.userData.jcEra = "2026";
    return m;
  }, []);
  return <primitive object={mesh} />;
}
