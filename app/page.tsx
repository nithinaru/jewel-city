"use client";
import dynamic from "next/dynamic";

// look step: one still hero frame, no walking, no ui
const Scene = dynamic(() => import("@/components/Scene"), { ssr: false });

export default function Home() {
  return (
    <main style={{ position: "fixed", inset: 0 }}>
      <Scene />
    </main>
  );
}
