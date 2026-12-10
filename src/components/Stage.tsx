"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { ModeId } from "@/lib/security";
import { MODELS } from "./models";

type Props = { mode: ModeId; color: string; streak: number; progress: number; reduced?: boolean };

/** Troca de modelo com animação: encolhe o atual, troca, e cresce o novo. */
function Swapper({ mode, color, streak, progress }: Props) {
  const group = useRef<THREE.Group>(null!);
  const [shown, setShown] = useState<ModeId>(mode);
  const phase = useRef<"in" | "out">("in");
  const scale = useRef(0.001);

  useEffect(() => {
    if (mode !== shown) phase.current = "out";
  }, [mode, shown]);

  useFrame((_, dt) => {
    const k = Math.min(1, dt * 7);
    if (phase.current === "out") {
      scale.current += (0 - scale.current) * k;
      if (scale.current < 0.02) {
        setShown(mode);
        phase.current = "in";
      }
    } else {
      scale.current += (1 - scale.current) * Math.min(1, dt * 4);
    }
    group.current.scale.setScalar(Math.max(scale.current, 0.0001));
  });

  const Model = MODELS[shown];
  return (
    <group ref={group}>
      <Model color={color} streak={streak} progress={progress} />
    </group>
  );
}

/** Poeira estelar de fundo na cor do modo. */
function Dust({ color }: { color: string }) {
  const ref = useRef<THREE.Points>(null!);
  const geo = useMemo(() => {
    const n = 700;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 4 + Math.random() * 9;
      const t = Math.random() * Math.PI * 2;
      const p = Math.acos(2 * Math.random() - 1);
      a[i * 3] = r * Math.sin(p) * Math.cos(t);
      a[i * 3 + 1] = r * Math.cos(p) * 0.6;
      a[i * 3 + 2] = r * Math.sin(p) * Math.sin(t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    return g;
  }, []);
  useFrame((_, dt) => {
    ref.current.rotation.y += dt * 0.015;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color={color} size={0.035} sizeAttenuation transparent opacity={0.55} toneMapped={false} depthWrite={false} />
    </points>
  );
}

/** Piso em grade: dá a noção de plataforma de holograma. */
function Floor({ color }: { color: string }) {
  return (
    <group position={[0, -2.35, 0]}>
      <gridHelper args={[16, 32, color, color]} material-transparent material-opacity={0.12} material-toneMapped={false} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.35, 2.4, 128]} />
        <meshBasicMaterial color={color} transparent opacity={0.8} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.3, 3.31, 128]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Ajusta a câmera para telas estreitas (celular), mantendo o modelo inteiro visível. */
function Rig() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / size.height;
    const z = aspect < 0.9 ? 10.5 : aspect < 1.4 ? 8.6 : 7.4;
    camera.position.set(0, 0.6, z);
    camera.lookAt(0, -0.55, 0);
  }, [camera, size]);
  return null;
}

export default function Stage(props: Props) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 42, near: 0.1, far: 60, position: [0, 0.6, 7.4] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      aria-label="Modelo 3D interativo do modo atual. Arraste para girar."
      role="img"
    >
      <color attach="background" args={["#06080c"]} />
      <fog attach="fog" args={["#06080c", 9, 22]} />
      <ambientLight intensity={0.5} />
      <pointLight position={[3, 4, 5]} intensity={40} color={props.color} />
      <pointLight position={[-4, -2, -3]} intensity={18} color="#f2b544" />
      <Rig />
      <Dust color={props.color} />
      <Floor color={props.color} />
      <Swapper {...props} />
      <OrbitControls enablePan={false} enableZoom={false} minPolarAngle={Math.PI / 3.2} maxPolarAngle={Math.PI / 1.8} autoRotate={!props.reduced} autoRotateSpeed={0.5} />
      <EffectComposer multisampling={0}>
        <Bloom intensity={0.9} luminanceThreshold={0.15} luminanceSmoothing={0.4} mipmapBlur />
        <Vignette eskil={false} offset={0.25} darkness={0.85} />
      </EffectComposer>
    </Canvas>
  );
}
