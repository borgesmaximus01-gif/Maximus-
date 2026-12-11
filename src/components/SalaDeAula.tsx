"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { assinarPalco, lerPalco, quebrarLinhas, PALCO_VAZIO } from "@/lib/aulaPalco";

/** Sala de aula 3D: quadro-negro que mostra a aula, professor que fala e gesticula, carteiras, estante, janela e luz quente. */

const W = 1280;
const H = 600;

function desenharQuadro(c: HTMLCanvasElement, titulo: string, linhas: string[], rodape: string) {
  const g = c.getContext("2d");
  if (!g) return;
  const fundo = g.createLinearGradient(0, 0, W, H);
  fundo.addColorStop(0, "#1d3a2f");
  fundo.addColorStop(1, "#16302a");
  g.fillStyle = fundo;
  g.fillRect(0, 0, W, H);
  // marcas de giz apagado
  g.globalAlpha = 0.05;
  g.fillStyle = "#fff";
  for (let i = 0; i < 9; i++) g.fillRect(40 + ((i * 197) % 1100), 30 + ((i * 83) % 500), 220 + ((i * 61) % 200), 26);
  g.globalAlpha = 1;
  const FONTE = '"Segoe Print","Bradley Hand","Comic Sans MS","Chalkboard SE",cursive';
  g.textBaseline = "top";
  // título
  g.fillStyle = "#f2d98a";
  let tam = 62;
  g.font = `700 ${tam}px ${FONTE}`;
  while (tam > 34 && g.measureText(titulo).width > W - 120) {
    tam -= 4;
    g.font = `700 ${tam}px ${FONTE}`;
  }
  const tl = quebrarLinhas(titulo, W - 120, (s) => g.measureText(s).width).slice(0, 2);
  tl.forEach((l, i) => g.fillText(l, 60, 36 + i * (tam + 6)));
  const topo = 36 + tl.length * (tam + 6) + 14;
  g.strokeStyle = "rgba(242,217,138,.55)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(60, topo);
  g.lineTo(W - 60, topo);
  g.stroke();
  // pontos: reduz a fonte até caber
  let f = 44;
  let corpo: { l: string; novo: boolean }[] = [];
  const disp = H - topo - 70;
  for (; f >= 24; f -= 2) {
    g.font = `500 ${f}px ${FONTE}`;
    corpo = linhas.flatMap((p) => quebrarLinhas(p, W - 200, (s) => g.measureText(s).width).map((l, i) => ({ l, novo: i === 0 })));
    if (corpo.length * (f + 12) <= disp) break;
  }
  g.fillStyle = "#eef3ea";
  corpo.forEach((x, i) => {
    const y = topo + 22 + i * (f + 12);
    if (x.novo) {
      g.fillStyle = "#f2d98a";
      g.fillText("•", 66, y);
      g.fillStyle = "#eef3ea";
    }
    g.fillText(x.l, 110, y);
  });
  if (rodape) {
    g.font = `500 26px ${FONTE}`;
    g.fillStyle = "rgba(238,243,234,.6)";
    g.fillText(rodape, 60, H - 44);
  }
}

