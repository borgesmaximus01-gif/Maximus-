"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { SceneId } from "@/lib/scenes";
import CerebroModel from "./CerebroModel";
import Imperio from "./Imperio";
import Ilha from "./Ilha";

type P = { color: string; streak: number; progress: number };

const GOLD = "#e6bb5a";
const CORAL = "#ff6b4a";

/** Peças sólidas: metal polido com verniz e um brilho próprio na cor do modo (reflete o ambiente do palco). Linhas e translúcidos ficam como holograma. */
const Glow = ({ color, opacity = 1, wire = false }: { color: string; opacity?: number; wire?: boolean }) =>
  wire ? (
    <meshBasicMaterial color={color} wireframe transparent={opacity < 1} opacity={opacity} toneMapped={false} />
  ) : opacity < 1 ? (
    <meshPhysicalMaterial color={color} transparent opacity={opacity} metalness={0.25} roughness={0.12} clearcoat={1} clearcoatRoughness={0.08} emissive={color} emissiveIntensity={0.1} envMapIntensity={2} depthWrite={opacity > 0.6} />
  ) : (
    <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.28} clearcoat={1} clearcoatRoughness={0.14} emissive={color} emissiveIntensity={0.14} envMapIntensity={2.2} />
  );

/** Caixa só com as arestas (sem as diagonais que o wireframe de triângulos mostra). */
function Frame({ size, color, opacity = 0.9 }: { size: [number, number, number]; color: string; opacity?: number }) {
  const [w, h, d] = size;
  const geo = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), [w, h, d]);
  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
    </lineSegments>
  );
}

/* ----------------------------------------------------------------- Fábrica */
/** Funil de vidro com moedas de ouro caindo e uma pilha de livros ao lado: ideia entra, produto sai. */
function Fabrica({ color }: P) {
  const gotas = useRef<THREE.Group>(null!);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    gotas.current.children.forEach((g, i) => {
      const k = (t * 0.32 + i / 7) % 1;
      g.position.set(Math.sin(i * 2.1) * (1 - k) * 0.95, 1.55 - k * 3.2, Math.cos(i * 2.1) * (1 - k) * 0.6);
      g.scale.setScalar(0.6 + (1 - k) * 0.6);
    });
  });
  return (
    <group position={[-0.4, 0.1, 0]}>
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[1.35, 0.28, 1.5, 48, 1, true]} />
        <Glow color={color} opacity={0.3} />
      </mesh>
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[1.36, 0.29, 1.5, 24, 5, true]} />
        <Glow color={color} wire opacity={0.65} />
      </mesh>
      <mesh position={[0, -0.55, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 0.75, 32, 1, true]} />
        <Glow color={GOLD} opacity={0.5} />
      </mesh>
      <group ref={gotas}>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.12, 20, 20]} />
            <Glow color={i % 2 ? GOLD : "#ffffff"} />
          </mesh>
        ))}
      </group>
      <group position={[2.1, -1.2, 0]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[(i - 1) * 0.05, i * 0.27, 0]} rotation={[0, i * 0.28 - 0.2, 0]}>
            <boxGeometry args={[1.25 - i * 0.14, 0.22, 0.9]} />
            <Glow color={i === 1 ? GOLD : color} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ----------------------------------------------------------------- Treino */
const BODY: { p: [number, number, number]; r: [number, number, number]; s: [number, number]; sc?: [number, number, number] }[] = [
  { p: [0, 0.75, 0], r: [0, 0, 0], s: [0.36, 0.7], sc: [1.15, 1, 0.68] }, // tronco
  { p: [0, 0.0, 0], r: [0, 0, 0], s: [0.3, 0.12], sc: [1.1, 1, 0.7] }, // pelve
  { p: [-0.62, 0.78, 0], r: [0, 0, 0.12], s: [0.1, 0.5] },
  { p: [0.62, 0.78, 0], r: [0, 0, -0.12], s: [0.1, 0.5] },
  { p: [-0.74, 0.18, 0], r: [0, 0, 0.06], s: [0.08, 0.5] },
  { p: [0.74, 0.18, 0], r: [0, 0, -0.06], s: [0.08, 0.5] },
  { p: [-0.22, -0.72, 0], r: [0, 0, 0.03], s: [0.15, 0.78] },
  { p: [0.22, -0.72, 0], r: [0, 0, -0.03], s: [0.15, 0.78] },
  { p: [-0.24, -1.62, 0], r: [0, 0, 0.02], s: [0.1, 0.78] },
  { p: [0.24, -1.62, 0], r: [0, 0, -0.02], s: [0.1, 0.78] },
];
const NODES: [number, number, number][] = [
  [-0.22, 1.0, 0.24], [0.22, 1.0, 0.24], // peito
  [-0.5, 1.2, 0.05], [0.5, 1.2, 0.05], // ombros
  [-0.64, 0.8, 0.1], [0.64, 0.8, 0.1], // bíceps
  [0, 0.5, 0.25], // core
  [-0.22, -0.55, 0.15], [0.22, -0.55, 0.15], // quadríceps
  [-0.24, -1.55, -0.1], [0.24, -1.55, -0.1], // panturrilhas
];
function Body({ color }: P) {
  const scan = useRef<THREE.Mesh>(null!);
  const nodes = useRef<THREE.Group>(null!);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    const y = Math.sin(t * 0.8) * 1.75 - 0.05;
    scan.current.position.y = y;
    nodes.current.children.forEach((n, i) => {
      const d = Math.abs(NODES[i][1] - y);
      const k = Math.max(0, 1 - d * 1.4);
      n.scale.setScalar(0.5 + k * 1.2);
    });
  });
  return (
    <group position={[0, 0.1, 0]} scale={0.9}>
      <mesh position={[0, 1.55, 0]}>
        <sphereGeometry args={[0.24, 48, 48]} />
        <Glow color={color} />
      </mesh>
      <mesh position={[0, 1.55, 0]}>
        <sphereGeometry args={[0.245, 20, 20]} />
        <Glow color={color} opacity={0.22} wire />
      </mesh>
      <mesh position={[0, 1.25, 0]}>
        <cylinderGeometry args={[0.08, 0.1, 0.16, 32]} />
        <Glow color={color} />
      </mesh>
      {BODY.map((b, i) => (
        <group key={i} position={b.p} rotation={b.r} scale={b.sc ?? [1, 1, 1]}>
          <mesh>
            <capsuleGeometry args={[b.s[0], b.s[1], 16, 40]} />
            <Glow color={color} />
          </mesh>
          <mesh>
            <capsuleGeometry args={[b.s[0] * 1.012, b.s[1], 8, 20]} />
            <Glow color={color} opacity={0.2} wire />
          </mesh>
        </group>
      ))}
      <group ref={nodes}>
        {NODES.map((p, i) => (
          <mesh key={i} position={p}>
            <sphereGeometry args={[0.07, 28, 28]} />
            <Glow color={i % 3 === 0 ? CORAL : GOLD} />
          </mesh>
        ))}
      </group>
      <mesh ref={scan} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.95, 0.008, 14, 96]} />
        <Glow color={color} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------- Nutrição */
