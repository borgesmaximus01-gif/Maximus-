"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { AGENTS } from "@/lib/agents";
import { ANDARES, agentesDoAndar } from "@/lib/operacao";
import { ponte } from "@/lib/ponte";

/**
 * Império: a sede dos agentes. Uma torre de vidro escuro com aletas de ouro, andares em corte
 * (cada andar é uma área, cada mesa um agente) e a cidade ao redor, com avenidas e trânsito.
 * O estado de cada agente vem do motor de operação (lib/operacao.ts) pela ponte, sem re-renderizar.
 */

const GOLD = "#e6bb5a";
const CHAO = -2.35;
const BASE = -1.9;
const ALT = 0.52;
const W = 2.4;
const D = 1.5;
const TOPO = BASE + ANDARES.length * ALT;
const COR_AREA: Record<string, string> = {
  "Assistência pessoal": "#d9a86a",
  Educação: "#c9b48a",
  "Design e multimídia": "#d98a6a",
  Engenharia: "#a9b0a0",
  "Pesquisa e conhecimento": "#e9dcb6",
  Imperium: "#e6bb5a",
  "Coordenação executiva": "#f0d49a",
  Núcleo: "#fff2d0",
};
const PELE = ["#e0b48f", "#c68e64", "#8d5a3b", "#f1caa5", "#6e4329", "#b07a52"];
const CABELO = ["#1a1410", "#3b2617", "#6b4a2a", "#2a2a2a", "#9c8a6a", "#14100c"];
const ROUPA = ["#1b1b20", "#22201c", "#141418", "#2a2520", "#1e1a24"];

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fachada com janelas acesas em tons quentes, gerada no navegador (nada é baixado). */
function texJanelas(seed: number, repY: number) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 64, 128);
  const r = rng(seed);
  for (let y = 3; y < 125; y += 7)
    for (let x = 3; x < 61; x += 6) {
      const v = r();
      if (v < 0.3) {
        g.fillStyle = v < 0.04 ? "#fff3dc" : v < 0.18 ? "#ffc46e" : "#9a6a30";
        g.fillRect(x, y, 4, 4);
      }
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, repY);
  t.anisotropy = 4;
  return t;
}

