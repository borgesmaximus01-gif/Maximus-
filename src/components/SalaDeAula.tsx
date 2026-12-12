"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { MeshReflectorMaterial } from "@react-three/drei";
import { assinarPalco, lerPalco, quebrarLinhas, PALCO_VAZIO } from "@/lib/aulaPalco";

/**
 * Sala de aula 3D no estilo do MAXIMUS: um estúdio escuro (obsidiana e ouro) só com a lousa holográfica e o professor.
 * Sem carteiras, janela ou estante: quem assiste é você, de frente para a lousa, e o professor está ao lado dela.
 */

const OURO = "#e6bb5a";
const W = 1600;
const H = 800;
const SANS = '"Jost","Segoe UI","Helvetica Neue",Arial,sans-serif';
const SERIF = '"Cormorant Garamond","Georgia","Times New Roman",serif';

/** Linha que parece fórmula (símbolos matemáticos ou "=" com pouco texto): vai centralizada, em serifa itálica. */
export const pareceFormula = (s: string) => s.length <= 70 && (/[=≈≠≤≥∑∫√∂∆Δπ∞→⇒±×÷^]|\b\w\s?=\s?[\w(]/.test(s)) && s.split(/\s+/).filter((w) => /^\p{L}{4,}$/u.test(w)).length <= 3;

function desenharQuadro(c: HTMLCanvasElement, titulo: string, linhas: string[], rodape: string) {
  const g = c.getContext("2d");
  if (!g) return;
  // vidro obsidiana com leve brilho dourado nos cantos
  const fundo = g.createLinearGradient(0, 0, W, H);
  fundo.addColorStop(0, "#0e0d0b");
  fundo.addColorStop(1, "#070709");
  g.fillStyle = fundo;
  g.fillRect(0, 0, W, H);
  const halo = g.createRadialGradient(W * 0.5, 0, 40, W * 0.5, 0, W * 0.7);
  halo.addColorStop(0, "rgba(230,187,90,.12)");
  halo.addColorStop(1, "rgba(230,187,90,0)");
  g.fillStyle = halo;
  g.fillRect(0, 0, W, H);
  // grade fina, como papel milimetrado holográfico
  g.strokeStyle = "rgba(230,187,90,.05)";
  g.lineWidth = 1;
  for (let x = 0; x <= W; x += 50) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  for (let y = 0; y <= H; y += 50) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }
  g.textBaseline = "top";
  const MX = 84;
  // título
  g.fillStyle = "#f2cf79";
  let tam = 80;
  g.font = `600 ${tam}px ${SERIF}`;
  while (tam > 44 && g.measureText(titulo).width > (W - MX * 2) * 1.85) {
    tam -= 4;
    g.font = `600 ${tam}px ${SERIF}`;
  }
  const tl = quebrarLinhas(titulo, W - MX * 2, (s) => g.measureText(s).width).slice(0, 2);
  tl.forEach((l, i) => g.fillText(l, MX, 56 + i * (tam + 4)));
  const topo = 56 + tl.length * (tam + 4) + 18;
  const lin = g.createLinearGradient(MX, 0, W - MX, 0);
  lin.addColorStop(0, "rgba(230,187,90,.95)");
  lin.addColorStop(1, "rgba(230,187,90,0)");
  g.fillStyle = lin;
  g.fillRect(MX, topo, W - MX * 2, 3);
  // pontos: maior fonte que cabe (mínimo 34 px na textura = legível mesmo com a sala pequena)
  const disp = H - topo - 120;
  let f = 56;
  type L = { l: string; marca: string | null; formula: boolean };
  let corpo: L[] = [];
  for (; f >= 34; f -= 2) {
    g.font = `500 ${f}px ${SANS}`;
    corpo = linhas.flatMap((p, k) => {
      const fm = pareceFormula(p);
      return quebrarLinhas(p, W - MX * 2 - 90, (s) => g.measureText(s).width).map((l, i) => ({ l, marca: i === 0 && !fm ? String(k + 1).padStart(2, "0") : null, formula: fm }));
    });
    if (corpo.length * (f * 1.32 + 14) <= disp) break;
  }
  corpo.forEach((x, i) => {
    const y = topo + 30 + i * (f * 1.32 + 14);
    if (x.formula) {
      g.font = `italic 600 ${Math.round(f * 1.12)}px ${SERIF}`;
      g.fillStyle = "#fff4d6";
      g.textAlign = "center";
      g.fillText(x.l, W / 2, y);
      g.textAlign = "left";
      return;
    }
    g.font = `500 ${f}px ${SANS}`;
    if (x.marca) {
      g.fillStyle = OURO;
      g.font = `600 ${Math.round(f * 0.62)}px ${SANS}`;
      g.fillText(x.marca, MX, y + f * 0.2);
      g.font = `500 ${f}px ${SANS}`;
    }
    g.fillStyle = "#f4f1ea";
    g.fillText(x.l, MX + 90, y);
  });
  if (rodape) {
    g.font = `500 28px ${SANS}`;
    g.fillStyle = "rgba(230,187,90,.8)";
    g.fillText(rodape.toUpperCase(), MX, H - 62);
  }
  // cantos em "mira" dourada
  g.strokeStyle = OURO;
  g.lineWidth = 4;
  const c4 = 34;
  for (const [x, y, dx, dy] of [[16, 16, 1, 1], [W - 16, 16, -1, 1], [16, H - 16, 1, -1], [W - 16, H - 16, -1, -1]] as const) {
    g.beginPath();
    g.moveTo(x, y + dy * c4);
    g.lineTo(x, y);
    g.lineTo(x + dx * c4, y);
    g.stroke();
  }
}

