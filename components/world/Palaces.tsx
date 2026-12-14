"use client";
import { useMemo } from "react";
import { tagEra } from "@/lib/era";
import { registerSolid } from "@/lib/solid";
import * as THREE from "three";
import { Builder } from "@/lib/builder";
import { drum, keystone, lantern, pilasterColumn, ribbedDome, urn } from "@/lib/kit";
import { MAT, U } from "@/lib/materials";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { cypress, leafMaterial } from "@/lib/trees";

const PORTAL_CYPRESS = cypress(14, 1.25);
import world from "@/lib/world.json";

const FT = 0.3048;

// arched windows lit from inside at night (the colortype's rows of glowing arches). intensity set per look
export const windowGlow = new THREE.MeshStandardMaterial({ color: "#3b3229", emissive: "#ffb85c", emissiveIntensity: 0, roughness: 0.4 });
windowGlow.userData.jcSolo = true;
export function archPane(w: number, h: number) {
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
  return new THREE.ShapeGeometry(s, 8);
}
type P = (typeof world.palaces)[number];

// shared heights (official guide): 70 ft cornice, 113 ft gables, 160 ft central domes
const CORNICE = 70 * FT, GABLE = 113 * FT, DOME = 160 * FT;

function facade(b: Builder, M: ReturnType<typeof mats>, cx: number, cz: number, len: number, ry: number, portal: boolean, open = false) {
  // outer arcade wall with round-headed niches; pink wall shows through behind
  const bay = 9.0, nb = Math.max(3, Math.floor(len / bay));
  const step = len / nb;
  const arches: { cx: number; w: number; h: number }[] = [];
  const mid = Math.floor(nb / 2);
  for (let i = 0; i < nb; i++) {
    const ax = -len / 2 + step * (i + 0.5);
    if (portal && Math.abs(i - mid) <= 1) continue;
    arches.push({ cx: ax, w: 4.2, h: 10.5 });
  }
  if (portal) arches.push({ cx: -len / 2 + step * (mid + 0.5), w: 13, h: 19 });
  const t = 1.4;
  const dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  b.archWall(M.stone, cx, 1.2, cz, len, CORNICE - 1.2, t, arches, ry);
  // a lit window at the back of each small niche, on the pink wall behind
  for (const a of arches) {
    if (a.w > 6) continue;
    const ux = Math.cos(ry), uz = -Math.sin(ry);
    b.add(M.win, archPane(2.3, 5.2), cx + ux * a.cx - dir.x * 0.64, 5.4, cz + uz * a.cx - dir.z * 0.64, ry);
  }
  // keystones over the niches, engaged columns on the piers between them (the arcade order)
  const ux = Math.cos(ry), uz = -Math.sin(ry), face = t / 2 + 0.02;
  const small = arches.filter((a) => a.w < 6).sort((p, q) => p.cx - q.cx);
  for (const a of arches) keystone(b, M.trim, cx + ux * a.cx + dir.x * face, 1.2 + a.h - Math.min(1.1, a.w * 0.12), cz + uz * a.cx + dir.z * face, Math.min(1.1, a.w * 0.12) * 1.2, ry);
  for (let k = 0; k < small.length; k++) {
    const u = small[k].cx + step / 2;
    if (u > len / 2 - 1 || (k + 1 < small.length && small[k + 1].cx - small[k].cx > step * 1.5)) continue;
    pilasterColumn(b, M.stone, M.trim, cx + ux * u + dir.x * face, 1.2, cz + uz * u + dir.z * face, 0.5, 13.2, ry);
  }
  // the cornice (stepped: bed molding under the corona) + parapet line, urns over every other pier
  const sx = Math.abs(Math.cos(ry)) > 0.5;
  b.box(M.trim, cx + dir.x * 0.45, CORNICE - 0.7, cz + dir.z * 0.45, sx ? len + 1 : 2.0, 0.7, sx ? 2.0 : len + 1);
  b.box(M.trim, cx + dir.x * 0.6, CORNICE, cz + dir.z * 0.6, Math.abs(Math.cos(ry)) > 0.5 ? len + 2 : 2.6, 1.0, Math.abs(Math.cos(ry)) > 0.5 ? 2.6 : len + 2);
  for (let k = 0; k < small.length; k += 2) {
    const u = small[k].cx + step / 2;
    if (u > len / 2 - 2) continue;
    urn(b, M.trim, cx + ux * u + dir.x * 0.2, CORNICE + 2.6, cz + uz * u + dir.z * 0.2, 1.5);
  }
  b.box(M.stone, cx, CORNICE + 1.0, cz, Math.abs(Math.cos(ry)) > 0.5 ? len : 1.6, 1.6, Math.abs(Math.cos(ry)) > 0.5 ? 1.6 : len);
  if (portal) {
    // portal block rising above the cornice, with an ultramarine half-dome recess
    const px = cx + dir.x * 0.4, pz = cz + dir.z * 0.4;
    const pw = step * 3;
    const sideX = Math.abs(Math.cos(ry)) > 0.5;
    b.box(M.stone, px, CORNICE + 2.6, pz, sideX ? pw : 4, 8.5, sideX ? 4 : pw);
    b.box(M.trim, px, CORNICE + 11.1, pz, sideX ? pw + 1.5 : 5, 1.0, sideX ? 5 : pw + 1.5);
    const back = new THREE.Vector3(-dir.x * 3.0, 0, -dir.z * 3.0);
    b.add(M.blue, new THREE.SphereGeometry(6.5, 20, 10, 0, Math.PI, 0, Math.PI / 2), cx + back.x, 1.2 + 19 - 6.5, cz + back.z, ry + Math.PI, 0, 0, [-1, 1, 1]);
    const pa = -len / 2 + step * (mid + 0.5); // the portal arch sits on the middle bay, not always the facade center
    if (!open) GLIMPSES.push({ x: cx + Math.cos(ry) * pa - dir.x * 0.64, z: cz - Math.sin(ry) * pa - dir.z * 0.64, rx: Math.cos(ry), rz: -Math.sin(ry), ix: -dir.x, iz: -dir.z });
    // a pair of cypresses in front of the portal ("like sentinels in front of the arches")
    for (const s of [-1, 1]) {
      const off = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry)).multiplyScalar(s * 9.5);
      b.add(leafMaterial(), PORTAL_CYPRESS, cx + dir.x * 5 + off.x, 0, cz + dir.z * 5 + off.z, ry + s);
    }
  }
}