/* ------------------------------------------------------------------ cidade */
type Predio = { x: number; z: number; w: number; d: number; h: number };
function Predios() {
  const refs = [useRef<THREE.InstancedMesh>(null!), useRef<THREE.InstancedMesh>(null!), useRef<THREE.InstancedMesh>(null!)];
  const grupos = useMemo(() => {
    const r = rng(11);
    const out: Predio[][] = [[], [], []];
    for (let gx = -17; gx <= 17; gx += 1.42)
      for (let gz = -17; gz <= 17; gz += 1.42) {
        const dist = Math.hypot(gx, gz);
        if (dist < 5.3 || dist > 18) continue;
        if (Math.abs(gx) < 0.95 || Math.abs(gz) < 0.95) continue;
        if (dist < 9 && Math.abs(gx) < 3.2) continue; // praças diante e atrás da torre: a vista fica livre
        if (r() < 0.1) continue;
        const h = 0.3 + Math.pow(r(), 2.1) * (dist < 9 ? 3.8 : 2.8);
        const p = { x: gx + (r() - 0.5) * 0.18, z: gz + (r() - 0.5) * 0.18, w: 0.72 + r() * 0.45, d: 0.72 + r() * 0.45, h };
        out[h < 1.1 ? 0 : h < 2.3 ? 1 : 2].push(p);
      }
    return out;
  }, []);
  const mats = useMemo(
    () =>
      [1, 2, 3].map((rep, i) => {
        const tex = texJanelas(40 + i, rep);
        const lado = new THREE.MeshStandardMaterial({ color: "#0b0b0e", roughness: 0.55, metalness: 0.5, emissive: "#ffd7a0", emissiveMap: tex, emissiveIntensity: 0.75 });
        const teto = new THREE.MeshStandardMaterial({ color: "#111114", roughness: 0.85 });
        return [lado, lado, teto, teto, lado, lado];
      }),
    [],
  );
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  useEffect(() => {
    const m = new THREE.Object3D();
    grupos.forEach((l, gi) => {
      const mesh = refs[gi].current;
      l.forEach((p, i) => {
        m.position.set(p.x, CHAO, p.z);
        m.scale.set(p.w, p.h, p.d);
        m.updateMatrix();
        mesh.setMatrixAt(i, m.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grupos]);
  useEffect(() => () => mats.forEach((ms) => ms.forEach((x) => { (x as THREE.MeshStandardMaterial).emissiveMap?.dispose(); x.dispose(); })), [mats]);
  return (
    <>
      {grupos.map((l, i) => (
        <instancedMesh key={i} ref={refs[i]} args={[geo, mats[i], l.length]} />
      ))}
    </>
  );
}

type Carro = { anel: boolean; dir: 1 | -1; eixo: 0 | 1 | 2 | 3; v: number; t: number };
const CORES_CARRO = ["#141518", "#1d1f24", "#2a2c31", "#3b3e44", "#5b1420", "#0f1b33", "#8a8d93", "#c9c6bd"];
/** Carros com carroceria, para-brisa escuro, farol na frente e lanterna atrás; seguem a curva do anel e as avenidas. */
function Transito() {
  const corpo = useRef<THREE.InstancedMesh>(null!);
  const cabine = useRef<THREE.InstancedMesh>(null!);
  const farol = useRef<THREE.InstancedMesh>(null!);
  const lanterna = useRef<THREE.InstancedMesh>(null!);
  const carros = useMemo<Carro[]>(() => {
    const r = rng(3);
    return Array.from({ length: 64 }, (_, i) => ({ anel: i < 22, dir: r() < 0.5 ? 1 : -1, eixo: (i % 4) as 0 | 1 | 2 | 3, v: 0.35 + r() * 0.45, t: r() * 100 }));
  }, []);
  useEffect(() => {
    const c = new THREE.Color();
    const r = rng(9);
    carros.forEach((_, i) => corpo.current.setColorAt(i, c.set(CORES_CARRO[Math.floor(r() * CORES_CARRO.length)])));
    corpo.current.instanceColor!.needsUpdate = true;
  }, [carros]);
  const m = useMemo(() => new THREE.Object3D(), []);
  const aux = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, dt) => {
    carros.forEach((k, i) => {
      k.t += dt * k.v;
      if (k.anel) {
        const a = (k.t * 0.25 * k.dir) % (Math.PI * 2);
        const r = 3.9 + k.dir * 0.17;
        m.position.set(Math.cos(a) * r, CHAO + 0.03, Math.sin(a) * r);
        // de frente para onde anda: tangente do círculo no sentido do movimento
        m.rotation.set(0, -a + (k.dir > 0 ? 0 : Math.PI), 0);
      } else {
        const s = 4.4 + ((k.t * 1.6) % 13.5);
        const pos = k.dir > 0 ? s : 22.3 - s;
        const lado = k.dir * 0.2;
        const [x, z] = k.eixo === 0 ? [pos, lado] : k.eixo === 1 ? [-pos, -lado] : k.eixo === 2 ? [lado, pos] : [-lado, -pos];
        m.position.set(x, CHAO + 0.03, z);
        const sentido = k.eixo === 0 ? k.dir : k.eixo === 1 ? -k.dir : k.eixo === 2 ? k.dir : -k.dir;
        m.rotation.set(0, k.eixo < 2 ? (sentido > 0 ? Math.PI / 2 : -Math.PI / 2) : sentido > 0 ? 0 : Math.PI, 0);
      }
      m.updateMatrix();
      corpo.current.setMatrixAt(i, m.matrix);
      for (const [ref, dy, dz] of [[cabine, 0.028, -0.01], [farol, 0.006, 0.078], [lanterna, 0.008, -0.078]] as const) {
        aux.position.set(0, dy, dz).applyEuler(m.rotation).add(m.position);
        aux.rotation.copy(m.rotation);
        aux.updateMatrix();
        ref.current.setMatrixAt(i, aux.matrix);
      }
    });
    for (const ref of [corpo, cabine, farol, lanterna]) ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={corpo} args={[undefined, undefined, carros.length]} castShadow>
        <boxGeometry args={[0.07, 0.03, 0.15]} />
        <meshPhysicalMaterial metalness={0.6} roughness={0.28} clearcoat={1} clearcoatRoughness={0.1} />
      </instancedMesh>
      <instancedMesh ref={cabine} args={[undefined, undefined, carros.length]}>
        <boxGeometry args={[0.058, 0.024, 0.07]} />
        <meshPhysicalMaterial color="#050608" metalness={0.2} roughness={0.05} clearcoat={1} />
      </instancedMesh>
      <instancedMesh ref={farol} args={[undefined, undefined, carros.length]}>
        <boxGeometry args={[0.062, 0.01, 0.006]} />
        <meshBasicMaterial color="#fff4d8" toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={lanterna} args={[undefined, undefined, carros.length]}>
        <boxGeometry args={[0.062, 0.008, 0.006]} />
        <meshBasicMaterial color="#ff2a18" toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function Ruas() {
  const postes = useMemo(() => {
    const pts: number[] = [];
    for (let s = 4.8; s < 17.5; s += 0.9)
      for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
        for (const lado of [-0.55, 0.55]) pts.push(ax * s + (az ? lado : 0), CHAO + 0.16, az * s + (ax ? lado : 0));
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      pts.push(Math.cos(a) * 4.45, CHAO + 0.16, Math.sin(a) * 4.45);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  return (
    <group>
      <mesh position={[0, CHAO - 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[26, 72]} />
        <meshStandardMaterial color="#08080a" roughness={0.82} metalness={0.15} />
      </mesh>
      <mesh position={[0, CHAO + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.55, 4.25, 120]} />
        <meshPhysicalMaterial color="#0e0e11" roughness={0.32} metalness={0.45} clearcoat={0.8} clearcoatRoughness={0.25} />
      </mesh>
      {[0, Math.PI / 2].map((r) => (
        <mesh key={r} position={[0, CHAO + 0.001, 0]} rotation={[-Math.PI / 2, 0, r]}>
          <planeGeometry args={[36, 0.9]} />
          <meshPhysicalMaterial color="#0e0e11" roughness={0.32} metalness={0.45} clearcoat={0.8} clearcoatRoughness={0.25} />
        </mesh>
      ))}
      {/* praça da torre: pedra escura e um filete de ouro */}
      <mesh position={[0, CHAO + 0.02, 0]}>
        <cylinderGeometry args={[3.5, 3.55, 0.04, 96]} />
        <meshStandardMaterial color="#141317" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh position={[0, CHAO + 0.043, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.0, 3.03, 128]} />
        <meshBasicMaterial color={GOLD} toneMapped={false} />
      </mesh>
      <Faixas />
      <points geometry={postes}>
        <pointsMaterial color="#ffcf8a" size={0.07} sizeAttenuation toneMapped={false} />
      </points>
    </group>
  );
}

/** Faixas tracejadas no meio das avenidas, para a cidade ler como cidade. */
function Faixas() {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const pos = useMemo(() => {
    const out: [number, number, number][] = [];
    for (let s = 4.6; s < 17.6; s += 0.42) for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) out.push([ax * s, az * s, az ? 0 : Math.PI / 2]);
    return out;
  }, []);
  useEffect(() => {
    const o = new THREE.Object3D();
    pos.forEach(([x, z, r], i) => {
      o.position.set(x, CHAO + 0.004, z);
      o.rotation.set(-Math.PI / 2, 0, r);
      o.updateMatrix();
      ref.current.setMatrixAt(i, o.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [pos]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, pos.length]}>
      <planeGeometry args={[0.018, 0.2]} />
      <meshBasicMaterial color="#6b6152" />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ agentes */
const PESCOCO = 0.3;
function Agente({ id, x, z, cor, seed }: { id: string; x: number; z: number; cor: string; seed: number }) {
  const corpo = useRef<THREE.Group>(null!);
  const cabeca = useRef<THREE.Group>(null!);
  const bracos = useRef<THREE.Group>(null!);
  const tela = useRef<THREE.MeshStandardMaterial>(null!);
  const linha = useRef<THREE.Mesh>(null!);
  const halo = useRef<THREE.Mesh>(null!);
  const anel = useRef<THREE.Mesh>(null!);
  const r = useMemo(() => rng(seed * 97 + 5), [seed]);
  const look = useMemo(() => ({ pele: PELE[Math.floor(r() * PELE.length)], cabelo: CABELO[Math.floor(r() * CABELO.length)], roupa: ROUPA[Math.floor(r() * ROUPA.length)], fase: r() * 10 }), [r]);
  const corTela = useMemo(() => new THREE.Color(cor), [cor]);
  const ouro = useMemo(() => new THREE.Color(GOLD), []);
  useFrame((st) => {
    const t = st.clock.elapsedTime + look.fase;
    const e = ponte.get();
    const s = e.atividades[id]?.status ?? "aguardando";
    const trab = s === "trabalhando";
    const rel = s === "relatando";
    corpo.current.position.y = rel ? 0.06 + Math.sin(t * 2) * 0.004 : 0;
    corpo.current.rotation.x = s === "aguardando" ? -0.2 : 0.07;
    cabeca.current.rotation.y = s === "aguardando" ? Math.sin(t * 0.45) * 0.7 : rel ? Math.sin(t * 1.3) * 0.35 : Math.sin(t * 0.8) * 0.1;
    cabeca.current.rotation.x = trab ? 0.12 + Math.sin(t * 5) * 0.03 : 0;
    bracos.current.children.forEach((b, i) => {
      b.rotation.x = trab ? -1.05 + Math.sin(t * 15 + i * 1.9) * 0.12 : rel ? -0.5 + Math.sin(t * 2.2 + i) * 0.25 : -0.25;
    });
    tela.current.emissive.copy(rel ? ouro : corTela);
    tela.current.emissiveIntensity = trab ? 1.0 + Math.sin(t * 3.3) * 0.12 : rel ? 1.5 : 0.18;
    linha.current.visible = trab;
    linha.current.position.y = -0.045 + ((t * 0.06) % 0.09);
    halo.current.visible = rel;
    halo.current.rotation.z = t * 2;
    const sel = e.selecionado === id || e.sobre === id;
    anel.current.visible = sel;
    anel.current.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
  });
  const sobre = (ev: ThreeEvent<PointerEvent>) => {
    ev.stopPropagation();
    ponte.sobre(id);
    document.body.style.cursor = "pointer";
  };
  const sai = () => {
    if (ponte.get().sobre === id) ponte.sobre(null);
    document.body.style.cursor = "";
  };
  return (
    <group position={[x, 0, z]}>
      {/* mesa, monitor e cadeira */}
      <mesh position={[0, 0.17, -0.11]}>
        <boxGeometry args={[0.36, 0.018, 0.2]} />
        <meshStandardMaterial color="#2a1d12" roughness={0.5} metalness={0.15} />
      </mesh>
      <mesh position={[0, 0.085, -0.2]}>
        <boxGeometry args={[0.34, 0.17, 0.012]} />
        <meshStandardMaterial color="#141416" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.21, -0.17]}>
        <boxGeometry args={[0.014, 0.05, 0.014]} />
        <meshStandardMaterial color="#222" metalness={0.8} roughness={0.3} />
      </mesh>
      <group position={[0, 0.29, -0.17]}>
        <mesh>
          <boxGeometry args={[0.21, 0.125, 0.008]} />
          <meshStandardMaterial ref={tela} color="#030303" emissive={cor} emissiveIntensity={0.2} roughness={0.3} />
        </mesh>
        <mesh ref={linha} position={[0, 0, 0.0045]}>
          <boxGeometry args={[0.17, 0.005, 0.001]} />
          <meshBasicMaterial color="#fff6e0" toneMapped={false} />
        </mesh>
      </group>
      <mesh position={[0, 0.11, 0.07]}>
        <boxGeometry args={[0.12, 0.02, 0.12]} />
        <meshStandardMaterial color="#101012" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.2, 0.13]}>
        <boxGeometry args={[0.13, 0.16, 0.015]} />
        <meshStandardMaterial color="#101012" roughness={0.6} />
      </mesh>
      {/* pessoa */}
      <group ref={corpo} position={[0, 0, 0.06]}>
        <mesh position={[0, 0.2, 0]}>
          <capsuleGeometry args={[0.045, 0.08, 4, 12]} />
          <meshStandardMaterial color={look.roupa} roughness={0.65} />
        </mesh>
        <mesh position={[0.028, 0.245, 0.04]}>
          <sphereGeometry args={[0.008, 8, 8]} />
          <meshBasicMaterial color={cor} toneMapped={false} />
        </mesh>
        <group ref={cabeca} position={[0, PESCOCO, 0]}>
          <mesh>
            <sphereGeometry args={[0.036, 16, 16]} />
            <meshStandardMaterial color={look.pele} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.012, 0.006]} scale={[1.05, 0.75, 1.05]}>
            <sphereGeometry args={[0.037, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={look.cabelo} roughness={0.9} />
          </mesh>
        </group>
        <group ref={bracos}>
          {[-0.058, 0.058].map((bx) => (
            <group key={bx} position={[bx, 0.25, 0]}>
              <mesh position={[0, -0.05, 0]}>
                <boxGeometry args={[0.022, 0.1, 0.022]} />
                <meshStandardMaterial color={look.roupa} roughness={0.65} />
              </mesh>
            </group>
          ))}
        </group>
        <mesh ref={halo} position={[0, 0.375, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.05, 0.004, 6, 32]} />
          <meshBasicMaterial color={GOLD} toneMapped={false} />
        </mesh>
      </group>
      <mesh ref={anel} position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.16, 0.175, 40]} />
        <meshBasicMaterial color={GOLD} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {/* área de toque */}
      <mesh
        position={[0, 0.2, 0]}
        onPointerOver={sobre}
        onPointerOut={sai}
        onClick={(ev) => {
          ev.stopPropagation();
          ponte.selecionar(id);
        }}
      >
        <boxGeometry args={[0.36, 0.42, 0.42]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}

function lugares(n: number): [number, number][] {
  if (n === 1) return [[0, 0.1]];
  const cols = n <= 4 ? n : Math.ceil(n / 2);
  const rows = n <= 4 ? 1 : 2;
  const cw = (W - 0.3) / cols;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    return [-W / 2 + 0.15 + cw * (c + 0.5), rows === 1 ? 0.12 : r === 0 ? -0.22 : 0.4];
  });
}

/** Filete de ouro na borda do andar: acende mais no andar do agente selecionado. */
function Borda({ area, y }: { area: string; y: number }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null!);
  const ids = useMemo(() => agentesDoAndar(area), [area]);
  useFrame(() => {
    const e = ponte.get();
    const ativo = (e.selecionado && ids.includes(e.selecionado)) || (e.sobre && ids.includes(e.sobre));
    mat.current.opacity = ativo ? 1 : 0.45;
  });
  return (
    <mesh position={[0, y + 0.028, D / 2]}>
      <boxGeometry args={[W, 0.012, 0.012]} />
      <meshBasicMaterial ref={mat} color={GOLD} transparent toneMapped={false} />
    </mesh>
  );
}

function Andar({ i, area }: { i: number; area: string }) {
  const y = BASE + i * ALT;
  const ids = useMemo(() => agentesDoAndar(area), [area]);
  const pos = useMemo(() => lugares(ids.length), [ids.length]);
  const cor = COR_AREA[area] ?? GOLD;
  return (
    <group>
      <mesh position={[0, y, 0]}>
        <boxGeometry args={[W, 0.05, D]} />
        <meshPhysicalMaterial color="#18171a" roughness={0.35} metalness={0.6} clearcoat={0.6} />
      </mesh>
      <Borda area={area} y={y} />
      {/* parede do fundo com um painel de dados aceso */}
      <mesh position={[0, y + ALT / 2, -D / 2]}>
        <planeGeometry args={[W, ALT - 0.05]} />
        <meshStandardMaterial color="#0c0b0d" roughness={0.8} emissive="#1d150b" emissiveIntensity={0.6} />
      </mesh>
      <mesh position={[W / 2 - 0.42, y + ALT * 0.55, -D / 2 + 0.005]}>
        <planeGeometry args={[0.6, 0.2]} />
        <meshBasicMaterial color={cor} transparent opacity={0.16} toneMapped={false} />
      </mesh>
      {/* luz de teto */}
      {[-0.35, 0.35].map((z) => (
        <mesh key={z} position={[0, y + ALT - 0.035, z]}>
          <boxGeometry args={[W * 0.78, 0.01, 0.025]} />
          <meshBasicMaterial color="#fff1d6" toneMapped={false} />
        </mesh>
      ))}
      {/* vidros laterais */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[(sx * W) / 2, y + ALT / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[D, ALT - 0.05]} />
          <meshPhysicalMaterial color="#9a9890" transparent opacity={0.14} roughness={0.08} metalness={0.3} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      <group position={[0, y + 0.025, 0]}>
        {ids.map((id, k) => (
          <Agente key={id} id={id} x={pos[k][0]} z={pos[k][1]} cor={cor} seed={i * 10 + k} />
        ))}
        {area === "Núcleo" && (
          <mesh position={[0.62, 0.12, 0.1]}>
            <cylinderGeometry args={[0.16, 0.16, 0.24, 32]} />
            <meshPhysicalMaterial color="#fff2d0" transparent opacity={0.18} emissive="#e6bb5a" emissiveIntensity={0.6} />
          </mesh>
        )}
      </group>
    </group>
  );
}

function Elevador() {
  const car = useRef<THREE.Mesh>(null!);
  useFrame((st) => {
    const k = (Math.sin(st.clock.elapsedTime * 0.35) + 1) / 2;
    const e = k * k * (3 - 2 * k);
    car.current.position.y = BASE + 0.12 + e * (TOPO - BASE - 0.4);
  });
  const x = W / 2 + 0.14;
  return (
    <group position={[x, 0, 0.35]}>
      <mesh position={[0, (BASE + TOPO) / 2, 0]}>
        <cylinderGeometry args={[0.1, 0.1, TOPO - BASE, 24, 1, true]} />
        <meshPhysicalMaterial color="#9a9890" transparent opacity={0.12} roughness={0.05} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh ref={car}>
        <cylinderGeometry args={[0.085, 0.085, 0.2, 20]} />
        <meshStandardMaterial color="#1a1410" emissive="#ffcf8a" emissiveIntensity={0.9} />
      </mesh>
    </group>
  );
}

function Coroa() {
  const halo = useRef<THREE.Group>(null!);
  const farol = useRef<THREE.MeshBasicMaterial>(null!);
  useFrame((st, dt) => {
    halo.current.rotation.y += dt * 0.15;
    farol.current.opacity = Math.sin(st.clock.elapsedTime * 2.4) > 0.6 ? 1 : 0.08;
  });
  return (
    <group position={[0, TOPO, 0]}>
      <mesh>
        <boxGeometry args={[W, 0.06, D]} />
        <meshPhysicalMaterial color="#18171a" roughness={0.35} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.3, -0.1]}>
        <boxGeometry args={[W * 0.66, 0.54, D * 0.7]} />
        <meshPhysicalMaterial color="#0d0d10" roughness={0.12} metalness={0.85} clearcoat={1} envMapIntensity={1.6} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[(sx * W * 0.66) / 2, 0.3, -0.1 + (D * 0.7) / 2]}>
          <boxGeometry args={[0.03, 0.54, 0.03]} />
          <meshBasicMaterial color={GOLD} toneMapped={false} />
        </mesh>
      ))}
      <group ref={halo} position={[0, 0.3, -0.1]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.18, 0.012, 10, 140]} />
          <meshBasicMaterial color={GOLD} toneMapped={false} />
        </mesh>
      </group>
      {/* plataforma de pouso em balanço */}
      <group position={[-W / 2 - 0.25, 0.12, 0.25]}>
        <mesh>
          <cylinderGeometry args={[0.5, 0.5, 0.035, 48]} />
          <meshPhysicalMaterial color="#141317" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.019, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.42, 0.44, 48]} />
          <meshBasicMaterial color={GOLD} toneMapped={false} />
        </mesh>
      </group>
      {/* agulha com farol */}
      <mesh position={[0.25, 1.15, -0.2]}>
        <cylinderGeometry args={[0.006, 0.03, 1.3, 10]} />
        <meshStandardMaterial color="#cfc6b2" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0.25, 1.82, -0.2]}>
        <sphereGeometry args={[0.025, 10, 10]} />
        <meshBasicMaterial ref={farol} color="#ff2a1a" transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

