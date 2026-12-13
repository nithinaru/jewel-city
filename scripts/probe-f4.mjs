// prints the f4 night metrics at the start spot, same math as the test (dev server)
import { chromium } from "@playwright/test";
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const W = Number(process.env.W || 1440), H = Number(process.env.H || 900);
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: Number(process.env.DPR || 1) });
await p.goto("http://localhost:3100/");
await p.waitForFunction(() => document.body.dataset.ready === "1", null, { timeout: 60000 });
await p.getByRole("button", { name: /play/i }).click();
await p.waitForTimeout(500);
await p.keyboard.press("KeyT"); await p.keyboard.press("KeyT");
await p.waitForTimeout(3500);
const proj = (x, y, z) => p.evaluate(([x, y, z]) => window.__jc.project(x, y, z), [x, y, z]);
async function stats(clip) {
  const buf = await p.screenshot({ clip });
  return p.evaluate(async (b64) => {
    const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
    let r = 0, g = 0, bl = 0, n = 0; const L = [], B = [];
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; bl += d[i + 2]; n++; const rr = d[i] / 255, gg = d[i + 1] / 255, bb = d[i + 2] / 255; L.push(0.2126 * rr + 0.7152 * gg + 0.0722 * bb); B.push(bb - Math.max(rr, gg)); }
    L.sort((a, b) => a - b); B.sort((a, b) => a - b);
    r /= n * 255; g /= n * 255; bl /= n * 255;
    return { r: +r.toFixed(3), g: +g.toFixed(3), b: +bl.toFixed(3), lum: +(0.2126 * r + 0.7152 * g + 0.0722 * bl).toFixed(3), sat: +((Math.max(r, g, bl) - Math.min(r, g, bl)) / Math.max(r, g, bl)).toFixed(3), medL: +L[L.length >> 1].toFixed(3), medB: +B[B.length >> 1].toFixed(3) };
  }, buf.toString("base64"));
}
const box = (cx, cy, w, h) => ({ x: Math.round(Math.max(0, Math.min(W - w, cx - w / 2))), y: Math.round(Math.max(0, Math.min(H - h, cy - h / 2))), width: w, height: h });
const f = await proj(0, 38, 19.3), nr = await proj(16, 100, 0), fr = await proj(70, 100, 0), hz = await proj(-117.2, 40, -474.4);
console.log("tower face", await stats(box(f.x, f.y, 40, 40)), "(need lum>0.72 sat<0.22)");
console.log("halo near", await stats(box(nr.x, nr.y, 14, 14)), "far", await stats(box(fr.x, fr.y, 14, 14)), "(near > far*1.3+0.02)");
console.log("sky top", await stats({ x: 0, y: 0, width: W, height: Math.round(H * 0.12) }), "(medL<0.08 medB<0.1)");
console.log("haze at", hz, await stats(box(hz.x, hz.y, 60, 30)), "(r>1.08g b>1.08g lum>sky+0.03)");
const col = await proj(0, 68, 14);
const diff = async () => {
  const clip = box(col.x, col.y, 70, 70);
  const a = await p.screenshot({ clip }); await p.waitForTimeout(350); const c = await p.screenshot({ clip });
  return p.evaluate(async ([a, c]) => {
    const load = async (b64) => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height; const x = cv.getContext("2d"); x.drawImage(img, 0, 0); return x.getImageData(0, 0, cv.width, cv.height).data; };
    const A = await load(a), C = await load(c); let n = 0;
    for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - C[i]), Math.abs(A[i + 1] - C[i + 1]), Math.abs(A[i + 2] - C[i + 2])) > 12) n++;
    return n / (A.length / 4);
  }, [a.toString("base64"), c.toString("base64")]);
};
console.log("shimmer", await diff(), "(need > 0.005)");
await p.screenshot({ path: "shots/probe-f4.png" });
await b.close();
