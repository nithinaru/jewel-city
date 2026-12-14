"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { input, lockPointer, onInputChange, setSensitivity } from "@/lib/input";
import { stopGlide, takeOff } from "./Player";
import { G, set, toggleEra, useGame } from "@/lib/game";
import { nextTime, TIME_LABEL } from "@/lib/look";
import { cardEras, cardFor } from "@/lib/cards";
import credits from "@/lib/credits.json";
import styles from "./hud.module.css";
import Minimap, { openMap } from "./Minimap";
import { PERF } from "@/lib/perf";

const CREDITS = credits as Record<string, { caption: string; book: string; via: string }>;

const cycleTime = () => set("time", nextTime(G.time));

// controls card: shows on first spawn, fades after a few seconds. [H] brings it back (or hides it)
const HINT_MS = 7000;
// help and the landmark card share the bottom-left corner, so only one shows. [H] hides the card and brings the
// help in (the card comes back when you close it); the spawn hint just steps aside when a card arrives
const help = { open: true, byUser: false, subs: new Set<() => void>() };
const setHelp = (open: boolean, byUser = false) => { if (open === help.open && byUser === help.byUser) return; help.open = open; help.byUser = open && byUser; help.subs.forEach((f) => f()); };
const useHelp = () => useSyncExternalStore((cb) => { help.subs.add(cb); return () => { help.subs.delete(cb); }; }, () => (help.open ? (help.byUser ? 2 : 1) : 0), () => 1);
function Hint() {
  const state = useHelp(), show = state > 0;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const arm = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setHelp(false), HINT_MS); };
    arm();
    const key = (e: KeyboardEvent) => {
      if (e.code !== "KeyH" || e.repeat || e.target instanceof HTMLInputElement) return;
      if (help.open) setHelp(false); else { setHelp(true, true); arm(); }
    };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); if (timer.current) clearTimeout(timer.current); };
  }, []);
  const rows: [string, string][] = [
    ["WASD", "walk"], ["Shift", "sprint"], ["Space", "jump · twice to glide"], ["F / ␣␣", "fly / land"],
    ["A / D", "bank (flying)"], ["W / S", "dive / climb"], ["E", "1915 ⇄ 2026"], ["T", "time of day"],
    ["M", "map + fast travel"], ["P", "fps"], ["H", "this help"],
  ];
  return (
    <div className={`${styles.hint} ${show ? "" : styles.gone} ${state === 2 ? styles.hintAfter : ""}`} aria-hidden={!show} data-testid="hint" data-show={show ? "1" : "0"}>
      <div className={styles.desk}>
        <div className={styles.hintGrid}>
          {rows.map(([k, v]) => (<div key={k} className={styles.hintRow}><kbd className={styles.kbd}>{k}</kbd><span>{v}</span></div>))}
        </div>
        <div className={styles.hintFoot}>Click the scene to look around · Esc to let go</div>
      </div>
      <span className={styles.touch}>Joystick to walk · drag to look · ✈ to fly</span>
    </div>
  );
}

// phones: a thumb stick bottom left. push past ~92% to run (Player reads input.stick)
const R = 46; // px of thumb travel
const touchQuery = () => typeof window !== "undefined" && (window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);
const useTouch = () => useSyncExternalStore(() => () => {}, touchQuery, () => false);

