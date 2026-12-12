"use client";

import { useEffect, useMemo } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { SALA_L, SALA_P, posicoesMesas, posicoesSalas, type EstadoEstacao, type Sala } from "@/lib/escritorio";

/**
 * Cena 3D do escritório: uma sala por área, uma mesa por agente. Geometria simples (caixas), sem texturas nem
 * arquivos externos. Renderiza sob demanda (frameloop "demand"): só desenha ao mexer na câmera ou mudar o estado.
 */
const COR: Record<EstadoEstacao, string> = { trabalhando: "#e6bb5a", entregou: "#f4f0e8", falhou: "#b5475a", livre: "#8a8478" };

function Redesenhar({ dep }: { dep: unknown }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [dep, invalidate]);
  return null;
}

/** Afasta a câmera até a planta inteira caber, também em telas estreitas. */
function Enquadrar() {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    const d = Math.max(30, 40 / (size.width / size.height));
    camera.position.set(0, d * 0.76, d * 0.66);
    camera.lookAt(0, 0, 0);
    invalidate();
  }, [camera, size.width, size.height, invalidate]);
  return null;
}

function Mesa({ x, z, estado, nome, ativa, onPick, onOver }: { x: number; z: number; estado: EstadoEstacao; nome: string; ativa: boolean; onPick: () => void; onOver: (v: boolean) => void }) {
  const cor = COR[estado];
  return (
    <group position={[x, 0, z]} onClick={(e) => (e.stopPropagation(), onPick())} onPointerOver={(e) => (e.stopPropagation(), onOver(true))} onPointerOut={() => onOver(false)}>
      <mesh position={[0, 0.38, 0]}>
        <boxGeometry args={[1.5, 0.08, 0.8]} />
        <meshStandardMaterial color="#34343c" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.72, -0.25]}>
        <boxGeometry args={[0.7, 0.42, 0.05]} />
        <meshStandardMaterial color="#0b0b0d" emissive={cor} emissiveIntensity={estado === "livre" ? 0.05 : 0.55} />
      </mesh>
      <mesh position={[0, 0.2, 0.7]}>
        <sphereGeometry args={[0.22, 12, 10]} />
        <meshStandardMaterial color={cor} roughness={0.6} />
      </mesh>
      {ativa && (
        <>
          <mesh position={[0, 0.02, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.0, 1.08, 40]} />
            <meshBasicMaterial color="#e6bb5a" />
          </mesh>
          <Html position={[0, 1.3, 0]} center distanceFactor={9} style={{ pointerEvents: "none" }}>
            <span style={{ font: "500 13px Jost, sans-serif", color: "#f4f0e8", background: "#050506e6", border: "1px solid #e6bb5a66", padding: "2px 8px", whiteSpace: "nowrap" }}>{nome}</span>
          </Html>
        </>
      )}
    </group>
  );
}

export type Props = { salas: Sala[]; selecionado: string | null; sobre: string | null; onSelect: (id: string) => void; onSobre: (id: string | null) => void };

export default function EscritorioCena({ salas, selecionado, sobre, onSelect, onSobre }: Props) {
  const origens = useMemo(() => posicoesSalas(salas.length), [salas.length]);
  const dep = useMemo(() => JSON.stringify([salas.map((s) => s.estacoes.map((e) => e.estado)), selecionado, sobre]), [salas, selecionado, sobre]);
  return (
    <Canvas frameloop="demand" dpr={[1, 1.5]} gl={{ antialias: false, powerPreference: "low-power" }} camera={{ position: [0, 24, 22], fov: 40 }} aria-hidden="true">
      <color attach="background" args={["#070708"]} />
      <ambientLight intensity={1.2} />
      <directionalLight position={[8, 14, 6]} intensity={1.1} />
      <Redesenhar dep={dep} />
      <Enquadrar />
      {salas.map((sala, i) => {
        const o = origens[i];
        const mesas = posicoesMesas(sala.estacoes.length);
        return (
          <group key={sala.area} position={[o.x, 0, o.z]}>
            <mesh position={[0, -0.05, 0]}>
              <boxGeometry args={[SALA_L, 0.1, SALA_P]} />
              <meshStandardMaterial color="#26262e" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0, -SALA_P / 2]}>
              <boxGeometry args={[SALA_L, 0.12, 0.08]} />
              <meshBasicMaterial color="#e6bb5a" />
            </mesh>
            <Html position={[-SALA_L / 2 + 0.2, 0.05, SALA_P / 2 - 0.3]} style={{ pointerEvents: "none" }}>
              <span style={{ font: "500 12px Jost, sans-serif", letterSpacing: "0.14em", textTransform: "uppercase", color: "#d9c28c", whiteSpace: "nowrap" }}>{sala.nome}</span>
            </Html>
            {sala.estacoes.map((e, k) => (
              <Mesa key={e.id} x={mesas[k].x} z={mesas[k].z} estado={e.estado} nome={e.nome} ativa={selecionado === e.id || sobre === e.id} onPick={() => onSelect(e.id)} onOver={(v) => onSobre(v ? e.id : null)} />
            ))}
          </group>
        );
      })}
      <OrbitControls enablePan={false} minDistance={12} maxDistance={80} maxPolarAngle={Math.PI / 2.3} />
    </Canvas>
  );
}
