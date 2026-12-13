"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Mesh } from "three";

// starter scene. replace with the real thing, but keep the ready flag
function Spinner() {
  const ref = useRef<Mesh>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt; });
  return (
    <mesh ref={ref}>
      <torusKnotGeometry args={[1, 0.3, 128, 16]} />
      <meshStandardMaterial color="#D97757" />
    </mesh>
  );
}

function Ready() {
  // tells the tests the first real frame drew
  useFrame(() => { if (document.body.dataset.ready !== "1") document.body.dataset.ready = "1"; });
  return null;
}

export default function Home() {
  useEffect(() => () => { delete document.body.dataset.ready; }, []);
  return (
    <main style={{ height: "100vh" }}>
      <Canvas camera={{ position: [0, 0, 4] }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 3, 3]} />
        <Spinner />
        <Ready />
      </Canvas>
    </main>
  );
}