function Lousa() {
  const p = useSyncExternalStore(assinarPalco, lerPalco, () => PALCO_VAZIO);
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => {
    const redesenhar = () => {
      desenharQuadro(tex.image as HTMLCanvasElement, p.titulo, p.linhas, p.total ? `Passo ${p.passo + 1} de ${p.total}` : "");
      tex.needsUpdate = true;
    };
    redesenhar();
    // as fontes do app carregam depois do primeiro desenho: redesenha quando chegarem
    void document.fonts?.ready.then(redesenhar);
  }, [tex, p]);
  useEffect(() => () => tex.dispose(), [tex]);
  const halo = useRef<THREE.Mesh>(null!);
  useFrame((st) => {
    (halo.current.material as THREE.MeshBasicMaterial).opacity = 0.05 + Math.sin(st.clock.elapsedTime * 0.8) * 0.015;
  });
  return (
    <group position={[0.9, 1.05, -2.9]}>
      <mesh ref={halo} position={[0, 0, -0.12]}>
        <planeGeometry args={[6.9, 3.6]} />
        <meshBasicMaterial color={OURO} transparent opacity={0.05} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, -0.05]}>
        <boxGeometry args={[6.5, 3.3, 0.08]} />
        <meshStandardMaterial color="#0a0a0c" metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh>
        <planeGeometry args={[6.4, 3.2]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      {/* moldura fina dourada */}
      {[[0, 1.64, 6.6, 0.03], [0, -1.64, 6.6, 0.03], [-3.29, 0, 0.03, 3.3], [3.29, 0, 0.03, 3.3]].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.0]}>
          <boxGeometry args={[w, h, 0.07]} />
          <meshStandardMaterial color={OURO} metalness={1} roughness={0.25} emissive={OURO} emissiveIntensity={0.35} />
        </mesh>
      ))}
    </group>
  );
}

/* ----------------------------------------------------------------- Professor */
const PELE = "#c69774";
const PELE_SOMBRA = "#a8795a";
const TERNO = "#1b2233";
const CABELO = "#8e8b88"; // grisalho: professor titular

function Olho({ x }: { x: number }) {
  return (
    <group position={[x, 0.03, 0.128]}>
      <mesh scale={[1, 0.8, 0.55]}>
        <sphereGeometry args={[0.024, 20, 16]} />
        <meshPhysicalMaterial color="#f3efe8" roughness={0.18} clearcoat={1} />
      </mesh>
      <mesh position={[0, 0, 0.011]} scale={[1, 1, 0.3]}>
        <sphereGeometry args={[0.0135, 16, 12]} />
        <meshPhysicalMaterial color="#4a3320" roughness={0.25} clearcoat={1} />
      </mesh>
      <mesh position={[0, 0, 0.0135]}>
        <sphereGeometry args={[0.0065, 10, 8]} />
        <meshBasicMaterial color="#050505" />
      </mesh>
      <mesh position={[0.004, 0.004, 0.0165]}>
        <sphereGeometry args={[0.0022, 6, 6]} />
        <meshBasicMaterial color="#fff" toneMapped={false} />
      </mesh>
    </group>
  );
}

