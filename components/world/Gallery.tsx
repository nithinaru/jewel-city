"use client";
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tagEra } from "@/lib/era";
import { Builder } from "@/lib/builder";
import { finish } from "@/lib/materials";
import { addRoofPoly, registerSolid } from "@/lib/solid";
import { STATS } from "@/lib/stats";
import paintings from "@/lib/paintings.json";
import world from "@/lib/world.json";
import { GALLERY_CEIL, GALLERY_CURVE, galleryPortals, standing } from "./FineArts";
import { instanced, man, peopleMaterial, woman, MEN, WOMEN, type Inst } from "./Expo";
import { sky } from "./Halls";

// the fine arts galleries, 1915: you walk in from the lagoon through the three portals. macomber names the
// one-man rooms: "no. 79, portraits and still life by william m. chase; 78, childe hassam's radically
// impressionist work; 77, gari melchers' pictures of dutch types and scenes; 76, the charming western pictures of
// arthur f. mathews and francis mccomas ... 75, the john s. sargent room, containing among other works his famous
// early portrait of mme. gautrin" (madame x), "no. 87, devoted to the old-masterlike works of frank duveneck",
// the whistler room (28), and cheney's monets in room 61. room numbers are theirs; where each sits along the
// crescent is our layout. the canvases are public domain scans (credits in public/archive/CREDITS.md)
const RING = world.fineArts.ring as [number, number][];
const [RX, RZ] = world.fineArts.rotunda;
const R_OUT = (163.5 * 0.3048) / 2;
type P = keyof typeof paintings;
const ROOMS: { name: string; art: P }[] = [
  { name: "GALLERY 75 · SARGENT", art: "sargent" },
  { name: "GALLERY 76 · MATHEWS & McCOMAS", art: "mathews" },
  { name: "GALLERY 77 · MELCHERS", art: "melchers" },
  { name: "GALLERY 78 · HASSAM", art: "hassam" },
  { name: "GALLERY 79 · CHASE", art: "chase" },
  { name: "GALLERY 87 · DUVENECK", art: "duveneck" },
  { name: "WHISTLER ROOM · 28", art: "whistler" },
  { name: "GALLERY 61 · MONET", art: "monet" },
];
let seed = 75;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <V,>(a: V[]) => a[Math.floor(rnd() * a.length)];