function Torre() {
  const alturaAletas = TOPO + 0.6 - (CHAO + 0.45);
  return (
    <group>
      <mesh position={[0, CHAO + 0.24, 0]}>
        <boxGeometry args={[W + 0.6, 0.44, D + 0.7]} />
        <meshPhysicalMaterial color="#121115" roughness={0.4} metalness={0.5} clearcoat={0.5} />
      </mesh>
      <mesh position={[0, CHAO + 0.465, (D + 0.7) / 2]}>
        <boxGeometry args={[W + 0.6, 0.012, 0.012]} />
        <meshBasicMaterial color={GOLD} toneMapped={false} />
      </mesh>
      {ANDARES.map((a, i) => (
        <Andar key={a.area} i={i} area={a.area} />
      ))}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (W / 2 + 0.02), CHAO + 0.45 + alturaAletas / 2, sz * (D / 2 + 0.02)]}>
            <boxGeometry args={[0.035, alturaAletas, 0.035]} />
            <meshStandardMaterial color={GOLD} metalness={0.95} roughness={0.25} emissive={GOLD} emissiveIntensity={0.25} />
          </mesh>
        )),
      )}
      <Elevador />
      <Coroa />
    </group>
  );
}

export default function Imperio() {
  useEffect(() => () => {
    document.body.style.cursor = "";
    ponte.sobre(null);
  }, []);
  return (
    <group>
      <Ruas />
      <Predios />
      <Transito />
      <Torre />
      <pointLight position={[0, TOPO + 1, 3]} intensity={18} distance={9} color="#ffe2b0" />
    </group>
  );
}