function Mao({ lado }: { lado: 1 | -1 }) {
  return (
    <group>
      <mesh position={[0, -0.045, 0]} scale={[1, 1, 0.55]}>
        <boxGeometry args={[0.07, 0.085, 0.07]} />
        <meshStandardMaterial color={PELE} roughness={0.6} />
      </mesh>
      {[-0.026, -0.009, 0.009, 0.026].map((x, i) => (
        <mesh key={x} position={[x, -0.125 - (i === 1 || i === 2 ? 0.006 : 0), 0]}>
          <capsuleGeometry args={[0.0085, 0.05, 4, 8]} />
          <meshStandardMaterial color={PELE} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0.045 * lado, -0.07, 0.01]} rotation={[0, 0, 0.6 * lado]}>
        <capsuleGeometry args={[0.0095, 0.04, 4, 8]} />
        <meshStandardMaterial color={PELE} roughness={0.6} />
      </mesh>
    </group>
  );
}

function Professor() {
  const p = useSyncExternalStore(assinarPalco, lerPalco, () => PALCO_VAZIO);
  const falando = useRef(false);
  falando.current = p.falando;
  const raiz = useRef<THREE.Group>(null!);
  const tronco = useRef<THREE.Group>(null!);
  const cabeca = useRef<THREE.Group>(null!);
  const mandibula = useRef<THREE.Group>(null!);
  const labioSup = useRef<THREE.Mesh>(null!);
  const palpebras = useRef<THREE.Group>(null!);
  const sobrancelhas = useRef<THREE.Group>(null!);
  const ombroD = useRef<THREE.Group>(null!);
  const ombroE = useRef<THREE.Group>(null!);
  const antebracoD = useRef<THREE.Group>(null!);
  const antebracoE = useRef<THREE.Group>(null!);
  const energia = useRef(0);
  useFrame((st, dt) => {
    const t = st.clock.elapsedTime;
    const f = falando.current;
    energia.current += ((f ? 1 : 0) - energia.current) * Math.min(1, dt * 5);
    const e = energia.current;
    raiz.current.position.y = Math.sin(t * 1.4) * 0.006;
    tronco.current.rotation.z = Math.sin(t * 0.7) * 0.012;
    tronco.current.rotation.y = 0.35 + Math.sin(t * 0.45) * 0.04;
    // olha ora para o quadro, ora para você
    const paraVoce = Math.sin(t * 0.35) > -0.2 ? 1 : 0;
    cabeca.current.rotation.y = THREE.MathUtils.lerp(cabeca.current.rotation.y, (paraVoce ? 0.2 : -0.45) + Math.sin(t * 0.9) * 0.05 * (1 + e), 0.04);
    cabeca.current.rotation.x = Math.sin(t * 2.3) * 0.025 * e + 0.02;
    // fala: abertura da mandíbula com ritmo de sílabas, sem repetir padrão óbvio
    const sil = Math.abs(Math.sin(t * 9.5)) * (0.55 + 0.45 * Math.sin(t * 2.7 + 1));
    const abre = e * (0.012 + sil * 0.03);
    mandibula.current.position.y = -0.082 - abre;
    labioSup.current.position.y = -0.071 + abre * 0.15;
    // pisca e sobrancelhas expressivas ao falar
    palpebras.current.scale.y = (t % 4.3) > 4.18 ? 1 : 0.02;
    sobrancelhas.current.position.y = 0.062 + e * Math.max(0, Math.sin(t * 1.9)) * 0.008;
    // braço direito (do professor) aponta a lousa; o esquerdo gesticula
    const apontar = 0.8 + Math.sin(t * 1.3) * 0.08 * e;
    ombroD.current.rotation.z = THREE.MathUtils.lerp(ombroD.current.rotation.z, f ? apontar : 0.16, 0.05);
    ombroD.current.rotation.x = THREE.MathUtils.lerp(ombroD.current.rotation.x, f ? -0.35 : 0, 0.05);
    antebracoD.current.rotation.x = THREE.MathUtils.lerp(antebracoD.current.rotation.x, f ? -0.7 : -0.3, 0.05);
    ombroE.current.rotation.z = THREE.MathUtils.lerp(ombroE.current.rotation.z, -(f ? 0.35 + Math.abs(Math.sin(t * 1.7)) * 0.22 : 0.1), 0.06);
    ombroE.current.rotation.x = Math.sin(t * 1.9) * 0.18 * e - 0.15 * e;
    antebracoE.current.rotation.x = f ? -0.95 - Math.sin(t * 2.2) * 0.2 : -0.35;
  });
  const braco = (lado: 1 | -1, ombro: React.RefObject<THREE.Group>, ante: React.RefObject<THREE.Group>) => (
    <group ref={ombro} position={[0.215 * lado, 1.33, 0]}>
      <mesh>
        <sphereGeometry args={[0.058, 20, 16]} />
        <meshStandardMaterial color={TERNO} roughness={0.75} />
      </mesh>
      <mesh position={[0, -0.14, 0]} castShadow>
        <capsuleGeometry args={[0.055, 0.2, 8, 14]} />
        <meshStandardMaterial color={TERNO} roughness={0.75} />
      </mesh>
      <group ref={ante} position={[0, -0.3, 0]}>
        <mesh position={[0, -0.12, 0]} castShadow>
          <capsuleGeometry args={[0.047, 0.2, 8, 14]} />
          <meshStandardMaterial color={TERNO} roughness={0.75} />
        </mesh>
        {/* punho branco */}
        <mesh position={[0, -0.255, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.025, 14]} />
          <meshStandardMaterial color="#f1eee7" roughness={0.6} />
        </mesh>
        <group position={[0, -0.27, 0]}>
          <Mao lado={lado} />
          {lado === 1 && (
            // ponteiro dourado fino na mão que aponta para a lousa
            <mesh position={[0, -0.12, 0.02]} rotation={[0.9, 0, 0]}>
              <cylinderGeometry args={[0.005, 0.005, 0.7, 8]} />
              <meshStandardMaterial color={OURO} metalness={0.9} roughness={0.25} emissive={OURO} emissiveIntensity={0.25} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
  return (
    <group ref={raiz} position={[-3.35, -1.4, -1.5]} scale={2.1}>
      {/* pernas e sapatos */}
      {[-0.075, 0.075].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.5, 0]} castShadow>
            <cylinderGeometry args={[0.062, 0.05, 0.86, 16]} />
            <meshStandardMaterial color="#161a26" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.045, 0.045]} scale={[1, 0.6, 1.9]}>
            <sphereGeometry args={[0.058, 16, 12]} />
            <meshStandardMaterial color="#0e0b09" roughness={0.3} metalness={0.15} />
          </mesh>
        </group>
      ))}
      <group ref={tronco}>
        {/* paletó: tronco cônico achatado com ombros largos */}
        <mesh position={[0, 1.07, 0]} scale={[1, 1, 0.6]} castShadow>
          <cylinderGeometry args={[0.2, 0.15, 0.62, 28]} />
          <meshStandardMaterial color={TERNO} roughness={0.72} />
        </mesh>
        <mesh position={[0, 1.3, 0]} scale={[1, 1, 0.62]} castShadow>
          <cylinderGeometry args={[0.19, 0.2, 0.12, 28]} />
          <meshStandardMaterial color={TERNO} roughness={0.72} />
        </mesh>
        {/* camisa em V, gravata dourada e lapelas */}
        <mesh position={[0, 1.18, 0.1]} rotation={[0.03, 0, 0]}>
          <boxGeometry args={[0.1, 0.3, 0.02]} />
          <meshStandardMaterial color="#f1eee7" roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.15, 0.114]}>
          <boxGeometry args={[0.036, 0.26, 0.012]} />
          <meshStandardMaterial color="#6d1d2c" roughness={0.45} />
        </mesh>
        {[-1, 1].map((l) => (
          <mesh key={l} position={[0.055 * l, 1.2, 0.108]} rotation={[0, 0, -0.28 * l]}>
            <boxGeometry args={[0.045, 0.3, 0.014]} />
            <meshStandardMaterial color="#141a28" roughness={0.6} />
          </mesh>
        ))}
        {/* pescoço */}
        <mesh position={[0, 1.4, 0]}>
          <cylinderGeometry args={[0.045, 0.052, 0.12, 16]} />
          <meshStandardMaterial color={PELE_SOMBRA} roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.37, 0.004]}>
          <torusGeometry args={[0.058, 0.014, 8, 24]} />
          <meshStandardMaterial color="#f1eee7" roughness={0.7} />
        </mesh>
        {braco(1, ombroD, antebracoD)}
        {braco(-1, ombroE, antebracoE)}
        {/* cabeça */}
        <group ref={cabeca} position={[0, 1.55, 0.005]}>
          {/* crânio e rosto */}
          <mesh scale={[0.86, 1.12, 0.98]} castShadow>
            <sphereGeometry args={[0.125, 36, 28]} />
            <meshPhysicalMaterial color={PELE} roughness={0.5} sheen={0.6} sheenColor="#ffd9bd" sheenRoughness={0.6} emissive="#4a2012" emissiveIntensity={0.28} />
          </mesh>
          {/* maxilar */}
          <mesh position={[0, -0.055, 0.012]} scale={[0.8, 0.78, 0.92]}>
            <sphereGeometry args={[0.115, 28, 20]} />
            <meshPhysicalMaterial color={PELE} roughness={0.5} sheen={0.6} sheenColor="#ffd9bd" emissive="#4a2012" emissiveIntensity={0.28} />
          </mesh>
          {/* cabelo grisalho: calota atrás e nas laterais, testa livre */}
          <mesh position={[0, 0.018, -0.012]} rotation={[-0.35, 0, 0]} scale={[0.9, 1.1, 1.0]}>
            <sphereGeometry args={[0.131, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
            <meshStandardMaterial color={CABELO} roughness={0.9} />
          </mesh>
          {[-1, 1].map((l) => (
            <mesh key={l} position={[0.103 * l, 0.012, -0.012]} scale={[0.4, 1, 0.9]}>
              <sphereGeometry args={[0.052, 14, 12]} />
              <meshStandardMaterial color={CABELO} roughness={0.9} />
            </mesh>
          ))}
          {/* orelhas */}
          {[-1, 1].map((l) => (
            <mesh key={l} position={[0.108 * l, -0.005, 0]} scale={[0.35, 1, 0.6]} rotation={[0, 0, 0.1 * l]}>
              <sphereGeometry args={[0.027, 14, 12]} />
              <meshStandardMaterial color={PELE_SOMBRA} roughness={0.6} />
            </mesh>
          ))}
          {/* sobrancelhas */}
          <group ref={sobrancelhas} position={[0, 0.062, 0.12]}>
            {[-1, 1].map((l) => (
              <mesh key={l} position={[0.04 * l, 0, 0.004]} rotation={[0, 0, -0.15 * l]}>
                <capsuleGeometry args={[0.005, 0.04, 4, 8]} />
                <meshStandardMaterial color="#6f6c69" roughness={0.9} />
              </mesh>
            ))}
          </group>
          <Olho x={-0.04} />
          <Olho x={0.04} />
          <group ref={palpebras} position={[0, 0.03, 0.134]}>
            {[-1, 1].map((l) => (
              <mesh key={l} position={[0.04 * l, 0, 0]} scale={[1, 1, 0.5]}>
                <sphereGeometry args={[0.027, 14, 12]} />
                <meshStandardMaterial color={PELE} roughness={0.6} />
              </mesh>
            ))}
          </group>
          {/* óculos de aro fino dourado */}
          {[-1, 1].map((l) => (
            <mesh key={l} position={[0.04 * l, 0.03, 0.14]}>
              <torusGeometry args={[0.031, 0.0022, 8, 32]} />
              <meshStandardMaterial color={OURO} metalness={1} roughness={0.2} />
            </mesh>
          ))}
          <mesh position={[0, 0.036, 0.142]}>
            <boxGeometry args={[0.018, 0.002, 0.002]} />
            <meshStandardMaterial color={OURO} metalness={1} roughness={0.2} />
          </mesh>
          {[-1, 1].map((l) => (
            <mesh key={l} position={[0.072 * l, 0.032, 0.07]}>
              <boxGeometry args={[0.002, 0.002, 0.14]} />
              <meshStandardMaterial color={OURO} metalness={1} roughness={0.2} />
            </mesh>
          ))}
          {/* nariz */}
          <mesh position={[0, -0.012, 0.132]} rotation={[0.25, 0, 0]} scale={[0.75, 1.5, 0.9]}>
            <sphereGeometry args={[0.017, 14, 12]} />
            <meshStandardMaterial color={PELE} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.034, 0.14]}>
            <sphereGeometry args={[0.014, 14, 12]} />
            <meshStandardMaterial color={PELE} roughness={0.55} />
          </mesh>
          {/* barba curta grisalha cobrindo o queixo, bigode e lábios livres */}
          <mesh position={[0, -0.085, 0.02]} scale={[0.84, 0.62, 0.9]} rotation={[0.18, 0, 0]}>
            <sphereGeometry args={[0.11, 28, 18, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.46]} />
            <meshStandardMaterial color="#9a9794" roughness={1} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, -0.056, 0.128]} scale={[1, 0.28, 0.5]}>
            <sphereGeometry args={[0.032, 16, 10]} />
            <meshStandardMaterial color="#9a9794" roughness={1} />
          </mesh>
          {/* boca */}
          <mesh ref={labioSup} position={[0, -0.071, 0.134]} scale={[1, 0.5, 0.6]}>
            <sphereGeometry args={[0.019, 14, 10]} />
            <meshStandardMaterial color="#9a5a50" roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.0775, 0.126]}>
            <boxGeometry args={[0.03, 0.006, 0.01]} />
            <meshBasicMaterial color="#2a0d0d" />
          </mesh>
          <group ref={mandibula} position={[0, -0.082, 0.132]}>
            <mesh scale={[1, 0.5, 0.6]}>
              <sphereGeometry args={[0.018, 14, 10]} />
              <meshStandardMaterial color="#8c4f47" roughness={0.5} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