function Nutrition({ color }: P) {
  const g = useRef<THREE.Group>(null!);
  const orbit = useRef<THREE.Group>(null!);
  const arcs = [
    { r: 1.0, share: 0.3, c: color },
    { r: 1.35, share: 0.45, c: GOLD },
    { r: 1.7, share: 0.25, c: CORAL },
  ];
  useFrame((s, dt) => {
    g.current.rotation.z += dt * 0.1;
    orbit.current.rotation.y += dt * 0.7;
  });
  return (
    <group rotation={[-0.9, 0, 0]}>
      <group ref={g}>
        {arcs.map((a, i) => (
          <group key={i} rotation={[0, 0, i * 1.4]}>
            <mesh>
              <torusGeometry args={[a.r, 0.1, 16, 96, Math.PI * 2 * a.share]} />
              <Glow color={a.c} opacity={0.8} />
            </mesh>
            <mesh rotation={[0, 0, 0]}>
              <torusGeometry args={[a.r, 0.012, 14, 128]} />
              <Glow color={a.c} opacity={0.5} />
            </mesh>
          </group>
        ))}
      </group>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.1]}>
        <cylinderGeometry args={[0.6, 0.6, 0.04, 48]} />
        <Glow color={color} opacity={0.3} />
      </mesh>
      <group ref={orbit} rotation={[Math.PI / 2, 0, 0]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[Math.cos((i / 5) * Math.PI * 2) * 0.35, Math.sin((i / 5) * Math.PI * 2) * 0.35, 0]}>
            <sphereGeometry args={[0.09, 28, 28]} />
            <Glow color={["#fff", GOLD, CORAL, color, "#ffffff"][i]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------- Sono */
function Sleep({ color }: P) {
  const moon = useRef<THREE.Mesh>(null!);
  const stars = useRef<THREE.Group>(null!);
  const geo = useMemo(() => {
    let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1.15, 6);
    g.deleteAttribute("normal");
    g.deleteAttribute("uv");
    g = mergeVertices(g); // vértices compartilhados: as normais ficam suaves (sem facetas)
    const pos = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = Math.sin(v.x * 5.1) * Math.cos(v.y * 4.3) * Math.sin(v.z * 6.7);
      v.multiplyScalar(1 + n * 0.035);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const starPts = useMemo(
    () => Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2, r: 1.7 + (i % 3) * 0.28, y: ((i * 37) % 10) / 10 - 0.5 })),
    [],
  );
  useFrame((s, dt) => {
    moon.current.rotation.y += dt * 0.08;
    stars.current.rotation.y += dt * 0.18;
    stars.current.children.forEach((c, i) => c.scale.setScalar(0.7 + Math.sin(s.clock.elapsedTime * 1.4 + i) * 0.3));
  });
  return (
    <group rotation={[0.35, 0, -0.25]}>
      <directionalLight position={[4, 2, 3]} intensity={2.4} color="#dfe4ff" />
      <mesh ref={moon} geometry={geo}>
        <meshPhysicalMaterial color="#8a8070" emissive={color} emissiveIntensity={0.03} roughness={0.85} metalness={0.05} clearcoat={0.1} clearcoatRoughness={0.7} sheen={0.35} sheenColor="#d9c28c" envMapIntensity={0.55} />
      </mesh>
      <mesh scale={1.02} geometry={geo}>
        <Glow color={color} opacity={0.12} wire />
      </mesh>
      <mesh rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[2.0, 0.008, 14, 160]} />
        <Glow color={color} opacity={0.7} />
      </mesh>
      <group ref={stars}>
        {starPts.map((s, i) => (
          <mesh key={i} position={[Math.cos(s.a) * s.r, s.y, Math.sin(s.a) * s.r]}>
            <octahedronGeometry args={[0.05, 0]} />
            <Glow color={i % 4 === 0 ? GOLD : "#ffffff"} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ Mente */
function Mind({ color }: P) {
  const g = useRef<THREE.Group>(null!);
  const pulses = useRef<THREE.Group>(null!);
  const { points, lines, edges } = useMemo(() => {
    const N = 80;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = i * 2.399963;
      const jitter = 1 + (((i * 7919) % 100) / 100 - 0.5) * 0.18;
      pts.push(new THREE.Vector3(Math.cos(th) * r, y * 0.88, Math.sin(th) * r).multiplyScalar(1.55 * jitter));
    }
    const e: [number, number][] = [];
    for (let i = 0; i < N; i++)
      for (let j = i + 1; j < N; j++) if (pts[i].distanceTo(pts[j]) < 0.78) e.push([i, j]);
    const arr = new Float32Array(e.length * 6);
    e.forEach(([i, j], k) => {
      pts[i].toArray(arr, k * 6);
      pts[j].toArray(arr, k * 6 + 3);
    });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(arr, 3));
    return { points: pts, lines: lg, edges: e };
  }, []);
  const picks = useMemo(() => [3, 17, 29, 41, 53, 61].map((i) => i % edges.length), [edges.length]);
  useFrame((s, dt) => {
    g.current.rotation.y += dt * 0.12;
    pulses.current.children.forEach((m, i) => {
      const [a, b] = edges[picks[i]];
      const t = (s.clock.elapsedTime * 0.6 + i * 0.37) % 1;
      m.position.lerpVectors(points[a], points[b], t);
    });
  });
  return (
    <group ref={g}>
      <lineSegments geometry={lines}>
        <lineBasicMaterial color={color} transparent opacity={0.35} toneMapped={false} />
      </lineSegments>
      {points.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.035 + (i % 5 === 0 ? 0.025 : 0), 28, 28]} />
          <Glow color={i % 9 === 0 ? GOLD : color} />
        </mesh>
      ))}
      <group ref={pulses}>
        {picks.map((_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.07, 28, 28]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* --------------------------------------------------------------- Finanças */
const COLS = [0.5, 0.8, 1.2, 1.55, 2.05, 2.6];
function Finance({ color }: P) {
  const g = useRef<THREE.Group>(null!);
  const arrow = useRef<THREE.Mesh>(null!);
  const trend = useMemo(() => {
    const pts = COLS.map((h, i) => new THREE.Vector3(-1.5 + i * 0.6, -1.3 + h + 0.25, 0));
    const geo = new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(pts).getPoints(60));
    return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: GOLD, toneMapped: false }));
  }, []);
  useFrame((s, dt) => {
    g.current.rotation.y += dt * 0.3;
    arrow.current.position.y = -1.3 + COLS[5] + 0.7 + Math.sin(s.clock.elapsedTime * 2) * 0.07;
  });
  return (
    <group position={[0, -0.1, 0]}>
      <group ref={g}>
        {COLS.map((h, i) => (
          <group key={i} position={[-1.5 + i * 0.6, -1.3 + h / 2, 0]}>
            {/* pilha de moedas: segmentos de altura viram as bordas das moedas */}
            <mesh>
              <cylinderGeometry args={[0.24, 0.24, h, 28, Math.round(h / 0.11), false]} />
              <Glow color={i === 5 ? GOLD : color} opacity={0.2} wire />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.235, 0.235, h - 0.01, 64]} />
              <Glow color={i === 5 ? GOLD : color} />
            </mesh>
            <mesh position={[0, h / 2 + 0.005, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.235, 0.012, 14, 32]} />
              <Glow color={i === 5 ? GOLD : "#ffffff"} />
            </mesh>
          </group>
        ))}
        <primitive object={trend} />
        <mesh ref={arrow} position={[1.5, 1.7, 0]}>
          <coneGeometry args={[0.18, 0.38, 4]} />
          <Glow color={GOLD} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------------------------------------------------------------- Carreira */