export const AGENTES_TOTAL = Object.keys(AGENTS).length;

/** Horizonte noturno ao fundo das outras cenas: prédios distantes com janelas quentes, sumindo na névoa. */
export function Horizonte() {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const lista = useMemo(() => {
    const r = rng(29);
    return Array.from({ length: 150 }, () => {
      const a = r() * Math.PI * 2;
      const raio = 15 + r() * 8;
      return { x: Math.cos(a) * raio, z: Math.sin(a) * raio, w: 0.8 + r() * 1.3, d: 0.8 + r() * 1.3, h: 1 + Math.pow(r(), 1.8) * 6.5 };
    });
  }, []);
  const mat = useMemo(() => {
    const lado = new THREE.MeshStandardMaterial({ color: "#09090b", roughness: 0.6, metalness: 0.4, emissive: "#ffd7a0", emissiveMap: texJanelas(77, 3), emissiveIntensity: 0.5 });
    const teto = new THREE.MeshStandardMaterial({ color: "#0d0d10", roughness: 0.9 });
    return [lado, lado, teto, teto, lado, lado];
  }, []);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  useEffect(() => {
    const m = new THREE.Object3D();
    lista.forEach((p, i) => {
      m.position.set(p.x, CHAO, p.z);
      m.scale.set(p.w, p.h, p.d);
      m.lookAt(0, CHAO, 0);
      m.updateMatrix();
      ref.current.setMatrixAt(i, m.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [lista]);
  useEffect(() => () => { (mat[0] as THREE.MeshStandardMaterial).emissiveMap?.dispose(); mat[0].dispose(); mat[2].dispose(); }, [mat]);
  return <instancedMesh ref={ref} args={[geo, mat, lista.length]} />;
}
