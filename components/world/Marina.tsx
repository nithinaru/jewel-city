"use client";
import { useMemo } from "react";
import * as THREE from "three";
import marina from "@/lib/marina.json";
import { patchMorph, tagEra } from "@/lib/era";
import { registerSolid } from "@/lib/solid";
import { NOISE_GLSL, U } from "@/lib/materials";
import { leafMaterial, leafyTree } from "@/lib/trees";

// today's marina district: ~3,100 overture footprints (incl. openstreetmap). each becomes a marina house:
// a garage at street level, 1-3 floors above it with bay windows, a white or spanish-tile parapet, in
// the district's pastel stucco. street fronts + sidewalk trees come from real road centerlines
// (scripts/marina-streets.mjs). only rises during the 2026 morph
const WALLS = ["#f1e6d0", "#f3d3b3", "#eebcaa", "#f1df9f", "#cfe2c8", "#c9dbe6", "#ddd0e2", "#f5f2ea", "#e8c9a4", "#d3dbb6", "#f4d9c6", "#e6e1cf"];
const TRIMS = ["#fbf8f1", "#f4efe2", "#e9e3d4"];
const ROOF = "#7a7671", TILE = "#b65a3c";
const FLOOR = 3.1, GROUND = 3.0, LOT = 7.6;

type B = { h: number; pts: [number, number][]; fronts: number[] };
const D = marina as unknown as { b: number[][]; f: number[][]; t: [number, number, number][] };
const buildings: B[] = D.b.map(([h, ...xy], i) => {
  const pts: [number, number][] = [];
  for (let k = 0; k < xy.length; k += 2) pts.push([xy[k], xy[k + 1]]);
  return { h, pts, fronts: D.f[i] ?? [] };
});

// kind: 0 side/back wall, 1 street front (bay on the left), 6 street front (bay on the right),
// 2 bay window face, 3 flat roof / caps, 4 tile, 5 trim
class Mesh {
  pos: number[] = []; nor: number[] = []; col: number[] = []; info: number[] = []; hgt: number[] = [];
  private n = new THREE.Vector3(); private a = new THREE.Vector3(); private b = new THREE.Vector3();
  // quad p0 p1 p2 p3 facing `want`; u0/u1 = meters along the face at p0/p1, w = face width
  quad(p: THREE.Vector3[], want: THREE.Vector3, c: THREE.Color, kind: number, u0: number, u1: number, w: number, seed: number, h: number) {
    const us = [u0, u1, u1, u0];
    this.a.subVectors(p[1], p[0]); this.b.subVectors(p[2], p[0]); this.n.crossVectors(this.a, this.b);
    const tris = this.n.dot(want) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const k of tris) {
      this.pos.push(p[k].x, p[k].y, p[k].z); this.nor.push(want.x, want.y, want.z); this.col.push(c.r, c.g, c.b);
      this.info.push(kind, us[k], w, seed); this.hgt.push(h);
    }
  }
  tri(p: THREE.Vector3[], want: THREE.Vector3, c: THREE.Color, kind: number, seed: number, h: number) {
    this.a.subVectors(p[1], p[0]); this.b.subVectors(p[2], p[0]); this.n.crossVectors(this.a, this.b);
    const order = this.n.dot(want) >= 0 ? [0, 1, 2] : [0, 2, 1];
    for (const k of order) {
      this.pos.push(p[k].x, p[k].y, p[k].z); this.nor.push(want.x, want.y, want.z); this.col.push(c.r, c.g, c.b);
      this.info.push(kind, 0, 1, seed); this.hgt.push(h);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aInfo", new THREE.Float32BufferAttribute(this.info, 4));
    g.setAttribute("aH", new THREE.Float32BufferAttribute(this.hgt, 1));
    g.computeBoundingSphere();
    return g;
  }
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), DOWN = V(0, -1, 0);

