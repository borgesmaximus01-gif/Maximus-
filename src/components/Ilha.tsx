"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Ilha do MAXIMUS: um mundo em voxels (cubinhos), no estilo pixel art. Uma ilha flutuante com a cruz do emblema,
 * árvores, pirâmide, obelisco e cachoeira, cercada de luas de formas diferentes, cristais e nuvens.
 * Tudo é gerado por código com uma semente fixa (sempre a mesma ilha), usando poucas malhas instanciadas.
 */

type P = { color: string; streak: number; progress: number };

const S = 0.17; // lado de cada voxel
const ouro = "#e6bb5a";

function sorteio(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Voxel = { x: number; y: number; z: number; c: string };
const escolhe = <T,>(r: () => number, l: T[]) => l[Math.floor(r() * l.length) % l.length];

const MUSGO = ["#59693a", "#667a40", "#4f5f33", "#718449"];
const TERRA = ["#4a3b2c", "#55432f", "#3d3124"];
const PEDRA = ["#6e6659", "#5d574c", "#7a7164", "#4b463e"];
const ESCURA = ["#2e2a26", "#38332d", "#26231f"];
const AREIA = ["#a89368", "#b3a074", "#9a865c"];
const FOLHA = ["#3f6b3a", "#4f8244", "#355c32"];

/** Monta todos os voxels da ilha e de seus objetos. */
function construir() {
  const r = sorteio(20261211);
  const base: Voxel[] = [];
  const R = 10;
  const prof = 9;
  const posso = new Set<string>();
  for (let y = 0; y <= prof; y++) {
    const raio = R * Math.pow(1 - y / (prof + 1.4), 0.75);
    for (let x = -R - 1; x <= R + 1; x++) {
      for (let z = -R - 1; z <= R + 1; z++) {
        const d = Math.hypot(x, z);
        if (d > raio + (r() - 0.5) * 1.4) continue;
        let c: string;
        if (y === 0) c = d > raio - 1.3 && r() < 0.5 ? escolhe(r, PEDRA) : escolhe(r, MUSGO);
        else if (y <= 2) c = escolhe(r, TERRA);
        else c = r() < 0.7 ? escolhe(r, PEDRA) : escolhe(r, ESCURA);
        base.push({ x, y: -y, z, c });
        if (y === 0) posso.add(`${x},${z}`);
      }
    }
  }
  const obj: Voxel[] = [];
  const sobre = (x: number, z: number) => posso.has(`${x},${z}`);
  // plinto de pedra no centro e a cruz de ouro (separada: brilha por conta própria)
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (sobre(x, z)) obj.push({ x, y: 1, z, c: x === 0 && z === 0 ? "#8a8174" : escolhe(r, PEDRA) });
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) obj.push({ x, y: 2, z, c: escolhe(r, PEDRA) });
  // árvores
  for (const [tx, tz] of [[6, 3], [-6, 4], [4, -6], [-3, 7], [7, -2]] as const) {
    if (!sobre(tx, tz)) continue;
    const alt = 2 + Math.floor(r() * 2);
    for (let h = 1; h <= alt; h++) obj.push({ x: tx, y: h, z: tz, c: "#5a3f26" });
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) obj.push({ x: tx + dx, y: alt + 1, z: tz + dz, c: escolhe(r, FOLHA) });
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) obj.push({ x: tx + dx, y: alt + 2, z: tz + dz, c: escolhe(r, FOLHA) });
    obj.push({ x: tx, y: alt + 3, z: tz, c: escolhe(r, FOLHA) });
  }
  // pirâmide em degraus
  const [px, pz] = [-6, -5];
  for (let nivel = 0; nivel < 3; nivel++) {
    const w = 2 - nivel;
    for (let dx = -w; dx <= w; dx++) for (let dz = -w; dz <= w; dz++) obj.push({ x: px + dx, y: 1 + nivel, z: pz + dz, c: escolhe(r, AREIA) });
  }
  // obelisco com ponta dourada
  const [ox, oz] = [5, 5];
  if (sobre(ox, oz)) {
    for (let h = 1; h <= 6; h++) obj.push({ x: ox, y: h, z: oz, c: escolhe(r, ESCURA) });
    obj.push({ x: ox, y: 7, z: oz, c: ouro });
  }
  // pedrinhas e flores
  for (let i = 0; i < 18; i++) {
    const x = Math.round((r() - 0.5) * 18);
    const z = Math.round((r() - 0.5) * 18);
    if (!sobre(x, z) || Math.hypot(x, z) < 3.2) continue;
    obj.push({ x, y: 1, z, c: r() < 0.5 ? "#c9b27a" : r() < 0.5 ? "#a8324a" : escolhe(r, PEDRA) });
  }
  // a cruz: haste de 8 e braços, em ouro
  const cruz: Voxel[] = [];
  for (let h = 3; h <= 10; h++) cruz.push({ x: 0, y: h, z: 0, c: ouro });
  for (const dx of [-2, -1, 1, 2]) cruz.push({ x: dx, y: 8, z: 0, c: ouro });
  return { base, obj, cruz };
}

