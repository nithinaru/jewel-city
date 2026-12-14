import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// collects primitives per material and merges them, so a whole palace is a few draw calls. parts are also
// bucketed into TILE m squares (by where they sit) so the camera can cull what's behind you
const TILE = 160;
export class Builder {
  private parts = new Map<THREE.Material, Map<string, THREE.BufferGeometry[]>>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  add(mat: THREE.Material, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s: [number, number, number] = [1, 1, 1]) {
    const geo = g.index ? g.toNonIndexed() : g.clone(); // never move a shared geometry in place
    for (const k of Object.keys(geo.attributes)) if (!["position", "normal", "uv", "color"].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((geo.attributes.position.count) * 2), 2));
    this.e.set(rx, ry, rz, "YXZ");
    this.q.setFromEuler(this.e);
    this.m.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(...s));
    geo.applyMatrix4(this.m);
    let tiles = this.parts.get(mat);
    if (!tiles) this.parts.set(mat, (tiles = new Map()));
    const k = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    let list = tiles.get(k); if (!list) tiles.set(k, (list = []));
    list.push(geo);
    return this;
  }
  // box sitting on y (bottom at y)
  box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, ry);
  }
  cyl(mat: THREE.Material, x: number, y: number, z: number, rTop: number, rBot: number, h: number, seg = 16, open = false) {
    return this.add(mat, new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open), x, y + h / 2, z);
  }
  // half sphere / dome with profile squash: dome(radius, height)
  dome(mat: THREE.Material, x: number, y: number, z: number, r: number, h: number, seg = 32) {
    const g = new THREE.SphereGeometry(1, seg, Math.max(6, seg / 3), 0, Math.PI * 2, 0, Math.PI / 2);
    return this.add(mat, g, x, y, z, 0, 0, 0, [r, h, r]);
  }
  lathe(mat: THREE.Material, x: number, y: number, z: number, pts: [number, number][], seg = 24) {
    return this.add(mat, new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg), x, y, z);
  }
  // a wall slab with round-headed arch openings, extruded along its thickness. faces +z before rotation
  archWall(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, t: number, arches: { cx: number; w: number; h: number }[], ry = 0) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
    for (const a of arches) {
      const r = a.w / 2, spring = a.h - r;
      const p = new THREE.Path();
      p.moveTo(a.cx - r, 0); p.lineTo(a.cx - r, spring);
      p.absarc(a.cx, spring, r, Math.PI, 0, true);
      p.lineTo(a.cx + r, 0); p.lineTo(a.cx - r, 0);
      s.holes.push(p);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 14 });
    g.translate(0, 0, -t / 2);
    return this.add(mat, g, x, y, z, ry);
  }
  // barrel vault ceiling for an arch passage (inside of a half cylinder), axis along z before rotation
  vault(mat: THREE.Material, x: number, y: number, z: number, r: number, len: number, ry = 0) {
    const g = new THREE.CylinderGeometry(r, r, len, 20, 1, true, -Math.PI / 2, Math.PI);
    g.scale(-1, 1, 1); // flip so we see the inside
    return this.add(mat, g, x, y, z, ry, -Math.PI / 2, 0);
  }
  // gabled roof: triangular prism, ridge along x before rotation, sits on y
  prism(mat: THREE.Material, x: number, y: number, z: number, len: number, width: number, h: number, ry = 0) {
    const s = new THREE.Shape();
    s.moveTo(-width / 2, 0); s.lineTo(width / 2, 0); s.lineTo(0, h); s.lineTo(-width / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
    g.translate(0, 0, -len / 2);
    g.rotateY(Math.PI / 2);
    return this.add(mat, g, x, y, z, ry);
  }
  meshes(opts:{ cast?: boolean; receive?: boolean } = {}) {
    const out: THREE.Mesh[] = [];
    for (const [mat, tiles] of this.parts) for (const geos of tiles.values()) {
      const g = mergeGeometries(geos, false);
      if (!g) continue;
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = opts.cast ?? true;
      mesh.receiveShadow = opts.receive ?? true;
      out.push(mesh);
    }
    return out;
  }
  group(opts?: { cast?: boolean; receive?: boolean }) {
    const g = new THREE.Group();
    for (const m of this.meshes(opts)) g.add(m);
    return g;
  }
}
