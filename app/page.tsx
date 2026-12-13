"use client";
import dynamic from "next/dynamic";
import Hud from "@/components/Hud";

// the scene loads behind the title screen, so Play is instant
const Scene = dynamic(() => import("@/components/Scene"), { ssr: false });

export default function Home() {
  return (
    <main style={{ position: "fixed", inset: 0 }}>
      <Scene />
      <Hud />
    </main>
  );
}