function mats() {
  return { domeGreen: MAT.domeGreen(), domeRed: MAT.domeRed(), win: windowGlow, stone: MAT.travertine(), trim: MAT.travertinePlain(), pink: MAT.pink(), recess: MAT.recess(), blue: MAT.shadowBlue(), roof: MAT.roof(), dome: MAT.domeGold(), burnt: MAT.burnt(), cypress: MAT.cypress(), glass: MAT.glass(), copper: MAT.copper(), turq: MAT.turquoise() };
}

// the halls you can't walk into still show through their portals: one flat panel per portal that draws a room
// behind it (interior mapping: the floor, booths down both walls, lit windows, skylights, the crowd), so the
// fair reads as open and busy. lit warmer than outside by day, glowing at night
const GLIMPSES: { x: number; z: number; rx: number; rz: number; ix: number; iz: number }[] = [];
function glimpseMesh() {
  const W = 13, H = 12.5, parts: THREE.BufferGeometry[] = [];
  for (const g of GLIMPSES) {
    const sh = new THREE.Shape().moveTo(-W / 2, 0).lineTo(W / 2, 0).lineTo(W / 2, H).absarc(0, H, W / 2, 0, Math.PI, false).lineTo(-W / 2, 0);
    const geo = new THREE.ShapeGeometry(sh, 16).translate(0, 1.2, 0);
    geo.rotateY(Math.atan2(-g.ix, -g.iz)).translate(g.x, 0, g.z);
    const n = geo.attributes.position.count, R = new Float32Array(n * 3), I = new Float32Array(n * 3), O = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { R.set([g.rx, 0, g.rz], k * 3); I.set([g.ix, 0, g.iz], k * 3); O.set([g.x, 1.2, g.z], k * 3); }
    geo.setAttribute("aR", new THREE.BufferAttribute(R, 3)); geo.setAttribute("aI", new THREE.BufferAttribute(I, 3)); geo.setAttribute("aO", new THREE.BufferAttribute(O, 3));
    parts.push(geo);
  }
  const m = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  m.onBeforeCompile = (s) => {
    s.uniforms.uFlood = U.uFlood;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aR; attribute vec3 aI; attribute vec3 aO; varying vec3 vWP; varying vec3 vR; varying vec3 vI; varying vec3 vO;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vR = aR; vI = aI; vO = aO;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWP; varying vec3 vR; varying vec3 vI; varying vec3 vO; uniform float uFlood;
        float jcH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec3 jcRoom(){
          vec3 d = normalize(vWP - cameraPosition), o = vWP - vO;
          float px = dot(o, vR), py = o.y, dx = dot(d, vR), dy = d.y, dz = max(dot(d, vI), 1e-3);
          const float W = 6.5, H = 19.0, D = 30.0;
          float tb = D / dz, ts = (sign(dx) * W - px) / (abs(dx) < 1e-4 ? 1e-4 : dx), tf = dy < 0.0 ? -py / dy : (H - py) / max(dy, 1e-4);
          float t = min(tb, min(ts, tf));
          vec3 h = vec3(px + dx * t, py + dy * t, dz * t);
          vec3 col;
          if (t == tf && dy < 0.0) { // floor boards, worn paths
            col = mix(vec3(0.46, 0.35, 0.24), vec3(0.33, 0.24, 0.16), step(0.9, fract(h.x * 1.3)));
          } else if (t == tf) { // ceiling: trusses and skylights
            col = mix(vec3(0.62, 0.56, 0.46), vec3(1.5, 1.42, 1.25), step(0.68, fract(h.z / 7.0)) * step(abs(h.x), 4.5));
          } else {
            // walls (side or back): exhibitors' booths along the bottom, lit arched windows above
            float u = t == ts ? h.z : h.x + 40.0;
            float bay = fract(u / 5.5), id = floor(u / 5.5);
            vec3 awn = mix(vec3(0.72, 0.3, 0.22), mix(vec3(0.22, 0.38, 0.52), vec3(0.24, 0.42, 0.3), step(0.5, jcH(vec2(id, 3.0)))), step(0.4, jcH(vec2(id, 1.0))));
            col = vec3(0.86, 0.79, 0.65);
            float booth = step(h.y, 3.0) * step(0.08, bay) * step(bay, 0.92);
            col = mix(col, mix(vec3(0.5, 0.42, 0.33), vec3(0.95, 0.88, 0.7), step(1.2, h.y) * step(h.y, 2.4)), booth);
            col = mix(col, awn, step(2.6, h.y) * step(h.y, 3.4) * step(0.05, bay) * step(bay, 0.95));
            col = mix(col, vec3(1.35, 1.12, 0.8), step(5.5, h.y) * step(h.y, 9.5) * step(0.35, bay) * step(bay, 0.65));
          }
          col *= 0.55 + 0.45 * smoothstep(D * 1.2, 0.0, t * dz);
          // the crowd: two rows of people at different depths, so they slide past each other as you move
          for (int k = 0; k < 3; k++) {
            float zc = D * (0.22 + 0.24 * float(k)), tc = zc / dz;
            if (tc > t) continue;
            vec2 q = vec2(px + dx * tc, py + dy * tc);
            float w = 0.62, cell = floor(q.x / w + float(k) * 0.37), r = jcH(vec2(cell, float(k) + 0.5));
            float hg = 1.5 + r * 0.32, cx = (cell + 0.5 - float(k) * 0.37) * w;
            float body = step(abs(q.x - cx), 0.17 + 0.05 * step(0.5, r) * smoothstep(0.9, 0.0, q.y)) * step(q.y, hg - 0.22);
            float head = step(length(vec2(q.x - cx, q.y - hg + 0.1)), 0.11);
            float hat = step(abs(q.x - cx), 0.2 + 0.08 * r) * step(abs(q.y - hg + 0.02), 0.025);
            if (step(0.3, r) * max(max(body, head), hat) > 0.5) {
              vec3 suit = mix(vec3(0.13, 0.11, 0.1), vec3(0.88, 0.85, 0.78), step(0.55, jcH(vec2(cell, 9.0 + float(k)))));
              col = mix(suit * (0.7 + 0.1 * float(k)), vec3(0.8, 0.62, 0.48), head * (1.0 - hat));
              break;
            }
          }
          // daylight inside is dimmer than out; at night the halls are the bright thing
          return col * mix(0.62, 0.9, uFlood) * vec3(1.0, 0.93, 0.82);
        }`)
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( jcRoom(), opacity );");
  };
  m.customProgramCacheKey = () => "jcGlimpse";
  return new THREE.Mesh(mergeGeometries(parts)!, m);
}

// the palaces you can walk into (the hall inside is built in Halls.tsx)
export const OPEN_PALACES = new Set(["palace_of_transportation"]);
export const HORT_DRUM = world.horticulture.domeD / 2 + 4.5; // outer radius of the conservatory drum
// how far the portal opening reaches along a facade, so the plinth and inner wall leave a gap for it
const PORTAL_GAP = 13;
// facade() puts the portal on the middle bay, which is a half bay off center when the bay count is even
export const portalOffset = (len: number) => { const nb = Math.max(3, Math.floor(len / 9.0)); return -len / 2 + (len / nb) * (Math.floor(nb / 2) + 0.5); };

function palace(b: Builder, M: ReturnType<typeof mats>, p: P, i: number) {
  const { x, z, w, d } = p;
  const southFacing = z > -200; // south row faces the gardens
  const portals = { s: southFacing, n: !southFacing, e: true, w: true };
  if (!OPEN_PALACES.has(p.id)) {
    b.box(M.trim, x, 0, z, w + 1.6, 1.2, d + 1.6); // plinth
    b.box(M.pink, x, 1.2, z, w - 2.8, CORNICE - 1.4, d - 2.8); // body behind the arcade (pastel pink walls)
  } else {
    // hollow: a plinth ring under the walls and a thin pink wall behind the arcade, both broken at the portals
    // sg: which way the facade's local x runs in world space (the north and east facades are turned round)
    const ring = (len: number, along: "x" | "z", c: number, gap: boolean, y: number, h: number, t: number, mat: THREE.Material, sg = 1) => {
      const o = portalOffset(along === "x" ? w : d) * sg;
      const segs = gap ? [[-len / 2, o - PORTAL_GAP / 2], [o + PORTAL_GAP / 2, len / 2]] : [[-len / 2, len / 2]];
      for (const [a0, a1] of segs) {
        const m = (a0 + a1) / 2, L = a1 - a0;
        if (along === "x") b.box(mat, x + m, y, c, L, h, t); else b.box(mat, c, y, z + m, t, h, L);
      }
    };
    ring(w + 1.6, "x", z + d / 2 - 0.7, portals.s, 0, 1.2, 3.0, M.trim);
    ring(w + 1.6, "x", z - d / 2 + 0.7, portals.n, 0, 1.2, 3.0, M.trim, -1);
    ring(d - 4.4, "z", x + w / 2 - 0.7, portals.e, 0, 1.2, 3.0, M.trim, -1);
    ring(d - 4.4, "z", x - w / 2 + 0.7, portals.w, 0, 1.2, 3.0, M.trim);
    ring(w - 2.8, "x", z + d / 2 - 1.6, portals.s, 1.2, CORNICE - 1.4, 0.4, M.pink);
    ring(w - 2.8, "x", z - d / 2 + 1.6, portals.n, 1.2, CORNICE - 1.4, 0.4, M.pink, -1);
    ring(d - 3.6, "z", x + w / 2 - 1.6, portals.e, 1.2, CORNICE - 1.4, 0.4, M.pink, -1);
    ring(d - 3.6, "z", x - w / 2 + 1.6, portals.w, 1.2, CORNICE - 1.4, 0.4, M.pink);
  }
  const open = OPEN_PALACES.has(p.id);
  facade(b, M, x, z + d / 2 - 0.7, w, 0, portals.s, open);
  facade(b, M, x, z - d / 2 + 0.7, w, Math.PI, portals.n, open);
  facade(b, M, x + w / 2 - 0.7, z, d, Math.PI / 2, true, open);
  facade(b, M, x - w / 2 + 0.7, z, d, -Math.PI / 2, true, open);
  // roofs: red tile slopes over the outer halls, a clerestory up to the gables, a central dome
  const rw = w - 6, rd = d - 6;
  b.prism(M.roof, x, CORNICE + 0.2, z - rd * 0.36, rw, rd * 0.26, 5.5);
  b.prism(M.roof, x, CORNICE + 0.2, z + rd * 0.36, rw, rd * 0.26, 5.5);
  b.prism(M.roof, x - rw * 0.4, CORNICE + 0.2, z, rd * 0.46, rw * 0.18, 5.5, Math.PI / 2);
  b.prism(M.roof, x + rw * 0.4, CORNICE + 0.2, z, rd * 0.46, rw * 0.18, 5.5, Math.PI / 2);
  const cw = w * 0.5, cd = d * 0.42;
  b.box(M.stone, x, CORNICE, z, cw, GABLE - CORNICE - 6, cd);
  b.prism(M.roof, x, GABLE - 6, z, cw + 1, cd + 1, 6);
  // clerestory: a row of arched windows along the long sides of the raised center
  for (const sz of [1, -1]) for (let k = 0; k < Math.floor(cw / 6); k++) {
    const wx = x - cw / 2 + 3 + k * 6;
    b.add(M.win, archPane(2.4, 5.2), wx, CORNICE + 4, z + sz * (cd / 2 + 0.05), sz > 0 ? 0 : Math.PI);
  }
  for (const s of [-1, 1]) b.prism(M.stone, x + s * (cw / 2 + 0.2), GABLE - 6.3, z, 0.6, cd + 1.6, 6.6); // gable ends
  if (p.id === "palace_of_machinery") return; // machinery had naves, no central dome
  // central dome: a windowed drum with pilasters, a ribbed dome, an open lantern on top
  drum(b, M.stone, M.trim, M.win, archPane(1.6, 3.4), x, GABLE - 2, z, 10.5, 7.3, 12);
  const domeH = DOME - GABLE - 7.8 - 3.2;
  ribbedDome(b, i % 2 ? M.domeRed : M.domeGreen, M.trim, x, GABLE + 5.3, z, 10.5, domeH, 16, 32);
  lantern(b, M.stone, M.trim, i % 2 ? M.domeRed : M.domeGreen, x, GABLE + 5.3 + domeH - 0.4, z, 1.9);
}

function horticulture(b: Builder, M: ReturnType<typeof mats>) {
  const [x, z] = world.horticulture.pos;
  const [L, D] = world.horticulture.size;
  const R = world.horticulture.domeD / 2, top = world.horticulture.domeH;
  // the wings either side of the dome stay solid; the dome itself is open (Conservatory.tsx fills it)
  const DR = HORT_DRUM, wingL = L / 2 - DR + 2;
  for (const sd of [-1, 1]) {
    const cx = x + sd * (DR - 2 + wingL / 2);
    b.box(M.trim, cx, 0, z, wingL + 1, 1.2, D + 2);
    b.box(M.stone, cx, 1.2, z, wingL, 12, D * 0.8);
    b.box(M.trim, cx, 13.2, z, wingL + 0.75, 0.9, D * 0.8 + 1.5);
    b.prism(M.glass, cx, 14.1, z, wingL - 2, D * 0.7, 6);
  }
  // the drum: a ring of wall, broken north and south for the two entrances
  const N = 48, seg = (2 * Math.PI * (DR - 0.75)) / N + 0.15;
  for (let k = 0; k < N; k++) {
    const a = ((k + 0.5) / N) * Math.PI * 2, cx = x + Math.cos(a) * (DR - 0.75), cz = z + Math.sin(a) * (DR - 0.75);
    const door = Math.abs(Math.cos(a)) < 0.2;
    if (!door) b.box(M.stone, cx, 0, cz, seg, 21.2, 1.5, -a + Math.PI / 2);
    else b.box(M.stone, cx, 9, cz, seg, 12.2, 1.5, -a + Math.PI / 2); // over the doorway
    b.box(M.trim, x + Math.cos(a) * (DR + 0.1), door ? 8.4 : 0, z + Math.sin(a) * (DR + 0.1), seg, door ? 0.6 : 1.2, 0.6, -a + Math.PI / 2);
  }
  b.cyl(M.trim, x, 21.2, z, R + 5, R + 4.6, 1.2, 32, true);
  const lid = new THREE.RingGeometry(R - 0.2, DR + 0.6, 48, 1).rotateX(-Math.PI / 2);
  b.add(M.trim, lid, x, 22.4, z);
  b.add(M.trim, lid.clone().rotateX(Math.PI), x, 22.35, z);
  ribbedDome(b, M.glass, M.copper, x, 22.4, z, R, top - 22.4 - 6.4, 28, 40); // glass dome on copper ribs
  b.cyl(M.copper, x, top - 6.4, z, 4.8, 3.6, 6.4, 16); // "the basket atop is over thirty-three feet in diameter"
  // eight smaller domes and half-domes around it (official guide)
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const dx = Math.cos(a) * (R + 12), dz = Math.sin(a) * (R + 6) * 0.9;
    if (k === 2 || k === 6) { // north + south: the entrances into the dome, a columned porch instead
      const sz = Math.sign(dz), pz = z + sz * (DR + 3.5);
      for (const cx of [-5.5, -2, 2, 5.5]) b.cyl(M.trim, x + cx, 0, pz, 0.55, 0.65, 12, 12);
      b.box(M.trim, x, 12, pz, 13.5, 1.4, 3.2);
      b.box(M.stone, x, 13.4, pz, 12.5, 2.2, 2.6);
      continue;
    }
    b.cyl(M.stone, x + dx, 1.2, z + dz, 5, 5, 14, 16);
    b.dome(M.glass, x + dx, 15.2, z + dz, 5, 5, 16);
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) { // tall spires at the corners of the pool front
    b.cyl(M.trim, x + s * (L / 2 - 6), 0, z + e * (D / 2 - 2), 1.2, 2.0, 30, 8);
    b.cyl(M.burnt, x + s * (L / 2 - 6), 30, z + e * (D / 2 - 2), 0.05, 1.0, 8, 8);
  }
}

function festivalHall(b: Builder, M: ReturnType<typeof mats>) {
  const [x, z] = world.festivalHall.pos;
  const R = world.festivalHall.domeD / 2, top = world.festivalHall.top, lan = world.festivalHall.lantern;
  const domeTop = top - lan;
  b.box(M.trim, x, 0, z, 92, 1.2, 80);
  b.box(M.stone, x, 1.2, z, 88, 18, 74);
  b.box(M.trim, x, 19.2, z, 90, 1.0, 76);
  b.cyl(M.stone, x, 1.2, z, R + 1.5, R + 2, 26, 32);
  b.cyl(M.trim, x, 27.2, z, R + 2.4, R + 2.2, 1.2, 32);
  ribbedDome(b, M.copper, M.trim, x, 28.4, z, R, domeTop - 28.4, 20, 40);
  // lantern 65 ft (todd)
  b.cyl(M.stone, x, domeTop, z, 3.2, 3.6, lan * 0.45, 12);
  b.cyl(M.trim, x, domeTop + lan * 0.45, z, 2.2, 2.8, lan * 0.25, 12);
  b.cyl(M.burnt, x, domeTop + lan * 0.7, z, 0.15, 2.0, lan * 0.3, 10);
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const cx = x + s * 36, cz = z + e * 30;
    b.cyl(M.stone, cx, 19.2, cz, 6, 6, 8, 16);
    b.dome(M.copper, cx, 27.2, cz, 6, 7, 20);
    b.cyl(M.burnt, cx, 34.2, cz, 0.1, 0.8, 4, 8);
  }
  // the big arched window facing the gardens
  b.box(M.recess, x - R - 1.2, 2, z, 0.6, 22, 22);
}

// triumphal arches of the rising and setting sun, east and west sides of the court of the universe:
// 60 x 127 ft footprint, 157 ft high, barrel vault 52 ft wide x 92 ft high (todd)
function courtArches(b: Builder, M: ReturnType<typeof mats>) {
  const { x: cx, z: cz, r } = world.court;
  const H = 157 * FT, wd = 60 * FT, ln = 127 * FT, vw = 52 * FT, vh = 92 * FT;
  for (const s of [-1, 1]) {
    const x = cx + s * (r + wd / 2);
    for (const e of [-1, 1]) b.archWall(M.stone, x + e * (wd / 2 - 1.2), 0, cz, ln, H * 0.78, 2.4, [{ cx: 0, w: vw, h: vh }], Math.PI / 2);
    b.box(M.stone, x, vh, cz, wd - 2.4, H * 0.78 - vh, ln);
    b.vault(M.blue, x, vh - vw / 2, cz, vw / 2 - 0.1, wd - 2.4, Math.PI / 2);
    b.box(M.trim, x, H * 0.78, cz, wd + 1.5, 1.4, ln + 1.5);
    b.box(M.stone, x, H * 0.78 + 1.4, cz, wd - 1, H * 0.22 - 4, ln - 6);
    // the nations of the east / west groups on top, as a massed silhouette
    b.box(MAT.statue(), x, H - 2.6, cz, 6, 6, 12);
    b.box(MAT.statue(), x, H - 2.6, cz - 9, 3, 4.5, 4);
    b.box(MAT.statue(), x, H - 2.6, cz + 9, 3, 4.5, 4);
  }
}

export function buildPalaces() {
  const b = new Builder();
  const M = mats();
  // horticulture has its own shape (glass dome, low wings): horticulture() below, not the standard palace box
  world.palaces.forEach((p, i) => { if (p.id !== "palace_of_horticulture") palace(b, M, p, i); });
  horticulture(b, M);
  festivalHall(b, M);
  courtArches(b, M);
  return b;
}

// built once, shared by the renderer and the collision grid (the palace of fine arts is in FineArts.tsx)
let palacesGroup: THREE.Group | null = null;
export const getPalaces = () => {
  if (palacesGroup) return palacesGroup;
  const g = buildPalaces().group();
  g.add(glimpseMesh());
  // glass lets the sun through: no hard shadow from the domes and skylights (the conservatory is sunlit)
  const glass = MAT.glass();
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === glass) o.castShadow = false; });
  return (palacesGroup = tagEra(g, "1915") as THREE.Group);
};
registerSolid("1915", getPalaces);

export default function Palaces() {
  const group = useMemo(() => getPalaces(), []);
  return <primitive object={group} />;
}