function build() {
  const M = new Mesh();
  buildings.forEach((bl, i) => {
    let pts = bl.pts, area = 0;
    for (let k = 0; k < pts.length; k++) { const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % pts.length]; area += ax * bz - bx * az; }
    if (area < 0) pts = [...pts].reverse();
    area = Math.abs(area / 2);
    const hash = (i * 2654435761) >>> 0, seed = (hash % 997) / 997;
    const wall = new THREE.Color(WALLS[hash % WALLS.length]).multiplyScalar(0.8 + ((hash >> 8) % 9) / 100);
    const trim = new THREE.Color(TRIMS[(hash >> 5) % TRIMS.length]).multiplyScalar(0.86);
    const tile = new THREE.Color(TILE).multiplyScalar(0.85 + ((hash >> 11) % 15) / 100);
    const roof = new THREE.Color(ROOF).multiplyScalar(0.85 + ((hash >> 3) % 20) / 100);
    // height: garage + whole floors + parapet. the mapped height picks the floor count, a few get one more
    const small = area < 32;
    let floors = Math.min(5, Math.max(1, Math.round((bl.h - GROUND) / FLOOR)));
    if (area < 900 && floors < 3 && (hash >> 13) % 4 === 0) floors++;
    const h = small ? 3.2 : GROUND + floors * FLOOR + 0.7 + ((hash >> 7) % 5) * 0.12;
    const tiled = !small && (hash >> 9) % 5 < 2; // spanish tile parapet roof, else a white cornice
    const fronts = new Set(small ? [] : bl.fronts);

    for (let k = 0; k < pts.length; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % pts.length];
      const ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
      if (L < 0.05) continue;
      const tx = ex / L, tz = ez / L, out = V(tz, 0, -tx);
      const at = (u: number, y: number, o = 0) => V(ax + tx * u + out.x * o, y, az + tz * u + out.z * o);
      if (!fronts.has(k)) {
        M.quad([at(0, 0), at(L, 0), at(L, h), at(0, h)], out, wall, 0, 0, L, L, seed, h);
        continue;
      }
      // street front, split into lots ~7.6 m wide: garage + door at the bottom, a bay window above
      const n = Math.max(1, Math.round(L / LOT)), lw = L / n;
      for (let j = 0; j < n; j++) {
        const u0 = j * lw, u1 = u0 + lw, ls = seed + j * 0.137;
        const bay = lw >= 5, right = ((hash >> (j % 7)) & 1) === 1;
        M.quad([at(u0, 0), at(u1, 0), at(u1, h), at(u0, h)], out, wall, bay && right ? 6 : 1, 0, lw, lw, ls, h);
        if (!bay) continue;
        // bay: angled sides, ~0.8 m deep, from above the garage to just under the parapet
        const c = u0 + lw * (right ? 0.6 : 0.4), bw = Math.min(3.8, lw * 0.5), fw = bw - 1.3, dp = 0.8;
        const y0 = GROUND + 0.15, y1 = h - 0.75;
        const ring = [at(c - bw / 2, 0), at(c - fw / 2, 0, dp), at(c + fw / 2, 0, dp), at(c + bw / 2, 0)];
        const sideL = Math.hypot(0.65, dp), faceW = [sideL, fw, sideL];
        for (let f = 0; f < 3; f++) {
          const p = ring[f], q = ring[f + 1], nrm = V(q.z - p.z, 0, -(q.x - p.x)).normalize();
          M.quad([V(p.x, y0, p.z), V(q.x, y0, q.z), V(q.x, y1, q.z), V(p.x, y1, p.z)], nrm, wall, 2, 0, faceW[f], faceW[f], ls, y1);
        }
        // cap + soffit, a little proud of the bay so it reads as a small roof
        const cap = [at(c - bw / 2 - 0.1, 0), at(c - fw / 2 - 0.1, 0, dp + 0.12), at(c + fw / 2 + 0.1, 0, dp + 0.12), at(c + bw / 2 + 0.1, 0)];
        for (const [y, want, col, src] of [[y1 + 0.18, UP, tiled ? tile : trim, cap], [y1, DOWN, trim, cap], [y0, DOWN, trim, ring]] as [number, THREE.Vector3, THREE.Color, THREE.Vector3[]][]) {
          const r = src.map((v) => V(v.x, y, v.z));
          M.tri([r[0], r[1], r[2]], want, col, 3, seed, h); M.tri([r[0], r[2], r[3]], want, col, 3, seed, h);
        }
        for (let f = 0; f < 3; f++) {
          const p = cap[f], q = cap[f + 1], nrm = V(q.z - p.z, 0, -(q.x - p.x)).normalize();
          M.quad([V(p.x, y1, p.z), V(q.x, y1, q.z), V(q.x, y1 + 0.18, q.z), V(p.x, y1 + 0.18, p.z)], nrm, trim, 5, 0, 1, 1, seed, h);
        }
      }
      // top of the street front: spanish tile pent roof, or a white cornice
      if (tiled) {
        const slope = V(out.x * 0.45, 0.75, out.z * 0.45).normalize();
        M.quad([at(0, h - 0.5, 0.75), at(L, h - 0.5, 0.75), at(L, h - 0.05, -0.05), at(0, h - 0.05, -0.05)], slope, tile, 4, 0, L, L, seed, h);
        M.quad([at(0, h - 0.5, 0.75), at(L, h - 0.5, 0.75), at(L, h - 0.5, 0), at(0, h - 0.5, 0)], DOWN, trim, 5, 0, L, L, seed, h);
        M.quad([at(0, h - 0.62, 0.75), at(L, h - 0.62, 0.75), at(L, h - 0.5, 0.75), at(0, h - 0.5, 0.75)], out, tile, 5, 0, L, L, seed, h);
      } else {
        M.quad([at(0, h - 0.42, 0.28), at(L, h - 0.42, 0.28), at(L, h, 0.28), at(0, h, 0.28)], out, trim, 5, 0, L, L, seed, h);
        M.quad([at(0, h - 0.42, 0.28), at(L, h - 0.42, 0.28), at(L, h - 0.42, 0), at(0, h - 0.42, 0)], DOWN, trim, 5, 0, L, L, seed, h);
        M.quad([at(0, h, 0.28), at(L, h, 0.28), at(L, h, 0), at(0, h, 0)], UP, trim, 5, 0, L, L, seed, h);
      }
    }
    const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
    for (const [i0, i1, i2] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      M.tri([i0, i1, i2].map((k) => V(pts[k][0], h, pts[k][1])), UP, roof, 3, seed, h);
    }
  });
  return M.geometry();
}