function Career({ color }: P) {
  const g = useRef<THREE.Group>(null!);
  const beacon = useRef<THREE.Mesh>(null!);
  const steps = useMemo(() => Array.from({ length: 7 }, (_, i) => i), []);
  useFrame((s, dt) => {
    g.current.rotation.y += dt * 0.25;
    beacon.current.rotation.y += dt * 1.4;
    beacon.current.position.y = 1.85 + Math.sin(s.clock.elapsedTime * 1.6) * 0.07;
  });
  return (
    <group position={[0, -0.35, 0]}>
      <group ref={g}>
        {steps.map((i) => {
          const h = 0.35 + i * 0.28;
          return (
            <group key={i} position={[-1.5 + i * 0.5, -1 + h / 2, 0]}>
              <mesh>
                <boxGeometry args={[0.42, h, 0.9]} />
                <Glow color={color} opacity={0.12 + i * 0.03} />
              </mesh>
              <lineSegments>
                <edgesGeometry args={[new THREE.BoxGeometry(0.42, h, 0.9)]} />
                <lineBasicMaterial color={i === 6 ? GOLD : color} toneMapped={false} />
              </lineSegments>
            </group>
          );
        })}
        <mesh ref={beacon} position={[1.5, 1.85, 0]}>
          <octahedronGeometry args={[0.3, 0]} />
          <Glow color={GOLD} />
        </mesh>
        <mesh position={[1.5, 0.6, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 2.4, 8]} />
          <Glow color={GOLD} opacity={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/* ----------------------------------------------------------------- Estudos */
function Study({ color }: P) {
  const g = useRef<THREE.Group>(null!);
  const cards = useRef<THREE.Group>(null!);
  const board = useRef<THREE.Group>(null!);
  const curve = useMemo(() => {
    // curva do esquecimento com 4 revisões espaçadas: a retenção volta ao topo e decai mais devagar
    const pts: THREE.Vector3[] = [];
    let t0 = 0;
    const gaps = [1, 2.2, 4.5, 9];
    const total = gaps.reduce((a, b) => a + b, 0) + 6;
    const x = (t: number) => -2 + (t / total) * 4;
    let strength = 1;
    for (const gap of [...gaps, 6]) {
      for (let k = 0; k <= 12; k++) {
        const t = (k / 12) * gap;
        pts.push(new THREE.Vector3(x(t0 + t), -0.1 + Math.exp(-t / (strength * 1.4)) * 1.7, 0));
      }
      t0 += gap;
      strength *= 1.9;
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    return new THREE.Line(geo, new THREE.LineBasicMaterial({ color: GOLD, toneMapped: false }));
  }, []);
  useFrame((s, dt) => {
    g.current.rotation.y += dt * 0.22;
    cards.current.rotation.y -= dt * 0.45;
    board.current.quaternion.copy(s.camera.quaternion); // a curva fica sempre de frente para a câmera
    cards.current.children.forEach((c, i) => (c.position.y = 0.55 + Math.sin(s.clock.elapsedTime * 1.3 + i) * 0.07 + i * 0.05));
  });
  return (
    <group position={[0, -0.85, 0]} scale={1.3}>
      <group ref={g} rotation={[0.18, 0, 0]}>
        {[-1, 1].map((d) => (
          <group key={d} position={[d * 0.56, 0, 0]} rotation={[0, 0, -d * 0.22]}>
            <mesh>
              <boxGeometry args={[1.1, 0.05, 1.5]} />
              <Glow color={color} opacity={0.22} />
            </mesh>
            <mesh>
              <boxGeometry args={[1.1, 0.05, 1.5]} />
              <Glow color={color} opacity={0.8} wire />
            </mesh>
            {[0.2, 0.0, -0.2, -0.4].map((z, i) => (
              <mesh key={i} position={[0, 0.03, z]}>
                <boxGeometry args={[0.8, 0.005, 0.04]} />
                <Glow color="#ffffff" opacity={0.7} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 1.5, 10]} />
          <Glow color={GOLD} />
        </mesh>
      </group>
      <group ref={board} position={[0, 1.15, 0]} scale={0.5}>
        <primitive object={curve} />
        <mesh position={[0, 0.75, -0.01]}>
          <planeGeometry args={[4.5, 2.2]} />
          <meshBasicMaterial color={color} transparent opacity={0.035} toneMapped={false} />
        </mesh>
        <mesh position={[-2.1, 0.75, 0]}>
          <boxGeometry args={[0.02, 2.0, 0.01]} />
          <Glow color={color} opacity={0.7} />
        </mesh>
        <mesh position={[0, -0.12, 0]}>
          <boxGeometry args={[4.3, 0.02, 0.01]} />
          <Glow color={color} opacity={0.7} />
        </mesh>
      </group>
      <group ref={cards}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[Math.cos((i / 5) * Math.PI * 2) * 1.5, 0.6, Math.sin((i / 5) * Math.PI * 2) * 1.5]} rotation={[0, -(i / 5) * Math.PI * 2 + Math.PI / 2, 0]}>
            <planeGeometry args={[0.3, 0.4]} />
            <meshBasicMaterial color={i % 2 ? GOLD : color} transparent opacity={0.5} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* -------------------------------------------------------------- Planejador */
const BARS = [
  { x0: -2.0, w: 1.2 },
  { x0: -1.2, w: 1.6 },
  { x0: -0.2, w: 1.3 },
  { x0: 0.6, w: 1.5 },
  { x0: 1.4, w: 0.9 },
];
function Planner({ color, progress }: P) {
  const g = useRef<THREE.Group>(null!);
  const today = useRef<THREE.Mesh>(null!);
  useFrame((s, dt) => {
    g.current.rotation.y = Math.sin(s.clock.elapsedTime * 0.25) * 0.5;
    today.current.position.x = -2.1 + ((s.clock.elapsedTime * 0.35 + progress * 0.3) % 1) * 4.4;
    void dt;
  });
  return (
    <group position={[0, 0, 0]}>
      <group ref={g}>
        {BARS.map((b, i) => (
          <group key={i} position={[b.x0 + b.w / 2, 1.2 - i * 0.55, 0]}>
            <mesh>
              <boxGeometry args={[b.w, 0.22, 0.5]} />
              <Glow color={color} opacity={0.2} />
            </mesh>
            <mesh>
              <boxGeometry args={[b.w, 0.22, 0.5]} />
              <Glow color={i === 4 ? GOLD : color} opacity={0.9} wire />
            </mesh>
            <mesh position={[-b.w / 2 + (b.w * 0.55) / 2, 0, 0]}>
              <boxGeometry args={[b.w * 0.55, 0.1, 0.3]} />
              <Glow color={i === 4 ? GOLD : color} opacity={0.85} />
            </mesh>
          </group>
        ))}
        {[-2.0, -0.6, 0.8, 2.2].map((x, i) => (
          <mesh key={i} position={[x, -1.4, 0]}>
            <boxGeometry args={[0.01, 0.01, 0.9]} />
            <Glow color={color} opacity={0.5} />
          </mesh>
        ))}
        <mesh ref={today} position={[0, 0.1, 0]}>
          <boxGeometry args={[0.02, 3.2, 0.9]} />
          <Glow color="#ffffff" opacity={0.55} />
        </mesh>
        <mesh position={[2.35, -0.95, 0]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[0.28, 0.28, 0.28]} />
          <Glow color={GOLD} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------------------------------------------------------------- Hábitos */
function Habits({ color, streak }: P) {
  const g = useRef<THREE.Group>(null!);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => i), []);
  const lit = Math.min(7, streak);
  useFrame((s, dt) => {
    g.current.rotation.y += dt * 0.28;
    g.current.children.forEach((c, i) => {
      if (i < 7) c.scale.y = 1 + Math.sin(s.clock.elapsedTime * 1.2 + i) * 0.04;
    });
  });
  return (
    <group position={[0, -0.2, 0]}>
      <group ref={g}>
        {days.map((i) => {
          const a = (i / 7) * Math.PI * 2;
          const on = i < lit;
          const h = on ? 0.9 + i * 0.12 : 0.4;
          return (
            <mesh key={i} position={[Math.cos(a) * 1.5, -0.9 + h / 2, Math.sin(a) * 1.5]}>
              <boxGeometry args={[0.46, h, 0.46]} />
              <Glow color={on ? color : "#6f8299"} opacity={on ? 0.85 : 0.75} wire={!on} />
            </mesh>
          );
        })}
      </group>
      <mesh position={[0, 0.2, 0]}>
        <icosahedronGeometry args={[0.5, 1]} />
        <Glow color={GOLD} wire />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <sphereGeometry args={[0.2, 28, 28]} />
        <meshBasicMaterial color="#fff" toneMapped={false} />
      </mesh>
      <mesh position={[0, -0.92, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.5, 0.01, 14, 120]} />
        <Glow color={color} opacity={0.7} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------ Laboratório */
/** Raio do frasco de Erlenmeyer na altura y (perfil reto entre o gargalo e a base). */
const flaskR = (y: number) => (y >= 0.75 ? 0.25 : 0.25 + ((0.75 - y) / 1.65) * 0.7);

function Lab({ color }: P) {
  const bubbles = useRef<THREE.Group>(null!);
  const atom = useRef<THREE.Group>(null!);
  const mol = useRef<THREE.Group>(null!);
  const electrons = useRef<THREE.Group>(null!);
  const flask = useMemo(() => new THREE.LatheGeometry([new THREE.Vector2(0.001, -1.0), new THREE.Vector2(0.95, -1.0), new THREE.Vector2(0.95, -0.9), new THREE.Vector2(0.25, 0.75), new THREE.Vector2(0.25, 1.3), new THREE.Vector2(0.32, 1.34)], 40), []);
  const liquid = useMemo(() => new THREE.LatheGeometry([new THREE.Vector2(0.001, -0.95), new THREE.Vector2(0.92, -0.95), new THREE.Vector2(0.9, -0.88), new THREE.Vector2(flaskR(-0.3) - 0.02, -0.3), new THREE.Vector2(0.001, -0.3)], 40), []);
  const seeds = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ a: i * 2.399, r: 0.15 + ((i * 37) % 10) / 14, v: 0.25 + ((i * 17) % 10) / 22, s: 0.04 + ((i * 13) % 5) / 90, o: (i * 0.173) % 1 })), []);
  useFrame((st, dt) => {
    const t = st.clock.elapsedTime;
    bubbles.current.children.forEach((b, i) => {
      const k = seeds[i];
      const ph = (t * k.v + k.o) % 1;
      const y = -0.85 + ph * 0.55;
      const lim = Math.max(flaskR(y) - 0.12, 0.05);
      b.position.set(Math.cos(k.a + t * 0.5) * Math.min(k.r, lim), y, Math.sin(k.a + t * 0.5) * Math.min(k.r, lim));
      b.scale.setScalar(Math.sin(ph * Math.PI) + 0.05);
    });
    atom.current.rotation.y += dt * 0.5;
    mol.current.rotation.y -= dt * 0.35;
    mol.current.rotation.x = Math.sin(t * 0.4) * 0.3;
    electrons.current.children.forEach((e, i) => {
      const a = t * (1.6 + i * 0.5) + i * 2.1;
      e.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.3, 0);
    });
  });
  return (
    <group position={[0, -0.15, 0]}>
      <mesh geometry={flask}>
        <Glow color={color} opacity={0.65} wire />
      </mesh>
      <mesh geometry={flask}>
        <meshBasicMaterial color={color} transparent opacity={0.07} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh geometry={liquid}>
        <meshBasicMaterial color={color} transparent opacity={0.42} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position={[0, -0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[flaskR(-0.3) - 0.05, flaskR(-0.3), 48]} />
        <Glow color="#ffffff" opacity={0.9} />
      </mesh>
      <mesh position={[0, 1.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.32, 0.03, 14, 32]} />
        <Glow color={GOLD} />
      </mesh>
      <group ref={bubbles}>
        {seeds.map((_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[seeds[i].s, 10, 10]} />
            <Glow color="#ffffff" opacity={0.85} />
          </mesh>
        ))}
      </group>

      {/* átomo */}
      <group ref={atom} position={[2.1, 0.7, 0]} scale={0.9}>
        <mesh>
          <sphereGeometry args={[0.15, 28, 28]} />
          <meshBasicMaterial color="#fff" toneMapped={false} />
        </mesh>
        {[0, Math.PI / 3, (2 * Math.PI) / 3].map((r, i) => (
          <group key={i} rotation={[0, 0, r]}>
            <mesh scale={[1, 0.48, 1]}>
              <torusGeometry args={[0.62, 0.008, 14, 80]} />
              <Glow color={i === 1 ? GOLD : color} opacity={0.8} />
            </mesh>
          </group>
        ))}
        <group ref={electrons}>
          {[0, 1, 2].map((i) => (
            <mesh key={i}>
              <sphereGeometry args={[0.06, 28, 28]} />
              <Glow color={GOLD} />
            </mesh>
          ))}
        </group>
      </group>

      {/* molécula em anel */}
      <group ref={mol} position={[-2.1, 0.5, 0]} scale={0.9}>
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return (
            <group key={i}>
              <mesh position={[Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0]}>
                <sphereGeometry args={[0.1, 28, 28]} />
                <Glow color={i % 2 ? color : GOLD} />
              </mesh>
              <mesh position={[Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0]}>
                <sphereGeometry args={[0.055, 28, 28]} />
                <Glow color="#ffffff" opacity={0.9} />
              </mesh>
            </group>
          );
        })}
        <mesh>
          <torusGeometry args={[0.5, 0.012, 14, 6]} />
          <Glow color={color} opacity={0.9} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------------------------------------------------------------- Pesquisa */
function Research({ color }: P) {
  const net = useRef<THREE.Group>(null!);
  const lens = useRef<THREE.Group>(null!);
  const pulses = useRef<THREE.Group>(null!);
  const { nodes, edges, geo } = useMemo(() => {
    const N = 30;
    const nodes: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = i * 2.399963;
      nodes.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).multiplyScalar(1.45));
    }
    const edges: [number, number][] = [];
    nodes.forEach((a, i) => {
      nodes
        .map((b, j) => ({ j, d: a.distanceTo(b) }))
        .filter((x) => x.j !== i)
        .sort((p, q) => p.d - q.d)
        .slice(0, 3)
        .forEach((x) => {
          if (!edges.some(([u, v]) => (u === i && v === x.j) || (u === x.j && v === i))) edges.push([i, x.j]);
        });
    });
    const pos = new Float32Array(edges.length * 6);
    edges.forEach(([u, v], k) => {
      pos.set([nodes[u].x, nodes[u].y, nodes[u].z, nodes[v].x, nodes[v].y, nodes[v].z], k * 6);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return { nodes, edges, geo };
  }, []);
  const lanes = useMemo(() => Array.from({ length: 8 }, (_, i) => ({ e: (i * 7) % edges.length, v: 0.25 + (i % 4) * 0.12, o: i * 0.37 })), [edges.length]);
  useFrame((st, dt) => {
    const t = st.clock.elapsedTime;
    net.current.rotation.y += dt * 0.12;
    lens.current.rotation.y = t * 0.55;
    lens.current.position.y = Math.sin(t * 0.9) * 0.25;
    pulses.current.children.forEach((p, i) => {
      const l = lanes[i];
      const [u, v] = edges[l.e];
      const k = (t * l.v + l.o) % 1;
      p.position.lerpVectors(nodes[u], nodes[v], k);
      p.scale.setScalar(Math.sin(k * Math.PI) + 0.15);
    });
  });
  return (
    <group position={[0, -0.1, 0]}>
      <group ref={net}>
        <lineSegments geometry={geo}>
          <lineBasicMaterial color={color} transparent opacity={0.42} toneMapped={false} />
        </lineSegments>
        {nodes.map((n, i) => (
          <mesh key={i} position={n}>
            <sphereGeometry args={[i % 5 === 0 ? 0.095 : 0.055, 28, 28]} />
            <Glow color={i % 5 === 0 ? GOLD : color} />
          </mesh>
        ))}
        <group ref={pulses}>
          {lanes.map((_, i) => (
            <mesh key={i}>
              <sphereGeometry args={[0.06, 28, 28]} />
              <Glow color="#ffffff" />
            </mesh>
          ))}
        </group>
        <mesh>
          <icosahedronGeometry args={[0.45, 1]} />
          <Glow color={color} wire opacity={0.9} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.2, 28, 28]} />
          <meshBasicMaterial color="#fff" toneMapped={false} />
        </mesh>
      </group>
      {/* lupa em órbita */}
      <group ref={lens}>
        <group position={[2.35, 0, 0]} rotation={[0, Math.PI / 2, 0.5]}>
          <mesh>
            <torusGeometry args={[0.5, 0.045, 14, 48]} />
            <Glow color={GOLD} />
          </mesh>
          <mesh>
            <circleGeometry args={[0.47, 36]} />
            <meshBasicMaterial color={GOLD} transparent opacity={0.1} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
          </mesh>
          <mesh position={[0, -0.88, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.7, 10]} />
            <Glow color={GOLD} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/* -------------------------------------------------------------- Biblioteca */
/** Estante circular de livros encadernados: couro em tons de vinho, musgo, tabaco, preto e marfim, com filetes de ouro na lombada. */
const SPINES = [0.5, 0.64, 0.56, 0.72, 0.6, 0.68, 0.52, 0.76];
const COUROS = ["#5a1622", "#2f3b26", "#6b4a2b", "#17140f", "#3d1f2b", "#8a6a3a", "#e8dfc8", "#24302a", "#4a2418"];
function Library({ color }: P) {
  const tiers = useRef<THREE.Group>(null!);
  const pages = useRef<THREE.Group>(null!);
  const Y = [-1.05, -0.2, 0.65];
  useFrame((st, dt) => {
    const t = st.clock.elapsedTime;
    tiers.current.children.forEach((g, i) => {
      g.rotation.y += dt * (i % 2 ? -0.08 : 0.1);
    });
    pages.current.children.forEach((p, i) => {
      const a = t * 0.3 + (i / 4) * Math.PI * 2;
      p.position.set(Math.cos(a) * 2.25, 1.15 + Math.sin(t * 0.7 + i) * 0.25, Math.sin(a) * 2.25);
      p.rotation.set(Math.sin(t * 1.1 + i) * 0.4, -a + Math.PI / 2, Math.sin(t + i) * 0.2);
    });
  });
  return (
    <group position={[0, -0.1, 0]}>
      <group ref={tiers}>
        {Y.map((y, ti) => (
          <group key={ti} position={[0, y, 0]}>
            <mesh position={[0, -0.03, 0]}>
              <cylinderGeometry args={[1.66, 1.66, 0.05, 72]} />
              <meshPhysicalMaterial color="#2a1d12" roughness={0.5} metalness={0.1} clearcoat={0.6} />
            </mesh>
            <mesh position={[0, -0.005, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[1.66, 0.008, 8, 120]} />
              <Glow color={GOLD} />
            </mesh>
            {Array.from({ length: 22 }, (_, i) => {
              const a = (i / 22) * Math.PI * 2;
              const h = SPINES[(i + ti * 3) % SPINES.length];
              const w = 0.13 + ((i * 7 + ti) % 4) * 0.025;
              const couro = COUROS[(i * 5 + ti * 2) % COUROS.length];
              return (
                <group key={i} position={[Math.cos(a) * 1.4, h / 2, Math.sin(a) * 1.4]} rotation={[0, -a + Math.PI / 2, (i % 9 === 4 ? 0.12 : 0)]}>
                  <mesh>
                    <boxGeometry args={[w, h, 0.42]} />
                    <meshPhysicalMaterial color={couro} roughness={0.55} metalness={0.05} clearcoat={0.35} clearcoatRoughness={0.4} />
                  </mesh>
                  {[0.32, -0.32].map((k) => (
                    <mesh key={k} position={[0, h * k, 0.212]}>
                      <boxGeometry args={[w * 0.96, 0.014, 0.004]} />
                      <meshBasicMaterial color={GOLD} toneMapped={false} />
                    </mesh>
                  ))}
                </group>
              );
            })}
          </group>
        ))}
      </group>
      <mesh position={[0, 0.1, 0]}>
        <sphereGeometry args={[0.13, 28, 28]} />
        <meshBasicMaterial color="#fff2d0" toneMapped={false} />
      </mesh>
      <pointLight position={[0, 0.1, 0]} color="#ffd9a0" intensity={3} distance={4} />
      <group ref={pages}>
        {Array.from({ length: 4 }, (_, i) => (
          <mesh key={i}>
            <planeGeometry args={[0.46, 0.62]} />
            <meshBasicMaterial color={i % 2 ? "#efe6cf" : color} transparent opacity={0.28} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ----------------------------------------------------------------- Hoje */
function Today({ color, progress }: P) {
  const hand = useRef<THREE.Group>(null!);
  const towers = useRef<THREE.Group>(null!);
  const h = useMemo(() => [0.9, 1.5, 1.1, 1.9, 1.3, 0.7, 1.05], []);
  useFrame((st, dt) => {
    hand.current.rotation.z -= dt * 0.35;
    towers.current.rotation.y += dt * 0.08;
    towers.current.children.forEach((c, i) => {
      c.scale.y = 1 + Math.sin(st.clock.elapsedTime * 1.2 + i) * 0.05;
    });
  });
  return (
    <group rotation={[-0.35, 0, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.2, 0.018, 14, 120]} />
        <Glow color={color} />
      </mesh>
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        const big = i % 6 === 0;
        return (
          <mesh key={i} position={[Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2]} rotation={[0, -a, 0]}>
            <boxGeometry args={[big ? 0.34 : 0.16, 0.02, 0.02]} />
            <Glow color={big ? GOLD : color} opacity={big ? 1 : 0.7} />
          </mesh>
        );
      })}
      <group ref={hand} rotation={[Math.PI / 2, 0, 0]}>
        <mesh position={[0, 1.0, 0]}>
          <boxGeometry args={[0.04, 2.0, 0.02]} />
          <Glow color={GOLD} />
        </mesh>
      </group>
      <group ref={towers}>
        {h.map((v, i) => {
          const a = (i / 7) * Math.PI * 2;
          const feito = i / 7 < progress + 0.01;
          return (
            <group key={i} position={[Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35]}>
              <mesh position={[0, v / 2, 0]}>
                <boxGeometry args={[0.28, v, 0.28]} />
                <Glow color={feito ? GOLD : color} opacity={0.14} />
              </mesh>
              <group position={[0, v / 2, 0]}>
                <Frame size={[0.28, v, 0.28]} color={feito ? GOLD : color} />
              </group>
            </group>
          );
        })}
      </group>
      <mesh>
        <sphereGeometry args={[0.14, 28, 28]} />
        <meshBasicMaterial color="#fff" toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------ Sala de aula */
/** Só a lousa e o professor: sem carteiras. Lousa grande de moldura dourada, giz na bandeja, estante de apoio e o texto sendo escrito. */
function Classroom({ color }: P) {
  const linhas = useRef<THREE.Group>(null!);
  const giz = useRef<THREE.Group>(null!);
  const ponteiro = useRef<THREE.Mesh>(null!);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    // as linhas do quadro vão sendo "escritas" em ciclo, uma depois da outra
    linhas.current.children.forEach((c, i) => {
      const fase = (t * 0.28 - i * 0.16) % 1.6;
      const k = Math.min(1, Math.max(0.001, fase * 1.6));
      c.scale.x = k;
      c.position.x = -1.45 + (c.userData.w as number) * k * 0.5;
    });
    giz.current.children.forEach((c, i) => {
      c.position.y = 0.08 + Math.sin(t * 0.9 + i * 1.7) * 0.05;
      c.rotation.z = Math.sin(t * 0.6 + i) * 0.1;
    });
    ponteiro.current.position.x = 0.9 + Math.sin(t * 0.5) * 0.35;
  });
  const larguras = [2.6, 2.1, 2.9, 1.6, 2.3];
  return (
    <group position={[0, -0.35, 0]} rotation={[-0.08, 0, 0]}>
      {/* lousa */}
      <mesh position={[0, 1.45, -1.6]}>
        <planeGeometry args={[4.9, 2.7]} />
        <meshBasicMaterial color="#0c0b09" transparent opacity={0.92} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <group position={[0, 1.45, -1.6]}>
        <Frame size={[4.9, 2.7, 0.05]} color={GOLD} />
      </group>
      <group position={[0, 1.45, -1.58]}>
        <Frame size={[4.7, 2.5, 0.01]} color={color} />
      </group>
      {/* texto no quadro */}
      <group ref={linhas} position={[0, 0, 0]}>
        {larguras.map((w, i) => (
          <mesh key={i} position={[-1.45 + w * 0.5, 2.25 - i * 0.38, -1.56]} userData={{ w }}>
            <boxGeometry args={[w, 0.03, 0.005]} />
            <Glow color={i === 2 ? GOLD : "#f3efe4"} opacity={0.9} />
          </mesh>
        ))}
      </group>
      {/* gráfico no canto */}
      <mesh position={[1.55, 1.2, -1.56]}>
        <ringGeometry args={[0.46, 0.485, 64]} />
        <Glow color={GOLD} />
      </mesh>
      <mesh position={[1.55, 1.2, -1.56]}>
        <boxGeometry args={[1.0, 0.012, 0.004]} />
        <Glow color={color} opacity={0.8} />
      </mesh>
      <mesh position={[1.55, 1.2, -1.56]}>
        <boxGeometry args={[0.012, 1.0, 0.004]} />
        <Glow color={color} opacity={0.8} />
      </mesh>
      {/* ponteiro dourado */}
      <mesh ref={ponteiro} position={[0.9, 0.78, -1.5]} rotation={[0, 0, -0.5]}>
        <cylinderGeometry args={[0.012, 0.012, 1.1, 8]} />
        <Glow color={GOLD} />
      </mesh>
      {/* bandeja de giz */}
      <mesh position={[0, 0.08, -1.5]}>
        <boxGeometry args={[4.9, 0.05, 0.14]} />
        <Glow color={GOLD} opacity={0.55} />
      </mesh>
      <group ref={giz} position={[-1.3, 0, -1.48]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[i * 0.22, 0.08, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 0.14, 8]} />
            <Glow color="#ffffff" opacity={0.9} />
          </mesh>
        ))}
      </group>
      {/* estante do professor */}
      <group position={[1.9, 0, -0.5]}>
        <mesh position={[0, 0.55, 0]}>
          <boxGeometry args={[0.7, 0.05, 0.5]} />
          <Glow color={GOLD} opacity={0.7} />
        </mesh>
        <mesh position={[0, 0.28, 0]}>
          <boxGeometry args={[0.08, 0.55, 0.08]} />
          <Glow color={GOLD} opacity={0.5} />
        </mesh>
        <mesh position={[0, 0.62, 0]} rotation={[-0.3, 0, 0]}>
          <boxGeometry args={[0.5, 0.025, 0.34]} />
          <Glow color="#ffffff" opacity={0.5} />
        </mesh>
      </group>
      {/* piso: uma única linha de horizonte, sem móveis */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.6, 3.4]} />
        <meshBasicMaterial color={color} transparent opacity={0.05} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------- Mídia */
const BARRAS = Array.from({ length: 18 }, (_, i) => i);
function Media({ color }: P) {
  const reel = useRef<THREE.Group>(null!);
  const barras = useRef<THREE.Group>(null!);
  useFrame((s, dt) => {
    reel.current.rotation.z -= dt * 0.35;
    const t = s.clock.elapsedTime;
    barras.current.children.forEach((b, i) => {
      const h = 0.25 + (Math.sin(t * 2.4 + i * 0.7) * 0.5 + 0.5) * (0.5 + Math.sin(i * 1.3) * 0.25) * 1.1;
      b.scale.y = h;
      b.position.y = h / 2;
    });
  });
  const furos = useMemo(() => Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2), []);
  return (
    <group position={[0, 0.15, 0]}>
      <group ref={reel} position={[0, 0.55, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[1.15, 1.15, 0.16, 96]} />
          <Glow color={color} />
        </mesh>
        <mesh rotation={[0, 0, 0]} position={[0, 0, 0.09]}>
          <torusGeometry args={[1.15, 0.035, 24, 128]} />
          <Glow color={GOLD} />
        </mesh>
        {furos.map((r, i) => (
          <mesh key={i} position={[Math.cos(r) * 0.62, Math.sin(r) * 0.62, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.2, 48]} />
            <meshBasicMaterial color="#050506" />
          </mesh>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.17, 0.17, 0.26, 48]} />
          <Glow color={GOLD} />
        </mesh>
      </group>
      <mesh position={[1.9, 0.55, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.32, 0.5, 3]} />
        <Glow color="#ffffff" opacity={0.92} />
      </mesh>
      <group ref={barras} position={[-1.35, -1.75, 0.2]}>
        {BARRAS.map((i) => (
          <mesh key={i} position={[i * 0.16, 0.3, 0]}>
            <boxGeometry args={[0.1, 1, 0.1]} />
            <Glow color={i % 3 === 0 ? GOLD : "#8a8170"} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* --------------------------------------------------------- Espiritualidade */
/** Rosácea gótica atrás de uma cruz de luz, com velas acesas ao pé: silêncio, não espetáculo. */
const VELAS = [-1.2, -0.8, -0.4, 0.4, 0.8, 1.2];
function Sanctuary({ color }: P) {
  const rosa = useRef<THREE.Group>(null!);
  const chamas = useRef<THREE.Group>(null!);
  const petalas = useMemo(() => Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2), []);
  useFrame((s, dt) => {
    rosa.current.rotation.z += dt * 0.04;
    const t = s.clock.elapsedTime;
    chamas.current.children.forEach((c, i) => {
      const f = 1 + Math.sin(t * 9 + i * 2.1) * 0.08 + Math.sin(t * 13.7 + i) * 0.05;
      c.scale.set(1, f, 1);
    });
  });
  return (
    <group position={[0, 0.1, 0]}>
      <group ref={rosa} position={[0, 0.55, -0.6]}>
        <mesh>
          <torusGeometry args={[1.62, 0.03, 16, 160]} />
          <Glow color={GOLD} />
        </mesh>
        <mesh>
          <torusGeometry args={[1.42, 0.012, 12, 160]} />
          <Glow color={color} opacity={0.8} />
        </mesh>
        {petalas.map((a, i) => (
          <group key={i} position={[Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0]}>
            <mesh>
              <torusGeometry args={[0.36, 0.01, 10, 64]} />
              <Glow color={i % 2 ? color : GOLD} opacity={0.75} />
            </mesh>
            <mesh>
              <circleGeometry args={[0.34, 40]} />
              <meshBasicMaterial color={i % 3 === 0 ? "#8e1f33" : color} transparent opacity={0.07} toneMapped={false} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          </group>
        ))}
        <mesh>
          <torusGeometry args={[0.42, 0.02, 12, 80]} />
          <Glow color={GOLD} />
        </mesh>
      </group>
      {/* cruz de luz */}
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[0.07, 2.5, 0.07]} />
        <meshBasicMaterial color="#fff4d6" toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.05, 0]}>
        <boxGeometry args={[1.1, 0.07, 0.07]} />
        <meshBasicMaterial color="#fff4d6" toneMapped={false} />
      </mesh>
      {/* degraus do altar */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, -0.92 - i * 0.14, 0.2 + i * 0.18]}>
          <boxGeometry args={[3.2 + i * 0.5, 0.12, 0.6 + i * 0.3]} />
          <Glow color={i === 0 ? GOLD : "#3a332a"} opacity={i === 0 ? 0.9 : 0.6} />
        </mesh>
      ))}
      <group ref={chamas}>
        {VELAS.map((x, i) => (
          <group key={i} position={[x, -0.86, 0.35]}>
            <mesh position={[0, 0.2 + (i % 3) * 0.05, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 0.4 + (i % 3) * 0.1, 20]} />
              <meshPhysicalMaterial color="#efe6cf" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.48 + (i % 3) * 0.1, 0]}>
              <coneGeometry args={[0.035, 0.13, 12]} />
              <meshBasicMaterial color="#ffd27a" toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ Câmera */
/** Objetiva com diafragma de lâminas: abre e fecha devagar, como se focasse. */
function Lens({ color }: P) {
  const iris = useRef<THREE.Group>(null!);
  const aro = useRef<THREE.Group>(null!);
  const laminas = useMemo(() => Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2), []);
  useFrame((s, dt) => {
    const k = 0.5 + Math.sin(s.clock.elapsedTime * 0.6) * 0.5;
    iris.current.children.forEach((b, i) => {
      const r = 0.62 + k * 0.4;
      b.position.set(Math.cos(laminas[i]) * r, Math.sin(laminas[i]) * r, 0);
      b.rotation.z = laminas[i] + Math.PI / 2 + k * 0.25;
    });
    aro.current.rotation.z += dt * 0.2;
  });
  return (
    <group position={[0, 0.2, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.35]}>
        <cylinderGeometry args={[1.55, 1.7, 0.7, 96, 1, true]} />
        <meshPhysicalMaterial color="#121214" metalness={0.9} roughness={0.3} side={THREE.DoubleSide} />
      </mesh>
      <group ref={aro}>
        <mesh>
          <torusGeometry args={[1.58, 0.05, 16, 160]} />
          <Glow color={GOLD} />
        </mesh>
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0]} rotation={[0, 0, a]}>
              <boxGeometry args={[i % 5 === 0 ? 0.14 : 0.07, 0.012, 0.012]} />
              <Glow color={i % 5 === 0 ? GOLD : color} opacity={0.8} />
            </mesh>
          );
        })}
      </group>
      <group ref={iris} position={[0, 0, 0.02]}>
        {laminas.map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0]} rotation={[0, 0, a + Math.PI / 2]}>
            <boxGeometry args={[0.78, 0.03, 0.02]} />
            <Glow color={i % 2 ? GOLD : color} opacity={0.9} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 0, -0.2]}>
        <circleGeometry args={[0.5, 48]} />
        <meshBasicMaterial color="#fff2d0" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Conexões: um núcleo e quatro satélites (cofre, música, vídeo, computador) ligados por fios de luz. */
