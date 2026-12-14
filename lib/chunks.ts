import * as THREE from "three";

// big instanced sets split into square tiles so the frustum culls what's off screen, plus a distance cutoff
// for small props (a parked car 400 m away is a few pixels). one InstancedMesh per tile per geometry
export type Item = { x: number; z: number; a?: number; y?: number; s?: [number, number, number]; color?: number };
const culled: { m: THREE.Object3D; c: THREE.Vector3; max: number }[] = [];

export function chunked(geo: THREE.BufferGeometry, mat: THREE.Material, items: Item[], tile: number, maxDist = Infinity, opts: { cast?: boolean; receive?: boolean } = {}) {
  const g = new THREE.Group();
  const tiles = new Map<string, Item[]>();
  for (const it of items) {
    const k = `${Math.floor(it.x / tile)},${Math.floor(it.z / tile)}`;
    let l = tiles.get(k); if (!l) tiles.set(k, (l = [])); l.push(it);
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), T = new THREE.Vector3(), col = new THREE.Color();
  for (const list of tiles.values()) {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    let cx = 0, cz = 0;
    list.forEach((it, i) => {
      M.compose(T.set(it.x, it.y ?? 0, it.z), Q.setFromAxisAngle(up, it.a ?? 0), it.s ? S.set(...it.s) : S.set(1, 1, 1));
      m.setMatrixAt(i, M);
      if (it.color !== undefined) m.setColorAt(i, col.setHex(it.color));
      cx += it.x; cz += it.z;
    });
    m.computeBoundingSphere();
    m.castShadow = opts.cast ?? false; m.receiveShadow = opts.receive ?? true; m.userData.noSolid = true;
    g.add(m);
    if (maxDist < Infinity) culled.push({ m, c: new THREE.Vector3(cx / list.length, 0, cz / list.length), max: maxDist + tile * 0.7 });
  }
  return g;
}

// once a frame: hide far tiles (cheap, a few hundred distance checks)
export function cullTick(cam: THREE.Vector3) {
  for (const t of culled) {
    const dx = t.c.x - cam.x, dz = t.c.z - cam.z, d = Math.sqrt(dx * dx + dz * dz + cam.y * cam.y * 0.25);
    t.m.visible = d < t.max;
  }
}