// windows, garage doors and entry doors are painted in the shader from (kind, u along the face, face width)
function material() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    patchMorph(s, "2026");
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aInfo; attribute float aH; varying vec4 vInfo; varying float vH; varying vec3 vWPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvInfo = aInfo; vH = aH; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uFlood; varying vec4 vInfo; varying float vH; varying vec3 vWPos;
        ${NOISE_GLSL}
        float jcLit; float jcGlass;
        float box2(vec2 p, vec2 lo, vec2 hi){ return step(lo.x, p.x) * step(p.x, hi.x) * step(lo.y, p.y) * step(p.y, hi.y); }
        // a framed window: 0 outside, 1 on the frame, 2 on the glass. arch = round top
        float win(vec2 p, vec2 lo, vec2 hi, float arch){
          float r = (hi.x - lo.x) * 0.5;
          vec2 c = vec2(lo.x + r, hi.y - r);
          bool top = arch > 0.5 && p.y > c.y;
          float inA = top ? step(length(p - c), r) : box2(p, lo, hi);
          float inG = top ? step(length(p - c), r - 0.09) : box2(p, lo + 0.09, hi - 0.09);
          float mull = step(abs(p.x - c.x), 0.022) * step(p.y, c.y + 0.1);
          return inA * (1.0 + inG * (1.0 - mull));
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        jcLit = 0.0; jcGlass = 0.0;
        float kind = floor(vInfo.x + 0.5), u = vInfo.y, w = vInfo.z, sd = vInfo.w;
        vec3 trimC = vec3(0.86, 0.85, 0.82);
        float y = vWPos.y;
        float fl = floor((y - ${GROUND.toFixed(1)}) / ${FLOOR.toFixed(1)});
        float fy = y - ${GROUND.toFixed(1)} - fl * ${FLOOR.toFixed(1)};
        float arch = step(0.6, fract(sd * 13.7));
        float wv = 0.0;
        vec3 paint = diffuseColor.rgb;
        if (kind == 1.0 || kind == 6.0) {
          if (y < ${GROUND.toFixed(1)}) {
            // garage door (paneled), entry door (arched), a small window between when there's room
            float gx0 = 0.7, gx1 = min(3.3, w - 2.4);
            if (box2(vec2(u, y), vec2(gx0 - 0.12, 0.0), vec2(gx1 + 0.12, 2.45)) > 0.5) paint = trimC;
            if (box2(vec2(u, y), vec2(gx0, 0.0), vec2(gx1, 2.33)) > 0.5) {
              vec3 door = mix(vec3(0.82, 0.8, 0.76), vec3(0.42, 0.3, 0.2), step(0.55, fract(sd * 5.3)));
              paint = door * mix(0.8, 1.0, step(0.07, fract(y / 0.48)));
            }
            float dx0 = w - 1.85, dx1 = w - 0.8;
            float dw = win(vec2(u, y), vec2(dx0, 0.0), vec2(dx1, 2.5), 1.0);
            if (dw > 0.5) paint = dw > 1.5 ? mix(vec3(0.24, 0.16, 0.1), vec3(0.14, 0.27, 0.3), step(0.7, fract(sd * 3.1))) : trimC;
            if (gx1 + 0.6 < dx0 - 0.6) wv = win(vec2(u, y), vec2(gx1 + 0.6, 1.1), vec2(dx0 - 0.6, 2.25), 0.0);
          } else if (y < vH - 0.8) {
            // upper floors: a window on the flat wall beside the bay
            float cx = w < 5.0 ? w * 0.5 : (kind == 6.0 ? w * 0.17 : w * 0.83);
            wv = win(vec2(u, fy), vec2(cx - 0.55, 0.75), vec2(cx + 0.55, 2.45), arch);
          }
        } else if (kind == 2.0) {
          // bay faces: mostly glass, frame bands at each floor
          if (y < vH - 0.15) wv = win(vec2(u, fy), vec2(0.16, 0.6), vec2(max(0.5, w - 0.16), 2.55), 0.0);
        } else if (kind == 0.0 && y > ${GROUND.toFixed(1)} && y < vH - 0.9 && w > 5.0) {
          // sides + backs: a few plain windows (party walls hide most of these)
          float cell = floor(u / 4.2), uu = u - cell * 4.2;
          if (jcHash(vec3(cell, fl, sd * 91.0)) > 0.45) wv = win(vec2(uu, fy), vec2(1.55, 0.8), vec2(2.65, 2.4), 0.0);
        } else if (kind == 4.0) {
          // barrel tiles: ridges down the slope, a little uneven
          float r = abs(fract(u / 0.24) - 0.5) * 2.0;
          paint *= mix(0.72, 1.06, smoothstep(0.0, 0.8, 1.0 - r * r)) * mix(0.9, 1.08, jcHash(vec3(floor(u / 0.24), floor(y * 3.0), sd)));
        }
        if (wv > 0.5) {
          jcGlass = step(1.5, wv);
          paint = mix(trimC, vec3(0.13, 0.16, 0.2), jcGlass);
          jcLit = jcGlass * step(0.55, jcHash(vec3(floor(u / 1.6) + floor(vWPos.x * 0.1), fl, sd * 57.0)));
        }
        diffuseColor.rgb = paint * mix(0.95, 1.04, jcNoise(vWPos * 0.6));
        diffuseColor.rgb *= mix(0.82, 1.0, smoothstep(0.0, 1.6, y)); // a bit of grime at the base`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, jcGlass);")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.86, 0.66), fract(vInfo.w * 31.0)) * jcLit * uFlood * 1.6;
        // street lights: a warm sodium wash on the lower walls, fading up toward the roofs, plus city skyglow
        float wash = (1.0 - smoothstep(0.0, 9.0, vWPos.y)) * mix(0.6, 1.0, jcNoise(vWPos * 0.08));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.58) * uFlood * (0.22 * wash + 0.04) * (1.0 - jcGlass);`);
  };
  m.customProgramCacheKey = () => "jcMarina2";
  return m;
}

// sidewalk trees: three crowns so blocks don't repeat
function streetTrees() {
  const o = { detail: 1, lobes: 6 }; // ~2,300 of these: keep them light
  const kinds = [leafyTree({ h: 7.5, r: 2.5, green: "#6b8b45", seed: 5, ...o }), leafyTree({ h: 6.5, r: 2.2, green: "#5b7e3e", seed: 23, ...o }), leafyTree({ h: 8.5, r: 2.8, green: "#7a9550", seed: 41, ...o })];
  const g = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  kinds.forEach(({ crown, trunk }, v) => {
    const list = D.t.filter((_, i) => i % 3 === v);
    for (const [geo, mat] of [[trunk, leafMaterial("bark")], [crown, leafMaterial()]] as const) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, z, s], i) => {
        e.set(Math.sin(i * 1.3) * 0.04, i * 2.39, Math.cos(i * 0.7) * 0.04);
        im.setMatrixAt(i, m.compose(V(x, 0, z), q.setFromEuler(e), V(s, s * (0.9 + (i % 5) * 0.05), s)));
      });
      im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
      g.add(im);
    }
  });
  tagEra(g, "2026");
  return g;
}

let houses: THREE.Mesh | null = null;
const getHouses = () => (houses ??= new THREE.Mesh(build(), material()));
registerSolid("2026", getHouses);

export default function Marina() {
  const { mesh, trees } = useMemo(() => {
    const m = getHouses();
    m.castShadow = true; m.receiveShadow = true;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (s) => patchMorph(s, "2026");
    depth.customProgramCacheKey = () => "jcEraDepth2026";
    m.customDepthMaterial = depth;
    m.userData.jcEra = "2026";
    return { mesh: m, trees: streetTrees() };
  }, []);
  return (
    <>
      <primitive object={mesh} />
      <primitive object={trees} />
    </>
  );
}
