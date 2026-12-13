"use client";
import { set, useGame } from "@/lib/game";
import styles from "./hud.module.css";

export default function Hud() {
  const started = useGame((g) => g.started);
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
  return null;
}
