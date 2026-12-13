// keyboard, drag-to-look and the phone joystick all land here; the player reads it every frame
export const input = {
  keys: new Set<string>(),
  stick: { x: 0, y: 0 }, // phone joystick, -1..1 (y up = forward)
  look: { dx: 0, dy: 0 }, // accumulated drag since the last frame, px
};

let bound = false;
export function bindInput(el: HTMLElement) {
  if (bound) return () => {};
  bound = true;
  const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  const down = (e: KeyboardEvent) => { if (!typing(e)) input.keys.add(e.code); };
  const up = (e: KeyboardEvent) => input.keys.delete(e.code);
  const blur = () => input.keys.clear();
  // drag anywhere on the canvas to look. one pointer at a time; the joystick handles its own
  let drag: number | null = null, lx = 0, ly = 0;
  const pd = (e: PointerEvent) => { if (drag !== null) return; drag = e.pointerId; lx = e.clientX; ly = e.clientY; };
  const pm = (e: PointerEvent) => {
    if (e.pointerId !== drag) return;
    input.look.dx += e.clientX - lx; input.look.dy += e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
  };
  const pu = (e: PointerEvent) => { if (e.pointerId === drag) drag = null; };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);
  el.addEventListener("pointerdown", pd);
  window.addEventListener("pointermove", pm);
  window.addEventListener("pointerup", pu);
  window.addEventListener("pointercancel", pu);
  el.style.touchAction = "none";
  return () => {
    bound = false;
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", blur);
    el.removeEventListener("pointerdown", pd);
    window.removeEventListener("pointermove", pm);
    window.removeEventListener("pointerup", pu);
    window.removeEventListener("pointercancel", pu);
  };
}