function Voxels({ voxels, material = "lambert", brilho = false, opacidade = 1 }: { voxels: Voxel[]; material?: "lambert" | "basic"; brilho?: boolean; opacidade?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const m = new THREE.Object3D();
    const c = new THREE.Color();
    voxels.forEach((v, i) => {
      m.position.set(v.x * S, v.y * S, v.z * S);
      m.updateMatrix();
      ref.current.setMatrixAt(i, m.matrix);
      ref.current.setColorAt(i, c.set(v.c));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [voxels]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, voxels.length]} frustumCulled={false}>
      <boxGeometry args={[S, S, S]} />
      {material === "basic" || brilho ? <meshBasicMaterial toneMapped={false} transparent={opacidade < 1} opacity={opacidade} depthWrite={opacidade >= 1} /> : <meshLambertMaterial transparent={opacidade < 1} opacity={opacidade} depthWrite={opacidade >= 1} />}
    </instancedMesh>
  );
}

/** Esfera feita de cubinhos (luas). */
function esfera(raio: number, cores: string[], seed: number): Voxel[] {
  const r = sorteio(seed);
  const out: Voxel[] = [];
  const n = Math.ceil(raio);
  for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) if (Math.hypot(x, y, z) <= raio + 0.2) out.push({ x, y, z, c: escolhe(r, cores) });
  return out;
}

function Lua({ voxels, raio, vel, inclina, fase, escala = 1 }: { voxels: Voxel[]; raio: number; vel: number; inclina: number; fase: number; escala?: number }) {
  const g = useRef<THREE.Group>(null!);
  const filho = useRef<THREE.Group>(null!);
  useFrame((st) => {
    const t = st.clock.elapsedTime * vel + fase;
    filho.current.position.set(Math.cos(t) * raio, 0, Math.sin(t) * raio);
    filho.current.rotation.y = -t * 2;
  });
  return (
    <group ref={g} rotation={[inclina, 0, inclina * 0.5]}>
      <group ref={filho} scale={escala}>
        <Voxels voxels={voxels} />
      </group>
    </group>
  );
}