function Quadro() {
  const p = useSyncExternalStore(assinarPalco, lerPalco, () => PALCO_VAZIO);
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);
  useEffect(() => {
    desenharQuadro(tex.image as HTMLCanvasElement, p.titulo, p.linhas, p.total ? `passo ${p.passo + 1} de ${p.total}` : "");
    tex.needsUpdate = true;
  }, [tex, p]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={[0.3, 0.95, -2.9]}>
      <mesh position={[0, 0, -0.06]} castShadow>
        <boxGeometry args={[5.5, 2.7, 0.1]} />
        <meshStandardMaterial color="#6b4a2b" roughness={0.6} />
      </mesh>
      <mesh>
        <planeGeometry args={[5.2, 2.43]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0, -1.4, 0.08]}>
        <boxGeometry args={[5.5, 0.07, 0.2]} />
        <meshStandardMaterial color="#6b4a2b" roughness={0.6} />
      </mesh>
      {[-1.9, -1.55, -1.25].map((x, i) => (
        <mesh key={i} position={[x + 2.4, -1.34, 0.14]} rotation={[0, 0.3 * i, Math.PI / 2]}>
          <cylinderGeometry args={[0.018, 0.018, 0.12 + i * 0.02, 8]} />
          <meshStandardMaterial color={i === 1 ? "#f2d98a" : "#f3f3ee"} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

const PELE = "#e3b48c";
const BLAZER = "#243b6b";

function Professor() {
  const p = useSyncExternalStore(assinarPalco, lerPalco, () => PALCO_VAZIO);
  const falando = useRef(false);
  falando.current = p.falando;
  const raiz = useRef<THREE.Group>(null!);
  const cabeca = useRef<THREE.Group>(null!);
  const boca = useRef<THREE.Mesh>(null!);
  const palpebras = useRef<THREE.Group>(null!);
  const bracoD = useRef<THREE.Group>(null!);
  const bracoE = useRef<THREE.Group>(null!);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const f = falando.current;
    raiz.current.position.y = -1.4 + Math.sin(t * 1.6) * 0.012;
    raiz.current.rotation.y = 0.55 + Math.sin(t * 0.5) * 0.05;
    cabeca.current.rotation.y = Math.sin(t * 0.9) * (f ? 0.28 : 0.1) - 0.2;
    cabeca.current.rotation.x = f ? Math.sin(t * 3.1) * 0.05 : 0;
    boca.current.scale.y = f ? 0.4 + Math.abs(Math.sin(t * 13)) * 1.4 : 0.35;
    const pisca = (t % 4.2) > 4.05;
    palpebras.current.scale.y = pisca ? 1 : 0.02;
    // braço direito aponta para o quadro e balança enquanto fala; o esquerdo gesticula
    bracoD.current.rotation.z = f ? 1.55 + Math.sin(t * 2.4) * 0.1 : 0.25;
    bracoD.current.rotation.x = f ? -0.25 : 0;
    bracoE.current.rotation.z = -(f ? 0.55 + Math.abs(Math.sin(t * 2.1)) * 0.45 : 0.2);
    bracoE.current.rotation.x = f ? Math.sin(t * 2.7) * 0.25 : 0;
  });
  return (
    <group ref={raiz} position={[-3.15, -1.4, -1.9]} scale={1.18}>
      {/* pernas e sapatos */}
      {[-0.1, 0.1].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.42, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.62, 6, 12]} />
            <meshStandardMaterial color="#1c1f2b" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.04, 0.05]}>
            <boxGeometry args={[0.14, 0.08, 0.28]} />
            <meshStandardMaterial color="#14110e" roughness={0.5} />
          </mesh>
        </group>
      ))}
      {/* tronco: blazer, camisa e gravata */}
      <mesh position={[0, 1.08, 0]} castShadow>
        <capsuleGeometry args={[0.2, 0.45, 8, 16]} />
        <meshStandardMaterial color={BLAZER} roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.2, 0.18]}>
        <boxGeometry args={[0.12, 0.3, 0.02]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.15, 0.2]}>
        <boxGeometry args={[0.045, 0.26, 0.015]} />
        <meshStandardMaterial color="#6e1f2c" roughness={0.6} />
      </mesh>
      {/* braços */}
      <group ref={bracoD} position={[0.24, 1.3, 0]}>
        <mesh position={[0, -0.22, 0]} castShadow>
          <capsuleGeometry args={[0.058, 0.36, 6, 10]} />
          <meshStandardMaterial color={BLAZER} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.5, 0]}>
          <sphereGeometry args={[0.062, 12, 12]} />
          <meshStandardMaterial color={PELE} roughness={0.6} />
        </mesh>
        {/* ponteiro */}
        <mesh position={[0, -0.88, 0]} rotation={[0, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.7, 8]} />
          <meshStandardMaterial color="#c9a45a" metalness={0.5} roughness={0.35} />
        </mesh>
      </group>
      <group ref={bracoE} position={[-0.24, 1.3, 0]}>
        <mesh position={[0, -0.22, 0]} castShadow>
          <capsuleGeometry args={[0.058, 0.36, 6, 10]} />
          <meshStandardMaterial color={BLAZER} roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.5, 0]}>
          <sphereGeometry args={[0.062, 12, 12]} />
          <meshStandardMaterial color={PELE} roughness={0.6} />
        </mesh>
      </group>
      {/* pescoço e cabeça */}
      <mesh position={[0, 1.48, 0]}>
        <cylinderGeometry args={[0.06, 0.07, 0.1, 12]} />
        <meshStandardMaterial color={PELE} roughness={0.6} />
      </mesh>
      <group ref={cabeca} position={[0, 1.66, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.16, 24, 24]} />
          <meshStandardMaterial color={PELE} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.04, -0.015]} scale={[1.04, 0.95, 1.04]}>
          <sphereGeometry args={[0.16, 24, 24, 0, Math.PI * 2, 0, Math.PI * 0.46]} />
          <meshStandardMaterial color="#2a2018" roughness={0.9} />
        </mesh>
        {[-0.06, 0.06].map((x) => (
          <group key={x} position={[x, 0.025, 0.145]}>
            <mesh>
              <sphereGeometry args={[0.018, 10, 10]} />
              <meshStandardMaterial color="#111" roughness={0.3} />
            </mesh>
            <mesh>
              <torusGeometry args={[0.04, 0.005, 8, 24]} />
              <meshStandardMaterial color="#c9a45a" metalness={0.8} roughness={0.3} />
            </mesh>
          </group>
        ))}
        <group ref={palpebras} position={[0, 0.025, 0.152]}>
          <mesh position={[-0.06, 0, 0]}>
            <boxGeometry args={[0.05, 0.05, 0.004]} />
            <meshStandardMaterial color={PELE} />
          </mesh>
          <mesh position={[0.06, 0, 0]}>
            <boxGeometry args={[0.05, 0.05, 0.004]} />
            <meshStandardMaterial color={PELE} />
          </mesh>
        </group>
        <mesh position={[0, -0.01, 0.16]}>
          <coneGeometry args={[0.02, 0.05, 8]} />
          <meshStandardMaterial color={PELE} roughness={0.6} />
        </mesh>
        <mesh ref={boca} position={[0, -0.075, 0.147]}>
          <boxGeometry args={[0.06, 0.022, 0.012]} />
          <meshStandardMaterial color="#4a1a1a" roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