function Joystick() {
  const knob = useRef<HTMLDivElement>(null);
  const active = useRef<number | null>(null);
  const center = useRef({ x: 0, y: 0 });
  const move = (x: number, y: number) => {
    let dx = x - center.current.x, dy = y - center.current.y;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    input.stick.x = dx / R; input.stick.y = -dy / R;
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const end = () => {
    active.current = null; input.stick.x = 0; input.stick.y = 0;
    if (knob.current) knob.current.style.transform = "";
  };
  return (
    <div
      className={styles.stick}
      data-testid="joystick"
      aria-label="Walk joystick"
      role="presentation"
      onPointerDown={(e) => {
        if (active.current !== null) return;
        const r = e.currentTarget.getBoundingClientRect();
        center.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => { if (e.pointerId === active.current) move(e.clientX, e.clientY); }}
      onPointerUp={(e) => { if (e.pointerId === active.current) end(); }}
      onPointerCancel={(e) => { if (e.pointerId === active.current) end(); }}
    >
      <div ref={knob} className={styles.knob} />
    </div>
  );
}

// the landmark card: archival plate, name, one sourced line. keeps the last card mounted while it slides out
function Card() {
  const near = useGame((g) => g.card), era = useGame((g) => g.era), helpState = useHelp();
  // a card only for what exists in the era you're in (only the palace of fine arts is in both), and not while you've got help open
  const id = near && cardEras(near).includes(era) && helpState !== 2 ? near : null;
  useEffect(() => { if (id && help.open && !help.byUser) setHelp(false); }, [id]);
  const [shown, setShown] = useState<string | null>(id);
  if (id && id !== shown) setShown(id);
  // unmount after the fade even if transitionend never arrives (tab hidden, reduced motion)
  useEffect(() => { if (id || !shown) return; const t = setTimeout(() => setShown(null), 450); return () => clearTimeout(t); }, [id, shown]);
  if (!shown) return null;
  const c = cardFor(shown), cr = c.photo ? CREDITS[c.photo] : undefined;
  return (
    <aside className={`${styles.card} ${id ? "" : styles.cardOut}`} data-testid={id ? "landmark-card" : undefined} aria-hidden={!id} aria-live="polite" onTransitionEnd={() => { if (!id) setShown(null); }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small local archive thumbnails, no optimizer needed */}
      {c.photo && <img className={styles.cardImg} src={`/${c.photo}`} alt={cr?.caption ?? c.name} width={480} height={306} />}
      <div className={styles.cardBody}>
        <h2 className={styles.cardName}>{c.name}</h2>
        <p className={styles.cardText}>{c.text}</p>
        {c.then_now && <p className={styles.cardThen} data-testid="then-now">{c.then_now}</p>}
        {cr && <p className={styles.cardCredit} data-testid="photo-credit">Photo: {cr.caption} ({cr.book.split(" at ")[0]}, 1915 · {cr.via})</p>}
        {c.cite && <p className={styles.cardCredit} data-testid="card-source">Source: {c.cite}</p>}
      </div>
    </aside>
  );
}

// the year, big, with a two-way switch: click either year (or press E)
function EraSwitch({ era }: { era: "1915" | "2026" }) {
  const other = era === "1915" ? "2026" : "1915";
  return (
    <div className={styles.eraWrap}>
      <button className={styles.eraSwitch} onClick={toggleEra} aria-label={`Change era to ${other} (E)`} title="1915 ⇄ 2026 (E)" data-era={era}>
        <span className={`${styles.eraOpt} ${era === "1915" ? styles.eraOn : ""}`}>1915</span>
        <span className={styles.eraArrow} aria-hidden="true">⇄</span>
        <span className={`${styles.eraOpt} ${era === "2026" ? styles.eraOn : ""}`}>2026</span>
      </button>
      <span className={styles.eraKey} aria-hidden="true">E</span>
    </div>
  );
}

const useLocked = () => useSyncExternalStore(onInputChange, () => input.locked, () => false);
const useSens = () => useSyncExternalStore(onInputChange, () => input.sens, () => 1);

// desktop: click into the scene to look around (pointer lock). shown whenever the mouse isn't captured
function LookPrompt() {
  const locked = useLocked();
  if (locked) return <div className={styles.crosshair} aria-hidden="true" />;
  return (
    <button className={styles.lookPrompt} onClick={lockPointer} data-testid="look-prompt">
      Click to look around <span className={styles.lookSub}>Esc to let go</span>
    </button>
  );
}

function Settings() {
  const [open, setOpen] = useState(false);
  const sens = useSens();
  return (
    <div className={styles.settingsWrap}>
      {open && (
        <div className={styles.settings} role="dialog" aria-label="Settings">
          <label className={styles.setRow}>
            <span>Mouse sensitivity</span>
            <input type="range" min={0.2} max={3} step={0.05} value={sens} onChange={(e) => setSensitivity(Number(e.target.value))} aria-label="Mouse sensitivity" />
            <span className={styles.setVal}>{sens.toFixed(2)}×</span>
          </label>
        </div>
      )}
      <button className={styles.btn} onClick={() => setOpen((o) => !o)} aria-label="Settings" title="Settings">
        <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M10 2.5v2.2M10 15.3v2.2M2.5 10h2.2M15.3 10h2.2M4.7 4.7l1.6 1.6M13.7 13.7l1.6 1.6M4.7 15.3l1.6-1.6M13.7 6.3l1.6-1.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}

// phones: jump + fly next to the right thumb
function TouchActions({ mode }: { mode: string }) {
  return (
    <div className={styles.touchActions}>
      <button className={styles.round} aria-label="Jump" onPointerDown={(e) => { e.preventDefault(); input.pressed.add("Space"); }}>
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M10 15V5M5.5 9.5 10 5l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <button className={`${styles.round} ${styles.roundBig} ${mode === "glide" ? styles.roundOn : ""}`} aria-label={mode === "glide" ? "Stop flying" : "Fly"} data-testid="fly-button"
        onPointerDown={(e) => { e.preventDefault(); if (mode === "glide") stopGlide(); else takeOff(); }}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M2.5 13.5 21 6l-4.5 13-4-5.2-6 1.7 3.6-3.6-7.6 1.6Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
      </button>
    </div>
  );
}

// wind: thin streaks rushing out from the middle of the screen once you're flying fast. a 2d canvas, only
// running while you glide
function SpeedLines({ on }: { on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!on) return;
    const c = ref.current!, g = c.getContext("2d")!;
    let raf = 0, last = performance.now(), hidden = false;
    const lines = Array.from({ length: 70 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), v: 0.6 + Math.random() * 0.8, w: 0.6 + Math.random() * 1.2 }));
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const k = Math.min(1, Math.max(0, (G.speed - 22) / 30)); // fades in from ~22 m/s
      // nothing to draw: hide the layer so the compositor skips it, and don't touch the canvas
      const idle = k <= 0.01;
      if (idle !== hidden) { hidden = idle; c.style.display = idle ? "none" : "block"; }
      if (!idle) {
        const dpr = Math.min(1.5, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
        if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        const cx = W / 2, cy = H * 0.46, R = Math.hypot(W, H) * 0.6;
        for (const l of lines) {
          l.r += dt * l.v * (0.6 + k * 1.6);
          if (l.r > 1) { l.r = 0.25 + Math.random() * 0.15; l.a = Math.random() * Math.PI * 2; }
          const r0 = l.r * R, r1 = r0 + R * (0.05 + 0.12 * k) * l.v;
          const ca = Math.cos(l.a), sa = Math.sin(l.a);
          g.strokeStyle = `rgba(255,248,236,${(0.05 + 0.16 * k) * l.r})`; g.lineWidth = l.w;
          g.beginPath(); g.moveTo(cx + ca * r0, cy + sa * r0); g.lineTo(cx + ca * r1, cy + sa * r1); g.stroke();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); g.clearRect(0, 0, c.width, c.height); c.style.display = "none"; };
  }, [on]);
  return <canvas ref={ref} className={styles.speed} aria-hidden="true" />;
}

