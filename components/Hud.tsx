"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { input } from "@/lib/input";
import { G, set, toggleEra, useGame } from "@/lib/game";
import { nextTime, TIME_LABEL } from "@/lib/look";
import { cardFor } from "@/lib/cards";
import credits from "@/lib/credits.json";
import styles from "./hud.module.css";

const CREDITS = credits as Record<string, { caption: string; book: string; via: string }>;

const cycleTime = () => set("time", nextTime(G.time));

function Hint() {
  const [show, setShow] = useState(true);
  useEffect(() => { const id = setTimeout(() => setShow(false), 5000); return () => clearTimeout(id); }, []);
  return (
    <div className={`${styles.hint} ${show ? "" : styles.gone}`} aria-hidden={!show}>
      <span className={styles.desk}>WASD walk · Shift run · drag to look · E 1915/2026 · T time of day</span>
      <span className={styles.touch}>Joystick to walk · drag to look</span>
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
  const id = useGame((g) => g.card);
  const [shown, setShown] = useState<string | null>(id);
  if (id && id !== shown) setShown(id);
  if (!shown) return null;
  const c = cardFor(shown), cr = CREDITS[c.photo];
  return (
    <aside className={`${styles.card} ${id ? "" : styles.cardOut}`} data-testid={id ? "landmark-card" : undefined} aria-hidden={!id} aria-live="polite" onTransitionEnd={() => { if (!id) setShown(null); }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small local archive thumbnails, no optimizer needed */}
      <img className={styles.cardImg} src={`/${c.photo}`} alt={cr?.caption ?? c.name} width={480} height={306} />
      <div className={styles.cardBody}>
        <h2 className={styles.cardName}>{c.name}</h2>
        <p className={styles.cardText}>{c.text}</p>
        {cr && <p className={styles.cardCredit} data-testid="photo-credit">Photo: {cr.caption} ({cr.book.split(" at ")[0]}, 1915 · {cr.via})</p>}
      </div>
    </aside>
  );
}

export default function Hud() {
  const started = useGame((g) => g.started);
  const era = useGame((g) => g.era);
  const time = useGame((g) => g.time);
  const touch = useTouch();
  const film = useGame((g) => g.film !== null);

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
      <div className={`${styles.corner} ${touch ? styles.cornerTouch : ""}`}>
        <span className={styles.era} data-testid="era-label">{era}</span>
        <span className={styles.dot}>·</span>
        <span data-testid="time-label">{TIME_LABEL[time]}</span>
      </div>
      <Link href="/sources" className={styles.sources}>Sources</Link>
      <div className={styles.buttons}>
        <button className={styles.btn} onClick={toggleEra} aria-label={`Change era to ${era === "1915" ? "2026" : "1915"} (E)`} title="1915 / 2026 (E)">
          <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M4 7h10.5l-2.6-2.6M16 13H5.5l2.6 2.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span>{era === "1915" ? "2026" : "1915"}</span>
        </button>
        <button className={styles.btn} onClick={cycleTime} aria-label="Change time of day (T)" title="Time of day (T)">
          <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M10 3.2a6.8 6.8 0 1 0 6.8 6.8A5.2 5.2 0 0 1 10 3.2Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
          <span>Time</span>
        </button>
      </div>
      {touch && <Joystick />}
      <Card />
      <Hint />
    </>
  );
}