function Carteira({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, -1.4, z]}>
      <mesh position={[0, 0.62, 0]} castShadow>
        <boxGeometry args={[0.8, 0.05, 0.55]} />
        <meshStandardMaterial color="#a77945" roughness={0.6} />
      </mesh>
      {[[-0.35, -0.22], [0.35, -0.22], [-0.35, 0.22], [0.35, 0.22]].map(([a, b], i) => (
        <mesh key={i} position={[a, 0.3, b]}>
          <boxGeometry args={[0.04, 0.6, 0.04]} />
          <meshStandardMaterial color="#3a342d" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 0.4, 0.5]}>
        <boxGeometry args={[0.42, 0.04, 0.4]} />
        <meshStandardMaterial color="#8a5f34" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.7, 0.72]}>
        <boxGeometry args={[0.42, 0.34, 0.04]} />
        <meshStandardMaterial color="#8a5f34" roughness={0.7} />
      </mesh>
      <mesh position={[0.15, 0.66, 0.05]} rotation={[0, 0.2, 0]}>
        <boxGeometry args={[0.22, 0.03, 0.3]} />
        <meshStandardMaterial color="#8c2f3a" roughness={0.7} />
      </mesh>
    </group>
  );
}

function Estante() {
  const cores = ["#8c2f3a", "#243b6b", "#c9a45a", "#3d6b4f", "#6b4a2b", "#b9b2a0"];
  return (
    <group position={[-4.3, -1.4, -2.6]}>
      <mesh position={[0, 1.2, 0]} castShadow>
        <boxGeometry args={[0.9, 2.4, 0.38]} />
        <meshStandardMaterial color="#5a3d22" roughness={0.65} />
      </mesh>
      {[0.35, 0.95, 1.55, 2.1].map((y, r) => (
        <group key={y}>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} position={[-0.34 + i * 0.085, y + 0.14, 0.05]}>
              <boxGeometry args={[0.06, 0.22 + ((i * 7 + r * 3) % 5) * 0.025, 0.24]} />
              <meshStandardMaterial color={cores[(i + r * 2) % cores.length]} roughness={0.8} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Janela() {
  return (
    <group position={[4.2, 0.9, -2.95]}>
      <mesh>
        <boxGeometry args={[1.5, 1.9, 0.08]} />
        <meshStandardMaterial color="#e8e1cf" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.05]}>
        <planeGeometry args={[1.3, 1.7]} />
        <meshBasicMaterial color="#bfe0f5" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.07]}>
        <boxGeometry args={[0.04, 1.7, 0.02]} />
        <meshStandardMaterial color="#e8e1cf" />
      </mesh>
      <mesh position={[0, 0, 0.07]}>
        <boxGeometry args={[1.3, 0.04, 0.02]} />
        <meshStandardMaterial color="#e8e1cf" />
      </mesh>
    </group>
  );
}