function Rede({ color }: P) {
  const g = useRef<THREE.Group>(null!);
  const pulsos = useRef<THREE.Mesh[]>([]);
  const nos = useMemo(
    () =>
      [0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        return new THREE.Vector3(Math.cos(a) * 1.7, (i % 2 ? 0.45 : -0.35), Math.sin(a) * 1.7);
      }),
    [],
  );
  useFrame((s, dt) => {
    g.current.rotation.y += dt * 0.18;
    const t = s.clock.elapsedTime;
    pulsos.current.forEach((m, i) => {
      if (!m) return;
      const k = (t * 0.45 + i * 0.25) % 1;
      m.position.copy(nos[i]).multiplyScalar(1 - k);
    });
  });
  return (
    <group ref={g} position={[0, 0.25, 0]}>
      <mesh>
        <icosahedronGeometry args={[0.5, 3]} />
        <meshPhysicalMaterial color="#141210" metalness={0.95} roughness={0.22} clearcoat={1} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.56, 1]} />
        <meshBasicMaterial color={GOLD} wireframe transparent opacity={0.45} />
      </mesh>
      {nos.map((p, i) => (
        <group key={i}>
          <mesh position={p}>
            <sphereGeometry args={[0.2, 48, 48]} />
            <meshPhysicalMaterial color={i === 0 ? GOLD : "#1b1916"} metalness={0.9} roughness={0.25} emissive={i === 0 ? GOLD : color} emissiveIntensity={i === 0 ? 0.25 : 0.08} />
          </mesh>
          <mesh position={p.clone().multiplyScalar(0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize())}>
            <cylinderGeometry args={[0.008, 0.008, p.length(), 6]} />
            <meshBasicMaterial color={GOLD} transparent opacity={0.5} />
          </mesh>
          <mesh ref={(m) => { if (m) pulsos.current[i] = m; }}>
            <sphereGeometry args={[0.035, 12, 12]} />
            <Glow color={GOLD} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------- Criptografia (cadeia de blocos) */
function Blockchain({ color, progress }: P) {
  const cadeia = useRef<THREE.Group>(null!);
  const mina = useRef<THREE.Mesh>(null!);
  const n = 5;
  useFrame((st, dt) => {
    cadeia.current.rotation.y += dt * 0.25;
    const t = st.clock.elapsedTime;
    cadeia.current.children.forEach((c, i) => {
      c.position.y = Math.sin(t * 0.8 + i * 0.7) * 0.06;
    });
    if (mina.current) {
      const s = 1 + Math.abs(Math.sin(t * 3)) * 0.12;
      mina.current.scale.setScalar(s);
    }
  });
  return (
    <group rotation={[-0.2, 0, 0]}>
      <group ref={cadeia}>
        {Array.from({ length: n }, (_, i) => {
          const x = (i - (n - 1) / 2) * 1.15;
          const feito = i / n <= progress + 0.01;
          return (
            <group key={i} position={[x, 0, 0]}>
              <mesh>
                <boxGeometry args={[0.8, 0.8, 0.8]} />
                <Glow color={feito ? GOLD : color} opacity={feito ? 1 : 0.5} />
              </mesh>
              <Frame size={[0.82, 0.82, 0.82]} color={feito ? GOLD : color} opacity={0.85} />
              {i < n - 1 && (
                <mesh position={[0.575, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <torusGeometry args={[0.12, 0.03, 10, 24]} />
                  <Glow color={GOLD} />
                </mesh>
              )}
            </group>
          );
        })}
      </group>
      {/* bloco sendo minerado, pulsando */}
      <mesh ref={mina} position={[(n / 2) * 1.15 + 0.2, 0.9, 0]}>
        <octahedronGeometry args={[0.32, 0]} />
        <Glow color={CORAL} opacity={0.85} />
      </mesh>
    </group>
  );
}

export const MODELS: Record<SceneId, (p: P) => React.ReactElement> = {
  jarvis: Ilha,
  treino: Body,
  nutricao: Nutrition,
  sono: Sleep,
  mente: Mind,
  espiritualidade: Sanctuary,
  financas: Finance,
  carreira: Career,
  estudos: Study,
  planejador: Planner,
  habitos: Habits,
  hoje: Today,
  imperio: () => <Imperio />,
  camera: Lens,
  conexoes: Rede,
  aula: Classroom,
  estudio: () => <group />,
  midia: Media,
  cerebro: CerebroModel,
  lab: Lab,
  pesquisa: Research,
  biblioteca: Library,
  cripto: Blockchain,
  fabrica: Fabrica,
};