/** Pódio baixo do professor? Não: o palco é só um disco escuro com anéis dourados, para o conjunto "flutuar" no vazio. */
function Palco({ refletir }: { refletir: boolean }) {
  const aneis = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    aneis.current.rotation.z += dt * 0.05;
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.41, -0.6]} receiveShadow>
        <circleGeometry args={[7.2, 96]} />
        {refletir ? (
          <MeshReflectorMaterial color="#0b0b0d" metalness={0.6} roughness={0.55} resolution={512} blur={[320, 90]} mixBlur={1} mixStrength={0.9} mirror={0.5} depthScale={0.4} minDepthThreshold={0.6} maxDepthThreshold={1.4} />
        ) : (
          <meshStandardMaterial color="#0b0b0d" metalness={0.85} roughness={0.28} />
        )}
      </mesh>
      <group ref={aneis} rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.395, -0.6]}>
        {[2.6, 4.2, 6.1].map((r, i) => (
          <mesh key={r}>
            <ringGeometry args={[r, r + 0.018 + i * 0.006, 128, 1, 0, Math.PI * (1.7 - i * 0.25)]} />
            <meshBasicMaterial color={OURO} transparent opacity={0.55 - i * 0.14} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      {/* tapete de luz sob o professor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-3.55, -1.39, -1.6]}>
        <circleGeometry args={[1.1, 48]} />
        <meshBasicMaterial color={OURO} transparent opacity={0.07} toneMapped={false} />
      </mesh>
    </group>
  );
}

export default function SalaDeAula() {
  const aspect = useThree((s) => s.size.width / s.size.height);
  // em telas estreitas a sala inteira encolhe para o quadro e o professor caberem na imagem
  const escala = aspect < 0.7 ? 0.6 : aspect < 1.0 ? 0.85 : 1;
  return (
    <group position={[0, -0.2, 0.2]} scale={escala}>
      <Palco refletir={aspect >= 0.8} />
      <spotLight position={[-1.2, 5.2, 3.2]} angle={0.5} penumbra={0.9} intensity={95} color="#ffe6b0" target-position={[-3.4, 0, -1.6]} castShadow={false} />
      <pointLight position={[0.7, 1.6, -1.4]} intensity={14} color="#ffeccb" distance={9} />
      <pointLight position={[-5.2, 1.2, -2.8]} intensity={9} color={OURO} distance={7} />
      <spotLight position={[-6.5, 3.2, -4.5]} angle={0.7} penumbra={1} intensity={60} color="#9fc2ff" />
      <Lousa />
      <Professor />
    </group>
  );
}