function Relogio() {
  const ponteiro = useRef<THREE.Mesh>(null!);
  useFrame((st) => {
    ponteiro.current.rotation.z = -st.clock.elapsedTime * 0.1047;
  });
  return (
    <group position={[-1.3, 2.7, -2.92]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.05, 32]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.5} />
      </mesh>
      <mesh ref={ponteiro} position={[0, 0, 0.04]}>
        <boxGeometry args={[0.012, 0.18, 0.008]} />
        <meshStandardMaterial color="#222" />
      </mesh>
    </group>
  );
}

function Mesa() {
  return (
    <group position={[3.0, -1.4, -1.5]}>
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[1.6, 0.07, 0.8]} />
        <meshStandardMaterial color="#6b4a2b" roughness={0.55} />
      </mesh>
      {[[-0.72, -0.34], [0.72, -0.34], [-0.72, 0.34], [0.72, 0.34]].map(([a, b], i) => (
        <mesh key={i} position={[a, 0.35, b]}>
          <boxGeometry args={[0.07, 0.7, 0.07]} />
          <meshStandardMaterial color="#4c3420" roughness={0.7} />
        </mesh>
      ))}
      {/* globo */}
      <mesh position={[-0.45, 0.98, 0]}>
        <sphereGeometry args={[0.2, 24, 24]} />
        <meshStandardMaterial color="#2f6f9f" roughness={0.5} />
      </mesh>
      <mesh position={[-0.45, 0.98, 0]} rotation={[0.4, 0, 0.4]}>
        <torusGeometry args={[0.23, 0.012, 8, 40]} />
        <meshStandardMaterial color="#c9a45a" metalness={0.8} roughness={0.3} />
      </mesh>
      {/* livros e caderno */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0.25, 0.79 + i * 0.05, 0.05]} rotation={[0, i * 0.15, 0]}>
          <boxGeometry args={[0.34, 0.05, 0.24]} />
          <meshStandardMaterial color={["#8c2f3a", "#243b6b", "#3d6b4f"][i]} roughness={0.8} />
        </mesh>
      ))}
      {/* maçã do professor */}
      <mesh position={[0.62, 0.81, 0.15]}>
        <sphereGeometry args={[0.06, 14, 14]} />
        <meshStandardMaterial color="#b3202a" roughness={0.45} />
      </mesh>
    </group>
  );
}

export default function SalaDeAula() {
  const carteiras = useMemo(() => {
    const l: [number, number][] = [];
    for (const z of [0.4, 1.7]) for (const x of [-2.4, -0.8, 0.8, 2.4]) l.push([x, z]);
    return l;
  }, []);
  return (
    <group position={[0, -0.15, 0.2]}>
      {/* piso, parede de fundo e laterais */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.4, 0]} receiveShadow>
        <planeGeometry args={[11, 8]} />
        <meshStandardMaterial color="#8a6a45" roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.1, -3]}>
        <planeGeometry args={[11, 5.2]} />
        <meshStandardMaterial color="#d8ccb2" roughness={0.9} />
      </mesh>
      <mesh position={[0, -1.05, -2.98]}>
        <planeGeometry args={[11, 0.7]} />
        <meshStandardMaterial color="#6f5a43" roughness={0.9} />
      </mesh>
      <mesh position={[-5.5, 1.1, 0.5]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[7, 5.2]} />
        <meshStandardMaterial color="#cdbf9f" roughness={0.9} />
      </mesh>
      <mesh position={[5.5, 1.1, 0.5]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[7, 5.2]} />
        <meshStandardMaterial color="#cdbf9f" roughness={0.9} />
      </mesh>
      {/* tapete e lâmpadas */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.39, 0.4]}>
        <planeGeometry args={[6.2, 3.6]} />
        <meshStandardMaterial color="#5a2230" roughness={0.95} />
      </mesh>
      {[-2.4, 0, 2.4].map((x) => (
        <mesh key={x} position={[x, 3.3, -0.4]}>
          <boxGeometry args={[1.6, 0.06, 0.28]} />
          <meshBasicMaterial color="#fff3d0" toneMapped={false} />
        </mesh>
      ))}
      <pointLight position={[0, 2.8, 0]} intensity={26} color="#ffe9bd" distance={12} />
      <pointLight position={[3, 1.5, -2]} intensity={10} color="#cfe6ff" distance={8} />
      <Quadro />
      <Professor />
      <Mesa />
      <Estante />
      <Janela />
      <Relogio />
      {carteiras.map(([x, z]) => (
        <Carteira key={`${x}-${z}`} x={x} z={z} />
      ))}
    </group>
  );
}
