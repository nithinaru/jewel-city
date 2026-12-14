// keyboard, mouse look (pointer lock), touch drag and the phone joystick all land here; the player reads it
export const input = {
  keys: new Set<string>(),
  sprint: false, // the Sprint button locks sprint on (Shift still works on its own)
  pressed: new Set<string>(), // edge-triggered (Space, F, ...): the player consumes these
  stick: { x: 0, y: 0 }, // phone joystick, -1..1 (y up = forward)
  look: { dx: 0, dy: 0 }, // accumulated look since the last frame, px
  locked: false, // mouse captured (desktop)
  sens: 1, // look sensitivity multiplier (settings)
};

const subs = new Set<() => void>();
export const onInputChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const emit = () => subs.forEach((f) => f());

if (typeof window !== "undefined") {
  const s = Number(localStorage.getItem("jc.sens"));
  if (s > 0.05 && s < 5) input.sens = s;
}
export function setSensitivity(v: number) {
  input.sens = v;
  try { localStorage.setItem("jc.sens", String(v)); } catch {}
  emit();
}

let canvas: HTMLElement | null = null;
// click into the scene: the cursor goes away and the mouse turns the camera, like minecraft. esc lets go
export function lockPointer() {
  if (!canvas || document.pointerLockElement === canvas) return;
  const r = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
  r?.catch?.(() => {});
}
export const unlockPointer = () => { if (document.pointerLockElement) document.exitPointerLock(); };

let bound = false;
export function bindInput(el: HTMLElement) {
  if (bound) return () => {};
  bound = true;
  canvas = el;
  const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  const down = (e: KeyboardEvent) => {
    if (typing(e)) return;
    if (e.code === "Escape") unlockPointer(); // browsers do this too, but not every one fires it for synthetic keys
    if (!e.repeat) input.pressed.add(e.code);
    input.keys.add(e.code);
    if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
  };
  const up = (e: KeyboardEvent) => input.keys.delete(e.code);
  const blur = () => input.keys.clear();
  // mouse: only while locked. touch: drag anywhere on the canvas (the joystick handles its own)
  const mm = (e: MouseEvent) => {
    if (document.pointerLockElement !== el) return;
    // some browsers spike movementX on the first event after locking: drop silly values
    if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
    input.look.dx += e.movementX; input.look.dy += e.movementY;
  };
  // a click grabs the mouse, a drag doesn't (it'd feel like the page stole your cursor mid-gesture)
  let downX = 0, downY = 0;
  const md = (e: MouseEvent) => { downX = e.clientX; downY = e.clientY; };
  const click = (e: MouseEvent) => { if (e.button === 0 && Math.hypot(e.clientX - downX, e.clientY - downY) < 6) lockPointer(); };
  const lockChange = () => { input.locked = document.pointerLockElement === el; if (!input.locked) input.keys.clear(); emit(); };
  let drag: number | null = null, lx = 0, ly = 0;
  const pd = (e: PointerEvent) => { if (e.pointerType === "mouse" || drag !== null) return; drag = e.pointerId; lx = e.clientX; ly = e.clientY; };
  const pm = (e: PointerEvent) => {
    if (e.pointerId !== drag) return;
    input.look.dx += (e.clientX - lx) * 1.6; input.look.dy -= (e.clientY - ly) * 1.6; // touch: drag down looks up (grab the view)
    lx = e.clientX; ly = e.clientY;
  };
  const pu = (e: PointerEvent) => { if (e.pointerId === drag) drag = null; };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);
  window.addEventListener("mousemove", mm);
  el.addEventListener("mousedown", md);
  el.addEventListener("click", click);
  document.addEventListener("pointerlockchange", lockChange);
  el.addEventListener("pointerdown", pd);
  window.addEventListener("pointermove", pm);
  window.addEventListener("pointerup", pu);
  window.addEventListener("pointercancel", pu);
  el.style.touchAction = "none";
  return () => {
    bound = false; canvas = null;
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", blur);
    window.removeEventListener("mousemove", mm);
    el.removeEventListener("mousedown", md);
    el.removeEventListener("click", click);
    document.removeEventListener("pointerlockchange", lockChange);
    el.removeEventListener("pointerdown", pd);
    window.removeEventListener("pointermove", pm);
    window.removeEventListener("pointerup", pu);
    window.removeEventListener("pointercancel", pu);
  };
}