// a little keycap on each corner button, so nobody has to press esc to find out what it does
const Key = ({ k }: { k: string }) => <kbd className={styles.btnKey} aria-hidden="true">{k}</kbd>;
// sprint: hold Shift, or click to lock it on. lights up while either is happening
function SprintButton() {
  const [on, setOn] = useState(false);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Shift") setHeld(e.type === "keydown"); };
    window.addEventListener("keydown", f); window.addEventListener("keyup", f);
    return () => { window.removeEventListener("keydown", f); window.removeEventListener("keyup", f); };
  }, []);
  return (
    <button className={`${styles.btn} ${on || held ? styles.btnOn : ""}`} onPointerDown={noFocus} onClick={() => { input.sprint = !input.sprint; setOn(input.sprint); }}
      aria-pressed={on} aria-label="Sprint (Shift)" title="Sprint: hold Shift, or click to lock" data-testid="btn-sprint">
      <Key k="Shift" /><span>Sprint</span>
    </button>
  );
}
// buttons shouldn't keep focus after a click, or the next Space press would click them again
const noFocus = (e: React.PointerEvent) => { if (e.pointerType === "mouse") e.preventDefault(); };

// [P]: fps + what the gpu drew last frame + the render scale auto quality picked
function FpsMeter() {
  const [on, setOn] = useState(false);
  const [txt, setTxt] = useState<{ fps: string; rest: string }>({ fps: "", rest: "" });
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === "KeyP" && !e.repeat && !(e.target instanceof HTMLInputElement)) setOn((v) => !v); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      const p = PERF;
      setTxt({ fps: `${Math.round(p.fps)} fps`, rest: `${p.ms.toFixed(1)} ms\n${p.calls} draws · ${(p.tris / 1e6).toFixed(2)}M tris\nscale ${p.dpr.toFixed(2)}x${p.tier ? ` · low ${p.tier}` : ""}` });
    }, 250);
    return () => clearInterval(id);
  }, [on]);
  if (!on) return null;
  return <div className={styles.fps} data-testid="fps"><div className={styles.fpsBig}>{txt.fps}</div>{txt.rest}</div>;
}