function Cachoeira() {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const N = 16;
  const cor = useMemo(() => new THREE.Color("#cfe6ec"), []);
  useLayoutEffect(() => {
    for (let i = 0; i < N; i++) ref.current.setColorAt(i, cor);
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [cor]);
  useFrame((st) => {
    const m = new THREE.Object3D();
    const ang = 0.7;
    const x = Math.cos(ang) * 9 * S;
    const z = Math.sin(ang) * 9 * S;
    for (let i = 0; i < N; i++) {
      const k = (st.clock.elapsedTime * 0.45 + i / N) % 1; // 0 no topo, 1 lá embaixo
      m.position.set(x + Math.sin(i * 7.1) * 0.03, 0.05 - k * 3.2, z + Math.cos(i * 5.3) * 0.03);
      m.scale.setScalar(1 - k * 0.7);
      m.updateMatrix();
      ref.current.setMatrixAt(i, m.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <boxGeometry args={[S * 0.8, S * 0.8, S * 0.8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function Cristais({ color }: { color: string }) {
  const ref = useRef<THREE.Group>(null!);
  const pecas = useMemo(() => {
    const r = sorteio(77);
    return Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * Math.PI * 2 + r() * 0.5, d: 2.5 + r() * 1.4, y: -0.4 + r() * 2.4, s: 0.1 + r() * 0.1, f: r() * 6, cor: [ouro, color, "#a8324a"][i % 3] }));
  }, [color]);
  useFrame((st) => {
    ref.current.children.forEach((c, i) => {
      const p = pecas[i];
      c.position.y = p.y + Math.sin(st.clock.elapsedTime * 0.8 + p.f) * 0.12;
      c.rotation.y = st.clock.elapsedTime * (0.5 + (i % 3) * 0.3);
    });
  });
  return (
    <group ref={ref}>
      {pecas.map((p, i) => (
        <mesh key={i} position={[Math.cos(p.a) * p.d, p.y, Math.sin(p.a) * p.d]}>
          <octahedronGeometry args={[p.s, 0]} />
          <meshBasicMaterial color={p.cor} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function Nuvens() {
  const g = useRef<THREE.Group>(null!);
  const conj = useMemo(() => {
    const r = sorteio(5);
    return [0, 1, 2].map((k) => {
      const v: Voxel[] = [];
      for (let i = 0; i < 20; i++) v.push({ x: Math.round((r() - 0.5) * 8), y: Math.round((r() - 0.5) * 1.6), z: Math.round((r() - 0.5) * 3), c: r() < 0.5 ? "#8a8799" : "#a19eb0" });
      return { v, a: (k / 3) * Math.PI * 2, d: 2.1 + k * 0.5, y: -1.6 - k * 0.2 };
    });
  }, []);
  useFrame((_, dt) => {
    g.current.rotation.y += dt * 0.06;
  });
  return (
    <group ref={g}>
      {conj.map((c, i) => (
        <group key={i} position={[Math.cos(c.a) * c.d, c.y, Math.sin(c.a) * c.d]} rotation={[0, -c.a, 0]}>
          <Voxels voxels={c.v} opacidade={0.7} />
        </group>
      ))}
    </group>
  );
}

export default function Ilha({ color, progress }: P) {
  const { base, obj, cruz } = useMemo(construir, []);
  const todo = useMemo(() => [...base, ...obj], [base, obj]);
  const flutua = useRef<THREE.Group>(null!);
  const luaPedra = useMemo(() => esfera(2, ["#d8d2c0", "#bdb7a5", "#a8a290"], 3), []);
  const luaVinho = useMemo(() => esfera(1.6, ["#8e1f33", "#a8324a", "#741a2a"], 4), []);
  const luaCor = useMemo(() => esfera(1.2, [color, "#ffffff"], 5), [color]);
  useFrame((st) => {
    flutua.current.position.y = -0.25 + Math.sin(st.clock.elapsedTime * 0.6) * 0.08;
  });
  return (
    <group scale={1.2}>
      <ambientLight intensity={0.9} />
      <group ref={flutua}>
        <Voxels voxels={todo} />
        <Voxels voxels={cruz} brilho />
        <Cachoeira />
        <pointLight position={[0, 1.8, 0]} intensity={2.5 + progress * 2} distance={4} color={ouro} />
      </group>
      <Lua voxels={luaPedra} raio={3.1} vel={0.22} inclina={0.25} fase={0} escala={0.9} />
      <Lua voxels={luaVinho} raio={3.6} vel={0.15} inclina={-0.35} fase={2.1} escala={0.8} />
      <Lua voxels={luaCor} raio={2.7} vel={0.31} inclina={0.6} fase={4.2} escala={0.7} />
      <Cristais color={color} />
      <Nuvens />
    </group>
  );
}
