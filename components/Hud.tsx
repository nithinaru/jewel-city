"use client";
import { useEffect, useState } from "react";
import { G, set, toggleEra, useGame } from "@/lib/game";
import { nextTime, TIME_LABEL } from "@/lib/look";
import styles from "./hud.module.css";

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

export default function Hud() {
  const started = useGame((g) => g.started);
  const era = useGame((g) => g.era);
  const time = useGame((g) => g.time);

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
  return (
    <>
      <div className={styles.corner}>
        <span className={styles.era} data-testid="era-label">{era}</span>
        <span className={styles.dot}>·</span>
        <span data-testid="time-label">{TIME_LABEL[time]}</span>
      </div>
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
      <Hint />
    </>
  );
}
