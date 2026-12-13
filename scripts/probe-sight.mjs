// raycasts the real scene: from which garden camera spots is the scintillator's base (y=40) visible,
// and is the tower face at (0,38,19.3) visible too
import { chromium } from "@playwright/test";
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto("http://localhost:3100/");
await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 60000 });
const res = await p.evaluate(() => {
  const st = window.__r3f, V = st.camera.position.constructor, rc = st.raycaster;
  const solid = [];
  st.scene.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && !o.material?.transparent && o.geometry?.boundingSphere !== undefined) solid.push(o); });
  const clear = (from, to) => {
    const d = to.clone().sub(from), L = d.length(); rc.set(from, d.normalize()); rc.far = L - 1; rc.near = 0.1;
    const hit = rc.intersectObjects(solid, false).find((h) => h.object.type !== "Sprite" && h.object.name !== "sky");
    return hit ? Math.round(hit.distance) : null;
  };
  const out = [];
  for (const [x, z] of [[-28.7, 143.7], [30, 140], [35, 150], [40, 120], [0, 150]]) {
    const cam = new V(x, 1.5, z);
    let minY = null;
    for (let y = 20; y <= 200; y += 5) if (clear(cam, new V(-117.2, y, -474.4)) === null) { minY = y; break; }
    out.push({ x, z, minY, hit40: clear(cam, new V(-117.2, 40, -474.4)) });
  }
  return out;
});
console.log(JSON.stringify(res));
await b.close();
