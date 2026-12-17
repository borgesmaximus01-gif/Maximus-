"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { aberturaBoca, abertura, aparencia, olhar, respiracao, type Aparencia } from "@/lib/professorVisual";

type Props = { id: string; nome: string; falando: boolean; reduzido?: boolean };

const mat = (cor: string, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}) => new THREE.MeshPhysicalMaterial({ color: cor, roughness: 0.6, ...o });

function Pessoa({ ap, falando, reduzido }: { ap: Aparencia; falando: boolean; reduzido: boolean }) {
  const tronco = useRef<THREE.Group>(null!);
  const cabeca = useRef<THREE.Group>(null!);
  const boca = useRef<THREE.Mesh>(null!);
  const palpL = useRef<THREE.Mesh>(null!);
  const palpR = useRef<THREE.Mesh>(null!);
  const sobr = useRef<THREE.Group>(null!);
  const fala = useRef(falando);
  fala.current = falando;
  const m = useMemo(() => ({
    pele: mat(ap.pele, { roughness: 0.52, sheen: 0.6, sheenColor: new THREE.Color("#ffb59a"), sheenRoughness: 0.4, clearcoat: 0.08, clearcoatRoughness: 0.5 }),
    cabelo: mat(ap.cabelo, { roughness: 0.38, sheen: 1, sheenColor: new THREE.Color(ap.cabelo).offsetHSL(0, 0, 0.25), clearcoat: 0.25 }),
    paleto: mat(ap.paleto, { roughness: 0.85, sheen: 0.5, sheenColor: new THREE.Color("#8a8f99"), sheenRoughness: 0.9 }),
    camisa: mat(ap.camisa, { roughness: 0.8 }),
    gravata: mat(ap.gravata, { roughness: 0.45, sheen: 0.8, sheenColor: new THREE.Color("#ffffff") }),
    olho: mat("#f7f5f2", { roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }),
    iris: mat(ap.olhos, { roughness: 0.25, clearcoat: 1 }),
    pupila: mat("#050505", { roughness: 0.1 }),
    boca: mat("#5a1f1f", { roughness: 0.6 }),
    labio: mat(new THREE.Color(ap.pele).lerp(new THREE.Color("#b5526b"), 0.35).getStyle(), { roughness: 0.45, clearcoat: 0.3 }),
    armacao: mat("#1a1a1a", { roughness: 0.3, metalness: 0.6 }),
    lente: new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0, transmission: 0.95, thickness: 0.02, ior: 1.45, transparent: true, opacity: 0.25 }),
  }), [ap]);

  useFrame((s, dt0) => {
    const t = s.clock.elapsedTime;
    if (!reduzido) {
      tronco.current.position.y = respiracao(t);
      const o = olhar(s.pointer.x, s.pointer.y);
      const r = 1 - Math.pow(0.001, Math.min(0.05, dt0));
      cabeca.current.rotation.y += (o.yaw + (fala.current ? Math.sin(t * 1.3) * 0.06 : 0) - cabeca.current.rotation.y) * r;
      cabeca.current.rotation.x += (o.pitch + (fala.current ? Math.sin(t * 2.1) * 0.025 : 0) - cabeca.current.rotation.x) * r;
      const a = abertura(t, ap.pele.length * 0.37);
      palpL.current.scale.y = palpR.current.scale.y = Math.max(0.05, 1 - a + 0.05);
      sobr.current.position.y = fala.current ? 0.012 + Math.max(0, Math.sin(t * 3.1)) * 0.012 : 0;
    }
    const ab = reduzido ? 0 : aberturaBoca(t, fala.current);
    boca.current.scale.y = 0.1 + ab * 0.8;
  });

  const olho = (x: number, ref: React.RefObject<THREE.Mesh>) => (
    <group position={[x, 0.07, 0.43]}>
      <mesh material={m.olho} scale={[1, 0.9, 0.7]}><sphereGeometry args={[0.042, 24, 24]} /></mesh>
      <mesh material={m.iris} position={[0, 0, 0.026]}><sphereGeometry args={[0.024, 20, 20]} /></mesh>
      <mesh material={m.pupila} position={[0, 0, 0.04]}><sphereGeometry args={[0.011, 12, 12]} /></mesh>
      <mesh ref={ref} material={m.pele} position={[0, 0.02, 0.01]} scale={[1, 0.05, 1]}><sphereGeometry args={[0.05, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
    </group>
  );

  return (
    <group position={[0, -0.35, 0]}>
      <group ref={tronco}>
        {/* ombros e paletó */}
        <mesh material={m.paleto} position={[0, -0.55, 0]} scale={[1.55, 1, 0.85]}><capsuleGeometry args={[0.36, 0.5, 12, 24]} /></mesh>
        <mesh material={m.paleto} position={[0, -0.18, 0]} scale={[1.9, 0.5, 1]}><sphereGeometry args={[0.36, 24, 16]} /></mesh>
        {/* camisa e gravata */}
        <mesh material={m.camisa} position={[0, -0.2, 0.2]} rotation={[0.1, 0, 0]}><boxGeometry args={[0.26, 0.42, 0.06]} /></mesh>
        <mesh material={m.gravata} position={[0, -0.28, 0.24]} rotation={[0.1, 0, 0]}><boxGeometry args={[0.06, 0.34, 0.03]} /></mesh>
        <mesh material={m.gravata} position={[0, -0.09, 0.235]}><sphereGeometry args={[0.04, 12, 12]} /></mesh>
        {/* pescoço */}
        <mesh material={m.pele} position={[0, 0.02, 0]}><cylinderGeometry args={[0.12, 0.14, 0.22, 24]} /></mesh>
        <group ref={cabeca} position={[0, 0.5, 0]}>
          {/* crânio e rosto */}
          <mesh material={m.pele} scale={[0.82, 1, 0.92]}><sphereGeometry args={[0.46, 48, 40]} /></mesh>
          <mesh material={m.pele} position={[0, -0.18, 0.08]} scale={[0.64, 0.7, 0.7]}><sphereGeometry args={[0.4, 36, 28]} /></mesh>
          {/* orelhas */}
          {[-1, 1].map((l) => <mesh key={l} material={m.pele} position={[l * 0.38, 0, 0]} scale={[0.35, 1, 0.6]}><sphereGeometry args={[0.07, 12, 12]} /></mesh>)}
          {/* nariz */}
          <mesh material={m.pele} position={[0, -0.04, 0.46]} scale={[0.9, 1.3, 1]} rotation={[0.2, 0, 0]}><sphereGeometry args={[0.05, 16, 16]} /></mesh>
          {olho(-0.13, palpL)}
          {olho(0.13, palpR)}
          <group ref={sobr}>
            {[-1, 1].map((l) => <mesh key={l} material={m.cabelo} position={[l * 0.13, 0.15, 0.43]} rotation={[0, 0, l * -0.12]}><boxGeometry args={[0.15, 0.025, 0.03]} /></mesh>)}
          </group>
          {/* boca */}
          <mesh material={m.labio} position={[0, -0.22, 0.4]} scale={[1.5, 0.3, 0.5]}><sphereGeometry args={[0.07, 20, 12]} /></mesh>
          <mesh ref={boca} material={m.boca} position={[0, -0.225, 0.432]} scale={[1.5, 0.15, 0.4]}><sphereGeometry args={[0.05, 16, 12]} /></mesh>
          {ap.barba && <mesh material={m.cabelo} position={[0, -0.27, 0.22]} scale={[0.72, 0.5, 0.75]}><sphereGeometry args={[0.38, 24, 16, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.4]} /></mesh>}
          {ap.oculos && (
            <group position={[0, 0.07, 0.5]}>
              {[-1, 1].map((l) => <mesh key={l} material={m.armacao} position={[l * 0.14, 0, 0]}><torusGeometry args={[0.075, 0.008, 8, 28]} /></mesh>)}
              {[-1, 1].map((l) => <mesh key={`l${l}`} material={m.lente} position={[l * 0.14, 0, 0]}><circleGeometry args={[0.072, 24]} /></mesh>)}
              <mesh material={m.armacao}><boxGeometry args={[0.07, 0.008, 0.008]} /></mesh>
            </group>
          )}
          {/* cabelo */}
          <mesh material={m.cabelo} position={[0, 0.1, -0.03]} scale={[0.86, 1, 0.97]} rotation={[-0.15, 0, 0]}>
            <sphereGeometry args={[0.475, 40, 28, 0, Math.PI * 2, 0, Math.PI * (ap.cabeloTipo === "curto" ? 0.42 : 0.5)]} />
          </mesh>
          {ap.cabeloTipo !== "curto" && <mesh material={m.cabelo} position={[0, -0.05, -0.2]} scale={[0.82, ap.cabeloTipo === "longo" ? 1.4 : 0.9, 0.5]}><sphereGeometry args={[0.4, 24, 20]} /></mesh>}
        </group>
      </group>
    </group>
  );
}

/** Professor 3D em tempo real (Three.js): luz de estúdio de três pontos, materiais físicos, piscar, respiração, olhar que segue o ponteiro e boca que se move quando ele fala.
 *  É estilizado e roda de graça no navegador; não é qualidade de jogo AAA. */
export default function ProfessorAvatar({ id, nome, falando, reduzido = false }: Props) {
  const ap = useMemo(() => aparencia(id), [id]);
  return (
    <div className="professor-3d" role="img" aria-label={`Professor ${nome}${falando ? ", falando" : ""}`}>
      <Canvas dpr={[1, 1.75]} camera={{ position: [0, 0.3, 3.4], fov: 26 }} shadows="soft" gl={{ antialias: true, powerPreference: "default" }}>
        <color attach="background" args={["#0b0b0d"]} />
        <hemisphereLight args={["#bfc8d8", "#1a1612", 0.35]} />
        <spotLight position={[2.2, 2.4, 3]} angle={0.5} penumbra={0.8} intensity={32} color="#fff3e0" castShadow />
        <spotLight position={[-2.5, 1, 2]} angle={0.7} penumbra={1} intensity={9} color="#cfe0ff" />
        <spotLight position={[0, 2.2, -2.6]} angle={0.6} penumbra={0.7} intensity={22} color="#e6bb5a" />
        <Environment resolution={64} frames={1}>
          <Lightformer form="rect" intensity={2.2} position={[0, 3, 2]} scale={[5, 1.5, 1]} color="#fff6e8" />
          <Lightformer form="rect" intensity={1.2} position={[-4, 1, 1]} scale={[1.5, 4, 1]} color="#d6e4ff" />
          <Lightformer form="rect" intensity={0.8} position={[4, 0, -2]} scale={[1.5, 4, 1]} color="#e6bb5a" />
        </Environment>
        <Pessoa ap={ap} falando={falando} reduzido={reduzido} />
        <ContactShadows position={[0, -1.2, 0]} opacity={0.5} scale={4} blur={2.4} far={2} />
      </Canvas>
    </div>
  );
}