export default function Hud() {
  const started = useGame((g) => g.started);
  const era = useGame((g) => g.era);
  const time = useGame((g) => g.time);
  const touch = useTouch();
  const film = useGame((g) => g.film !== null);
  const mode = useGame((g) => g.mode);

  useEffect(() => {
    if (!started) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      if (e.code === "KeyT") cycleTime();
      if (e.code === "KeyE") toggleEra();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [started]);

  if (!started) {
    return (
      <div className={styles.title}>
        <div className={styles.titleInner}>
          <h1 className={styles.h1}>Jewel City, 1915</h1>
          <p className={styles.sub}>Walk the Panama-Pacific Exposition at full scale, where San Francisco&apos;s Marina District stands today.</p>
          <button className={styles.play} onClick={() => set("started", true)} autoFocus>
            Play
          </button>
        </div>
      </div>
    );
  }
  if (film) return null; // clean frames for recording
  return (
    <>
      <Minimap />
      <EraSwitch era={era} />
      <div className={`${styles.corner} ${touch ? styles.cornerTouch : ""}`}>
        <span className={styles.era} data-testid="era-label">{era}</span>
        <span className={styles.dot}>·</span>
        <span data-testid="time-label">{TIME_LABEL[time]}</span>
        {mode === "glide" && <><span className={styles.dot}>·</span><span>Flying</span></>}
      </div>
      <Link href="/sources" className={styles.sources}>Sources</Link>
      <div className={styles.buttons}>
        <button className={styles.btn} onPointerDown={noFocus} onClick={toggleEra} aria-label={`Switch to ${era === "1915" ? "2026" : "1915"} (E)`} title="1915 ⇄ 2026 (E)" data-testid="btn-era">
          {!touch && <Key k="E" />}<span>{era === "1915" ? "2026" : "1915"}</span>
        </button>
        <button className={styles.btn} onPointerDown={noFocus} onClick={cycleTime} aria-label="Change time of day (T)" title="Time of day (T)" data-testid="btn-time">
          {!touch && <Key k="T" />}<span>Time</span>
        </button>
        {!touch && (
          <button className={styles.btn} onPointerDown={noFocus} onClick={() => (mode === "glide" ? stopGlide() : takeOff())} aria-label={mode === "glide" ? "Stop flying (F)" : "Fly (F)"} title="Fly (F)" data-testid="btn-fly">
            <Key k="F" /><span>{mode === "glide" ? "Land" : "Fly"}</span><span className={styles.btnAlt} aria-hidden="true">or ␣ ␣</span>
          </button>
        )}
        {!touch && <SprintButton />}
        <button className={styles.btn} onPointerDown={noFocus} onClick={openMap} aria-label="Open map (M)" title="Map (M)" data-testid="btn-map">
          {!touch && <Key k="M" />}<span>Map</span>
        </button>
        {!touch && (
          <button className={styles.btn} onPointerDown={noFocus} onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyH" }))} aria-label="Show controls (H)" title="Controls (H)" data-testid="btn-help">
            <Key k="H" /><span>Help</span>
          </button>
        )}
        {!touch && <Settings />}
      </div>
      {!touch && <LookPrompt />}
      {touch && <TouchActions mode={mode} />}
      {touch && <Joystick />}
      <Card />
      <Hint />
      <FpsMeter />
      <SpeedLines on={mode === "glide"} />
    </>
  );
}
