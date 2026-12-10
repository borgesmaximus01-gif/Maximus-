"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";

export type EstadoVoz = "ouvindo" | "pensando" | "falando" | "parado";

const VEL: Record<EstadoVoz, number> = { parado: 0.25, ouvindo: 0.6, pensando: 2.4, falando: 0.9 };
const BARRAS = 72;
const OURO = "#e6bb5a";

type P = { estado: EstadoVoz; nivel: MutableRefObject<number>; cor: string; reduced: boolean };

/** Núcleo que reage ao estado da conversa: gira devagar ao ouvir, rápido ao pensar, pulsa com a voz ao falar. */
function Nucleo({ estado, nivel, cor, reduced }: P) {
  const casca = useRef<THREE.LineSegments>(null!);
  const miolo = useRef<THREE.Mesh>(null!);
  const halo = useRef<THREE.Mesh>(null!);
  const aneis = useRef<THREE.Group>(null!);
  const barras = useRef<THREE.InstancedMesh>(null!);
  const pontos = useRef<THREE.Points>(null!);
  const est = useRef(estado);
  est.current = estado;
  const nv = useRef(0);
  const t = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.25, 1)), []);
  const campo = useMemo(() => {
    const n = 1100;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 4 + Math.random() * 6;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      a[i * 3] = r * Math.sin(ph) * Math.cos(th);
      a[i * 3 + 1] = r * Math.cos(ph) * 0.6;
      a[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    return g;
  }, []);
  useEffect(() => () => { edges.dispose(); campo.dispose(); }, [edges, campo]);

  useFrame((s, dt0) => {
    const dt = Math.min(0.05, dt0);
    const e = est.current;
    const sp = VEL[e] * (reduced ? 0.3 : 1);
    t.current += dt * sp;
    const now = s.clock.elapsedTime;

    // Energia: pulsos reais dos eventos de voz (nivel) mais uma base por estado.
    nivel.current = Math.max(0, nivel.current - dt * 2.2);
    const base = e === "falando" ? 0.22 : e === "pensando" ? 0.25 : e === "ouvindo" ? 0.1 : 0.05;
    const alvo = Math.min(1.2, base + nivel.current * 0.8);
    nv.current += (alvo - nv.current) * Math.min(1, dt * 10);
    const lv = nv.current;

    casca.current.rotation.y += dt * sp * 0.8;
    casca.current.rotation.x += dt * sp * 0.3;
    miolo.current.scale.setScalar(1 + lv * 0.35 + (reduced ? 0 : Math.sin(now * 1.6) * 0.02));
    halo.current.scale.setScalar(1 + lv * 0.9);
    (halo.current.material as THREE.MeshBasicMaterial).opacity = 0.1 + lv * 0.25;
    aneis.current.children.forEach((r, i) => {
      r.rotation.z += dt * sp * (i % 2 ? -0.6 : 0.4);
    });
    pontos.current.rotation.y += dt * sp * 0.05;

    for (let i = 0; i < BARRAS; i++) {
      const a = (i / BARRAS) * Math.PI * 2;
      const v = lv * (0.4 + 0.6 * Math.abs(Math.sin(a * 3 + t.current * 4)));
      const h = 0.05 + v * 1.4;
      dummy.position.set(Math.cos(a) * 3.4, h / 2 - 0.02, Math.sin(a) * 3.4);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      barras.current.setMatrixAt(i, dummy.matrix);
    }
    barras.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <lineSegments ref={casca} geometry={edges}>
        <lineBasicMaterial color={cor} transparent opacity={0.85} toneMapped={false} />
      </lineSegments>
      <mesh ref={miolo}>
        <icosahedronGeometry args={[0.42, 3]} />
        <meshBasicMaterial color="#e9fbff" transparent opacity={0.92} toneMapped={false} />
      </mesh>
      <mesh ref={halo}>
        <sphereGeometry args={[0.8, 32, 32]} />
        <meshBasicMaterial color={cor} transparent opacity={0.12} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={aneis}>
        {([[2.0, 0.012, 0.3, 0, cor], [2.45, 0.008, -0.5, 0.6, "#ffffff"], [2.9, 0.016, 1.1, -0.3, OURO]] as const).map(([r, tk, rx, rz, c], i) => (
          <mesh key={i} rotation={[Math.PI / 2 + rx, 0, rz]}>
            <torusGeometry args={[r, tk, 8, 180]} />
            <meshBasicMaterial color={c} transparent opacity={i === 1 ? 0.35 : 0.7} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <instancedMesh ref={barras} args={[undefined, undefined, BARRAS]}>
        <boxGeometry args={[0.05, 1, 0.05]} />
        <meshBasicMaterial color={OURO} transparent opacity={0.9} toneMapped={false} />
      </instancedMesh>
      <points ref={pontos} geometry={campo}>
        <pointsMaterial color={cor} size={0.035} sizeAttenuation transparent opacity={0.55} depthWrite={false} toneMapped={false} />
      </points>
      <polarGridHelper args={[7, 12, 6, 96, 0x24425a, 0x172a3a]} position={[0, -2.6, 0]} />
    </group>
  );
}

export default function JarvisCore(p: P) {
  return (
    <Canvas camera={{ position: [0, 1.6, 9.5], fov: 50 }} dpr={[1, 1.5]} gl={{ antialias: true, alpha: true, powerPreference: "low-power" }} aria-hidden="true">
      <fogExp2 attach="fog" args={["#050506", 0.045]} />
      <Nucleo {...p} />
      <OrbitControls enablePan={false} enableZoom={false} autoRotate={!p.reduced && p.estado === "parado"} autoRotateSpeed={0.6} minPolarAngle={0.9} maxPolarAngle={1.9} />
    </Canvas>
  );
}