// where a ray from the lagoon face, going into the gallery, meets the back wall
function backWall(px: number, pz: number, dx: number, dz: number) {
  let best = Infinity;
  for (let i = 0; i < RING.length - 1; i++) {
    const [ax, az] = RING[i], [bx, bz] = RING[i + 1];
    const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-6) continue;
    const t = ((ax - px) * ez - (az - pz) * ex) / den, u = ((ax - px) * dz - (az - pz) * dx) / den;
    if (t > 3 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return best;
}
function frameAt(u: number) {
  const p = GALLERY_CURVE.getPointAt(u), tg = GALLERY_CURVE.getTangentAt(u);
  let nx = tg.z, nz = -tg.x; // into the gallery (away from the lagoon)
  if (nx * (-544 - p.x) + nz * (-114 - p.z) > 0) { nx = -nx; nz = -nz; }
  return { x: p.x, z: p.z, nx, nz, tx: tg.x, tz: tg.z, w: backWall(p.x, p.z, nx, nz) };
}

function roomSigns() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 1024;
  const g = c.getContext("2d")!;
  ROOMS.forEach((r, i) => {
    const y = i * 84;
    g.fillStyle = "#2a2420"; g.fillRect(0, y, 1024, 84);
    g.strokeStyle = "#c9a35a"; g.lineWidth = 5; g.strokeRect(8, y + 8, 1008, 68);
    g.fillStyle = "#efe2c4"; g.font = `600 42px "Iowan Old Style", "Palatino Linotype", Georgia, serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(r.name.split("").join(String.fromCharCode(8202)), 512, y + 44, 960);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return t;
}
function signPlane(i: number, w: number) {
  const g = new THREE.PlaneGeometry(w, w / 12.2), uv = g.attributes.uv as THREE.BufferAttribute;
  const v0 = (i * 84) / 1024, v1 = ((i + 1) * 84) / 1024;
  for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) > 0.5 ? v0 : v1);
  return mergeGeometries([g.clone().translate(0, 0, 0.01), g.clone().rotateY(Math.PI).translate(0, 0, -0.01)])!;
}
// a canvas with its uv rect in the atlas (the atlas is flipped: v grows down in the image)
function canvasGeo(k: P, h: number) {
  const r = paintings[k], w = h * r.aspect;
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) > 0.5 ? r.u1 : r.u0, uv.getY(i) > 0.5 ? 1 - r.v0 : 1 - r.v1);
  return { g, w };
}

// which painting hangs in slot i of a room: the room's own artist first (both canvases), then the others
const KEYS = Object.keys(paintings) as P[];
function artFor(room: number, i: number) {
  const own = ROOMS[room % ROOMS.length].art, two = (own + "2") as P;
  const mine = [own, ...(two in paintings ? [two] : [])];
  if (i < mine.length) return mine[i];
  const rest = KEYS.filter((k) => !mine.includes(k));
  return rest[(room * 5 + i * 3) % rest.length];
}

let built: { group: THREE.Group; solid1915: THREE.Group; doors: THREE.Group } | null = null;
function build() {
  if (built) return built;
  seed = 75;
  const group = new THREE.Group(), solid1915 = new THREE.Group();
  const hb = new Builder(), sb = new Builder();
  const floorM = finish({ color: "#7a5a3e", grain: 0.05, grainScale: 0.25, roughness: 0.6 });
  const burlap = finish({ color: "#9a9077", grain: 0.05, grainScale: 0.4 });
  const gold = finish({ color: "#b58c42", roughness: 0.4, metalness: 0.5, grain: 0.03 });
  const marble = finish({ color: "#ece6da", roughness: 0.35, grain: 0.03 });
  const velvet = finish({ color: "#3d4a36", roughness: 0.95, grain: 0.04 });
  const floor = new THREE.ShapeGeometry(new THREE.Shape(RING.map(([x, z]) => new THREE.Vector2(x, -z))));
  floor.rotateX(-Math.PI / 2);
  hb.add(floorM, floor, 0, 0.03, 0);
  const L = GALLERY_CURVE.getLength(), portals = galleryPortals();
  // partitions every ~16 m, not across a portal and not behind the rotunda
  const cuts: number[] = [];
  for (let s = 9; s < L - 8; s += 1) {
    const u = s / L, f = frameAt(u);
    if (Math.hypot(f.x - RX, f.z - RZ) < R_OUT + 8 || !isFinite(f.w)) continue;
    if (portals.some((p) => Math.abs(p.u - u) * L < 5)) continue;
    if (cuts.length && s - cuts[cuts.length - 1] * L < 16) continue;
    cuts.push(u);
  }
  const bounds = [0, ...cuts, 1];
  // rooms: the stretches between partitions, named in order out from the main (rotunda) entrance
  const live: number[] = []; // bounds index -> room number, or -1 for the bits behind the rotunda
  let room = 0;
  for (let r = 0; r < bounds.length - 1; r++) {
    const f = frameAt((bounds[r] + bounds[r + 1]) / 2);
    live.push(Math.hypot(f.x - RX, f.z - RZ) < R_OUT + 6 || !isFinite(f.w) ? -1 : room++);
  }
  const roomOf = (u: number) => { for (let r = 0; r < bounds.length - 1; r++) if (u >= bounds[r] && u <= bounds[r + 1]) return live[r]; return -1; };
  const H = GALLERY_CEIL - 0.05, T = 0.5, DOOR = 3.2;
  const canvases: THREE.BufferGeometry[] = [];
  const counts = new Map<number, number>(); // paintings hung so far, per room
  const hang = (rm: number, x: number, z: number, ry: number, room: number, h: number) => {
    if (rm < 0) return;
    const i = counts.get(rm) ?? 0; counts.set(rm, i + 1);
    const k = artFor(room, i), hh = Math.min(h, (room === 0 && i === 0) ? 3.2 : h);
    const { g, w } = canvasGeo(k, hh);
    canvases.push(g.clone().rotateY(ry).translate(x + Math.sin(ry) * 0.06, 3.1, z + Math.cos(ry) * 0.06));
    hb.add(gold, new THREE.BoxGeometry(w + 0.34, hh + 0.34, 0.1), x, 3.1, z, ry);
    return w;
  };
  // partitions, with paintings either side of the doorway on both faces
  for (const u of cuts) {
    const f = frameAt(u), ry = Math.atan2(f.nx, f.nz) + Math.PI / 2;
    const a0 = 1.0, a1 = f.w - 1.0, mid = (a0 + a1) / 2;
    for (const [s0, s1] of [[a0, mid - DOOR / 2], [mid + DOOR / 2, a1]] as [number, number][]) {
      const m = (s0 + s1) / 2, len = s1 - s0;
      sb.add(burlap, new THREE.BoxGeometry(len, H, T), f.x + f.nx * m, H / 2, f.z + f.nz * m, ry);
      for (const side of [-1, 1]) {
        const rm = roomOf(Math.min(0.999, Math.max(0.001, u + side * 0.004)));
        const n = len > 9 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const at = s0 + (len * (k + 0.5)) / n;
          hang(rm, f.x + f.nx * at + f.tx * side * (T / 2 + 0.06), f.z + f.nz * at + f.tz * side * (T / 2 + 0.06), Math.atan2(f.tx * side, f.tz * side), rm, 2.3);
        }
      }
    }
    hb.add(burlap, new THREE.BoxGeometry(DOOR, H - 4.2, T), f.x + f.nx * mid, 4.2 + (H - 4.2) / 2, f.z + f.nz * mid, ry);
  }
  // the outer walls inside: burlap lining (the red is the outside paint), broken at the portals, hung every ~7 m
  let area = 0;
  for (let i = 0; i < RING.length - 1; i++) area += RING[i][0] * RING[i + 1][1] - RING[i + 1][0] * RING[i][1];
  const inward = area > 0 ? 1 : -1;
  const proj = (x: number, z: number) => { let bu = 0, bd = Infinity; for (let k = 0; k <= 120; k++) { const p = GALLERY_CURVE.getPointAt(k / 120), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; bu = k / 120; } } return bu; };
  for (let i = 0; i < RING.length - 1; i++) {
    const [ax, az] = RING[i], [bx, bz] = RING[i + 1], EL = Math.hypot(bx - ax, bz - az);
    if (EL < 2) continue;
    const ux = (bx - ax) / EL, uz = (bz - az) / EL, nx = -uz * inward, nz = ux * inward, ry = Math.atan2(-uz, ux);
    const gaps: [number, number][] = [];
    for (const d of portals) {
      const t = (d.x - ax) * ux + (d.z - az) * uz, off = Math.abs((d.x - ax) * nx + (d.z - az) * nz);
      if (t > 2.5 && t < EL - 2.5 && off < 2.5) gaps.push([t - 2.3, t + 2.3]);
    }
    const spans: [number, number][] = [];
    let t0 = 0.5;
    for (const [g0, g1] of gaps.sort((p, q) => p[0] - q[0])) { spans.push([t0, g0]); t0 = g1; }
    spans.push([t0, EL - 0.5]);
    for (const [s0, s1] of spans) {
      if (s1 - s0 < 1) continue;
      const m = (s0 + s1) / 2;
      hb.add(burlap, new THREE.BoxGeometry(s1 - s0, H, 0.1), ax + ux * m + nx * 0.95, H / 2, az + uz * m + nz * 0.95, ry);
      const n = Math.floor((s1 - s0) / 7);
      for (let k = 0; k < n; k++) {
        const at = s0 + ((s1 - s0) * (k + 0.5)) / n, x = ax + ux * at + nx * 1.06, z = az + uz * at + nz * 1.06;
        // skip where a partition meets this wall
        if (cuts.some((u) => { const f = frameAt(u); const e = f.w; return Math.min(Math.hypot(f.x - x, f.z - z), Math.hypot(f.x + f.nx * e - x, f.z + f.nz * e - z)) < 2.2; })) continue;
        const rm = roomOf(proj(x, z));
        hang(rm, x, z, Math.atan2(nx, nz), rm, 2.0);
      }
    }
  }
  // per room: its sign, a statue on a plinth, a velvet bench, a skylight, visitors
  const st = roomSigns(), signM = new THREE.MeshStandardMaterial({ map: st, roughness: 0.7 });
  const visitors: Inst[] = [];
  const skyQuads: number[] = [];
  for (let r = 0; r < bounds.length - 1; r++) {
    const rm = live[r];
    if (rm < 0) continue;
    const u0 = bounds[r], u1 = bounds[r + 1], f = frameAt((u0 + u1) / 2), info = ROOMS[rm % ROOMS.length];
    hb.add(signM, signPlane(ROOMS.indexOf(info), 5.2), f.x + f.nx * f.w / 2, 6.2, f.z + f.nz * f.w / 2, Math.atan2(f.tx, f.tz));
    const sx = f.x + f.nx * f.w * 0.36, sz = f.z + f.nz * f.w * 0.36;
    sb.box(marble, sx, 0, sz, 1.1, 1.1, 1.1);
    hb.add(marble, standing().clone(), sx, 1.1, sz, Math.atan2(-f.nx, -f.nz), 0, 0, [2.3, 2.3, 2.3]);
    sb.add(velvet, new THREE.BoxGeometry(0.8, 0.45, 3.2), f.x + f.nx * f.w * 0.62, 0.225, f.z + f.nz * f.w * 0.62, Math.atan2(f.nx, f.nz));
    const n = 5;
    for (let k = 0; k < n; k++) {
      const a = frameAt(u0 + ((u1 - u0) * (k + 0.1)) / n), b = frameAt(u0 + ((u1 - u0) * (k + 0.9)) / n);
      const p = [[a.x + a.nx * a.w * 0.25, a.z + a.nz * a.w * 0.25], [a.x + a.nx * a.w * 0.75, a.z + a.nz * a.w * 0.75], [b.x + b.nx * b.w * 0.75, b.z + b.nz * b.w * 0.75], [b.x + b.nx * b.w * 0.25, b.z + b.nz * b.w * 0.25]];
      const y = GALLERY_CEIL - 0.03;
      for (const [i0, i1, i2] of [[0, 2, 1], [0, 3, 2], [0, 1, 2], [0, 2, 3]]) skyQuads.push(p[i0][0], y, p[i0][1], p[i1][0], y, p[i1][1], p[i2][0], y, p[i2][1]);
    }
    for (let i = 0; i < 8; i++) {
      const uu = u0 + (u1 - u0) * (0.15 + rnd() * 0.7), q = frameAt(uu), d = q.w * (0.15 + rnd() * 0.7);
      const x = q.x + q.nx * d, z = q.z + q.nz * d;
      if (Math.hypot(x - sx, z - sz) < 1.6) continue;
      // most look at the walls: the near partition or the back wall
      const look = rnd(), w = rnd() < 0.55;
      const a = look < 0.4 ? Math.atan2(q.nx, q.nz) : look < 0.7 ? Math.atan2(q.tx, q.tz) : Math.atan2(-q.tx, -q.tz);
      visitors.push({ x, z, a: a + (rnd() - 0.5) * 0.4, k: w ? 1 : 0, color: new THREE.Color(pick(w ? WOMEN : MEN)).getHex() });
    }
  }
  const atlas = new THREE.TextureLoader().load("/tex/paintings.jpg");
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8;
  const canvasM = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.75 });
  const skyGeo = new THREE.BufferGeometry();
  skyGeo.setAttribute("position", new THREE.Float32BufferAttribute(skyQuads, 3)); skyGeo.computeVertexNormals();
  const skyMesh = new THREE.Mesh(skyGeo, sky); skyMesh.userData.noSolid = true;
  group.add(skyMesh);
  const cm = new THREE.Mesh(mergeGeometries(canvases)!, canvasM); cm.userData.noSolid = true;
  group.add(cm);
  const pm = peopleMaterial(false);
  group.add(instanced(man(false, "#e3cf8c"), pm, visitors.filter((v) => v.k === 0), { tile: 400, far: 120 }));
  group.add(instanced(woman(false, "#f2ede2"), pm, visitors.filter((v) => v.k === 1), { tile: 400, far: 120 }));
  for (const m of hb.meshes({ cast: false, receive: true })) { m.userData.noSolid = true; group.add(m); }
  for (const m of sb.meshes({ cast: true, receive: true })) solid1915.add(m);
  group.add(solid1915);
  tagEra(group, "1915");
  // today the doors are shut (the gallery is an event hall, not a walk-in museum)
  const db = new Builder(), doorM = finish({ color: "#6e5440", age: "#7a6450", grain: 0.05 });
  for (const p of portals) db.add(doorM, new THREE.BoxGeometry(4.4, 7.5, 0.4), p.x + p.nx * 0.2, 3.75, p.z + p.nz * 0.2, Math.atan2(p.nx, p.nz));
  const doors = tagEra(db.group({ cast: true, receive: true }), "2026") as THREE.Group;
  STATS.gallery = { rooms: room, paintings: canvases.length, people: visitors.length };
  return (built = { group, solid1915, doors });
}

addRoofPoly("both", RING, GALLERY_CEIL, 17.3);
registerSolid("1915", () => build().solid1915);
registerSolid("2026", () => build().doors);

const xs = RING.map((p) => p[0]), zs = RING.map((p) => p[1]);
const BB = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
export default function Gallery() {
  const parts = useMemo(() => build(), []);
  useFrame(({ camera }) => {
    const c = camera.position, dx = Math.max(0, BB.x0 - c.x, c.x - BB.x1), dz = Math.max(0, BB.z0 - c.z, c.z - BB.z1);
    build().group.visible = c.y < 14 && Math.hypot(dx, dz) < 110; // module-level, built once
  });
  return (
    <>
      <primitive object={parts.group} />
      <primitive object={parts.doors} />
    </>
  );
}
