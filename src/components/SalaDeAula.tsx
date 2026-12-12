"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { assinarPalco, lerPalco, quebrarLinhas, PALCO_VAZIO } from "@/lib/aulaPalco";

/**
 * Sala de aula 3D: quadro-negro com giz, professor que fala e gesticula, carteiras, estante, janela com luz do sol e sombras.
 * Tudo é procedural (texturas desenhadas em canvas, sem baixar imagem nenhuma), então a CSP e o desempenho ficam como estão.
 */

/* ------------------------------------------------------------ texturas procedurais */
function aleatorio(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function criarTextura(w: number, h: number, desenhar: (g: CanvasRenderingContext2D, w: number, h: number) => void, repete?: [number, number]) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (g) desenhar(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repete) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repete[0], repete[1]);
  }
  return t;
}

/** Tábuas de madeira com veios, nós e frestas. */
function madeira(g: CanvasRenderingContext2D, w: number, h: number, base: [number, number, number], tabuas: number, semente: number) {
  const r = aleatorio(semente);
  const lw = h / tabuas;
  for (let i = 0; i < tabuas; i++) {
    const v = 0.88 + r() * 0.24;
    g.fillStyle = `rgb(${base[0] * v | 0},${base[1] * v | 0},${base[2] * v | 0})`;
    g.fillRect(0, i * lw, w, lw);
    for (let k = 0; k < 26; k++) {
      const y = i * lw + r() * lw;
      g.strokeStyle = `rgba(40,22,8,${0.05 + r() * 0.1})`;
      g.lineWidth = 0.6 + r() * 1.4;
      g.beginPath();
      g.moveTo(0, y);
      let x = 0;
      while (x < w) {
        x += 60 + r() * 90;
        g.lineTo(x, y + Math.sin(x * 0.013 + k) * 3 + (r() - 0.5) * 2);
      }
      g.stroke();
    }
    if (r() > 0.55) {
      const kx = r() * w;
      const ky = i * lw + lw * (0.3 + r() * 0.4);
      g.strokeStyle = "rgba(40,22,8,.22)";
      for (let q = 1; q < 4; q++) {
        g.lineWidth = 1.2;
        g.beginPath();
        g.ellipse(kx, ky, 10 * q, 3.2 * q, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.fillStyle = "rgba(20,10,4,.55)";
    g.fillRect(0, i * lw, w, 2);
    // emendas das tábuas
    const e = r() * w;
    g.fillRect(e, i * lw, 2, lw);
  }
}

function reboco(g: CanvasRenderingContext2D, w: number, h: number, base: string, semente: number) {
  const r = aleatorio(semente);
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h * 0.012; i++) {
    g.fillStyle = r() > 0.5 ? "rgba(0,0,0,.035)" : "rgba(255,255,255,.05)";
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  // manchas suaves de umidade e uso
  for (let i = 0; i < 6; i++) {
    const gr = g.createRadialGradient(r() * w, r() * h, 0, r() * w, r() * h, 80 + r() * 160);
    gr.addColorStop(0, "rgba(90,70,40,.06)");
    gr.addColorStop(1, "rgba(90,70,40,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }
}

/** Fundo do quadro-negro: verde fosco com marcas de giz apagado com pano. */
function fundoQuadro(g: CanvasRenderingContext2D, w: number, h: number) {
  const r = aleatorio(7);
  const f = g.createLinearGradient(0, 0, w, h);
  f.addColorStop(0, "#1f3d33");
  f.addColorStop(0.5, "#193328");
  f.addColorStop(1, "#14291f");
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
  g.lineCap = "round";
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = `rgba(235,240,230,${0.025 + r() * 0.035})`;
    g.lineWidth = 26 + r() * 40;
    const y = r() * h;
    g.beginPath();
    g.moveTo(r() * w * 0.4, y);
    g.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 60, w * 0.6, y + (r() - 0.5) * 60, w * (0.55 + r() * 0.45), y + (r() - 0.5) * 40);
    g.stroke();
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() > 0.5 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.05)";
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

const FONTE_GIZ = '"Segoe Print","Bradley Hand","Chalkboard SE","Comic Sans MS",cursive';

/** Giz: o texto é desenhado num canvas à parte, "furado" com poeira e só então colado no quadro. */
function desenharQuadro(c: HTMLCanvasElement, titulo: string, linhas: string[], esquema: string[], rodape: string) {
  const g = c.getContext("2d");
  if (!g) return;
  const W = 1280;
  const H = 600;
  const k = c.width / W;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(fundoCache(c.width, c.height), 0, 0);
  const t = document.createElement("canvas");
  t.width = c.width;
  t.height = c.height;
  const x = t.getContext("2d");
  if (!x) return;
  x.scale(k, k);
  x.textBaseline = "top";
  const r = aleatorio(titulo.length * 31 + linhas.join("").length);
  const giz = (txt: string, px: number, py: number, cor: string) => {
    x.fillStyle = cor;
    x.fillText(txt, px, py);
    x.globalAlpha = 0.5;
    x.fillText(txt, px + 0.7, py + 0.5);
    x.globalAlpha = 1;
  };
  // título
  let tam = 62;
  x.font = `700 ${tam}px ${FONTE_GIZ}`;
  while (tam > 34 && x.measureText(titulo).width > W - 120) {
    tam -= 4;
    x.font = `700 ${tam}px ${FONTE_GIZ}`;
  }
  const tl = quebrarLinhas(titulo, W - 120, (s) => x.measureText(s).width).slice(0, 2);
  tl.forEach((l, i) => giz(l, 60, 34 + i * (tam + 6), "#f4dd94"));
  const topo = 34 + tl.length * (tam + 6) + 12;
  x.strokeStyle = "rgba(244,221,148,.7)";
  x.lineWidth = 3.2;
  x.beginPath();
  x.moveTo(60, topo);
  for (let px = 60; px < W - 60; px += 24) x.lineTo(px + 24, topo + (r() - 0.5) * 2.4);
  x.stroke();
  // pontos: reduz a fonte até caber (com espaço para o esquema, se houver)
  const reserva = esquema.length ? 150 : 0;
  let f = 44;
  let corpo: { l: string; novo: boolean }[] = [];
  const disp = H - topo - 66 - reserva;
  for (; f >= 22; f -= 2) {
    x.font = `500 ${f}px ${FONTE_GIZ}`;
    corpo = linhas.flatMap((p) => quebrarLinhas(p, W - 200, (s) => x.measureText(s).width).map((l, i) => ({ l, novo: i === 0 })));
    if (corpo.length * (f + 12) <= disp) break;
  }
  corpo.forEach((o, i) => {
    const y = topo + 20 + i * (f + 12);
    if (o.novo) giz("•", 66, y, "#f4dd94");
    giz(o.l, 110, y, "#eef3ea");
  });
  // esquema: caixas com setas, como quem desenha um processo no quadro
  if (esquema.length) {
    const n = Math.min(4, esquema.length);
    const gap = 54;
    const bw = (W - 140 - gap * (n - 1)) / n;
    const by = H - 70 - 100;
    x.font = `600 28px ${FONTE_GIZ}`;
    for (let i = 0; i < n; i++) {
      const bx = 70 + i * (bw + gap);
      x.strokeStyle = "#9fd6e8";
      x.lineWidth = 3.4;
      x.beginPath();
      x.roundRect(bx, by, bw, 100, 14);
      x.stroke();
      const ls = quebrarLinhas(esquema[i], bw - 24, (s) => x.measureText(s).width).slice(0, 2);
      ls.forEach((l, j) => {
        const lw = x.measureText(l).width;
        giz(l, bx + (bw - lw) / 2, by + 50 - ls.length * 17 + j * 34, "#eef3ea");
      });
      if (i < n - 1) {
        const ax = bx + bw + 8;
        x.strokeStyle = "#f4dd94";
        x.lineWidth = 4;
        x.beginPath();
        x.moveTo(ax, by + 50);
        x.lineTo(ax + gap - 20, by + 50);
        x.moveTo(ax + gap - 34, by + 38);
        x.lineTo(ax + gap - 18, by + 50);
        x.lineTo(ax + gap - 34, by + 62);
        x.stroke();
      }
    }
  }
  if (rodape) {
    x.font = `500 24px ${FONTE_GIZ}`;
    giz(rodape, 60, H - 40, "rgba(238,243,234,.6)");
  }
  // poeira de giz: tira pedacinhos do desenho
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = "destination-out";
  const rr = aleatorio(99);
  for (let i = 0; i < 5200; i++) {
    x.fillStyle = `rgba(0,0,0,${0.25 + rr() * 0.5})`;
    x.fillRect(rr() * t.width, rr() * t.height, 1 + rr() * 2.4, 1 + rr() * 2.4);
  }
  g.drawImage(t, 0, 0);
}

const fundos = new Map<string, HTMLCanvasElement>();
function fundoCache(w: number, h: number) {
  const key = `${w}x${h}`;
  let c = fundos.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (g) {
      g.scale(w / 1280, h / 600);
      fundoQuadro(g, 1280, 600);
    }
    fundos.set(key, c);
  }
  return c;
}

/* ------------------------------------------------------------ peças */
const MOLDURA = "#5e3f22";

function Quadro() {
  const p = useSyncExternalStore(assinarPalco, lerPalco, () => PALCO_VAZIO);
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1920;
    c.height = 900;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => {
    desenharQuadro(tex.image as HTMLCanvasElement, p.titulo, p.linhas, p.esquema, p.total ? `passo ${p.passo + 1} de ${p.total}` : "");
    tex.needsUpdate = true;
  }, [tex, p]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={[0.3, 0.95, -2.9]}>
      <mesh position={[0, 0, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[5.5, 2.7, 0.1]} />
        <meshStandardMaterial color="#b4bac2" metalness={0.85} roughness={0.32} />
      </mesh>
      {/* superfície com leve brilho de quadro-negro */}
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[5.2, 2.43]} />
        <meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.55} roughness={0.85} metalness={0.02} />
      </mesh>
      {/* porta-giz */}
      <mesh position={[0, -1.4, 0.1]} castShadow receiveShadow>
        <boxGeometry args={[5.5, 0.07, 0.22]} />
        <meshStandardMaterial color="#b4bac2" metalness={0.85} roughness={0.32} />
      </mesh>
      {[-1.9, -1.55, -1.25].map((x, i) => (
        <mesh key={i} position={[x + 2.4, -1.35, 0.16]} rotation={[0, 0.3 * i, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.018, 0.018, 0.12 + i * 0.02, 10]} />
          <meshStandardMaterial color={i === 1 ? "#f2d98a" : "#f3f3ee"} roughness={0.95} />
        </mesh>
      ))}
      {/* apagador */}
      <RoundedBox args={[0.2, 0.05, 0.08]} radius={0.012} position={[-1.2, -1.34, 0.16]} castShadow>
        <meshStandardMaterial color="#3a3a3a" roughness={0.9} />
      </RoundedBox>
      <mesh position={[-1.2, -1.31, 0.16]}>
        <boxGeometry args={[0.2, 0.02, 0.08]} />
        <meshStandardMaterial color="#d8cfa8" roughness={1} />
      </mesh>
    </group>
  );
}

const PELE = "#dca884";
const PELE_SOMBRA = "#c78f6d";
const BLAZER = "#1f3358";

function Mao({ lado }: { lado: 1 | -1 }) {
  return (
    <group>
      <RoundedBox args={[0.085, 0.1, 0.045]} radius={0.02} position={[0, -0.05, 0]} castShadow>
        <meshStandardMaterial color={PELE} roughness={0.55} />
      </RoundedBox>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[-0.03 + i * 0.02, -0.13, 0.005]} rotation={[0, 0, 0.04 * (i - 1.5)]}>
          <capsuleGeometry args={[0.009, 0.05, 4, 6]} />
          <meshStandardMaterial color={PELE} roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[0.05 * lado, -0.05, 0.02]} rotation={[0, 0, 0.7 * lado]}>
        <capsuleGeometry args={[0.011, 0.045, 4, 6]} />
        <meshStandardMaterial color={PELE} roughness={0.55} />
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
  const boca = useRef<THREE.Mesh>(null!);
  const queixo = useRef<THREE.Group>(null!);
  const palpebras = useRef<THREE.Group>(null!);
  const sobrancelhas = useRef<THREE.Group>(null!);
  const bracoD = useRef<THREE.Group>(null!);
  const antebracoD = useRef<THREE.Group>(null!);
  const bracoE = useRef<THREE.Group>(null!);
  const antebracoE = useRef<THREE.Group>(null!);
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const f = falando.current;
    raiz.current.position.y = -1.4;
    tronco.current.position.y = Math.sin(t * 1.5) * 0.008;
    tronco.current.rotation.z = Math.sin(t * 0.6) * 0.012;
    raiz.current.rotation.y = 0.55 + Math.sin(t * 0.5) * 0.04;
    cabeca.current.rotation.y = Math.sin(t * 0.9) * (f ? 0.22 : 0.08) - 0.2;
    cabeca.current.rotation.x = f ? Math.sin(t * 3.1) * 0.04 : Math.sin(t * 0.7) * 0.015;
    const fala = f ? 0.3 + Math.abs(Math.sin(t * 12.5)) * Math.abs(Math.sin(t * 5.3 + 1)) * 1.3 : 0.12;
    boca.current.scale.y = fala;
    queixo.current.position.y = -0.02 - fala * 0.012;
    palpebras.current.scale.y = (t % 4.3) > 4.14 ? 1 : 0.02;
    sobrancelhas.current.position.y = 0.075 + (f ? Math.max(0, Math.sin(t * 2.2)) * 0.008 : 0);
    // braço direito aponta para o quadro e balança enquanto fala; o esquerdo gesticula
    bracoD.current.rotation.z = f ? 1.35 + Math.sin(t * 2.4) * 0.08 : 0.16;
    bracoD.current.rotation.x = f ? -0.2 : 0;
    antebracoD.current.rotation.z = f ? 0.25 : 0.1;
    bracoE.current.rotation.z = -(f ? 0.4 + Math.abs(Math.sin(t * 2.1)) * 0.35 : 0.14);
    bracoE.current.rotation.x = f ? Math.sin(t * 2.7) * 0.2 : 0;
    antebracoE.current.rotation.z = -(f ? 0.5 + Math.abs(Math.sin(t * 2.1 + 0.6)) * 0.4 : 0.08);
  });
  const pano = <meshStandardMaterial color={BLAZER} roughness={0.78} />;
  return (
    <group ref={raiz} position={[-3.15, -1.4, -1.9]} scale={1.18}>
      {/* pernas, calça e sapatos */}
      {[-0.1, 0.1].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.46, 0]} castShadow>
            <cylinderGeometry args={[0.078, 0.062, 0.78, 14]} />
            <meshStandardMaterial color="#15171f" roughness={0.85} />
          </mesh>
          <RoundedBox args={[0.13, 0.075, 0.3]} radius={0.03} position={[0, 0.04, 0.05]} castShadow>
            <meshStandardMaterial color="#17110d" roughness={0.35} metalness={0.1} />
          </RoundedBox>
        </group>
      ))}
      <group ref={tronco}>
        {/* cinto e quadril */}
        <mesh position={[0, 0.86, 0]} castShadow>
          <cylinderGeometry args={[0.185, 0.19, 0.1, 18]} />
          <meshStandardMaterial color="#15171f" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.88, 0.186]}>
          <boxGeometry args={[0.05, 0.035, 0.012]} />
          <meshStandardMaterial color="#c9a45a" metalness={0.9} roughness={0.25} />
        </mesh>
        {/* paletó */}
        <mesh position={[0, 1.12, 0]} scale={[1, 1, 0.78]} castShadow>
          <cylinderGeometry args={[0.215, 0.19, 0.5, 20]} />
          {pano}
        </mesh>
        <mesh position={[0, 1.38, 0]} scale={[1.28, 0.55, 0.85]} castShadow>
          <sphereGeometry args={[0.18, 20, 14]} />
          {pano}
        </mesh>
        {/* camisa, colarinho e gravata */}
        <mesh position={[0, 1.22, 0.152]}>
          <boxGeometry args={[0.11, 0.34, 0.012]} />
          <meshStandardMaterial color="#f5f2eb" roughness={0.8} />
        </mesh>
        <mesh position={[-0.05, 1.395, 0.15]} rotation={[0, 0, 0.7]}>
          <boxGeometry args={[0.06, 0.035, 0.012]} />
          <meshStandardMaterial color="#f5f2eb" roughness={0.8} />
        </mesh>
        <mesh position={[0.05, 1.395, 0.15]} rotation={[0, 0, -0.7]}>
          <boxGeometry args={[0.06, 0.035, 0.012]} />
          <meshStandardMaterial color="#f5f2eb" roughness={0.8} />
        </mesh>
        <mesh position={[0, 1.37, 0.16]}>
          <sphereGeometry args={[0.022, 10, 10]} />
          <meshStandardMaterial color="#6e1f2c" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.2, 0.162]}>
          <boxGeometry args={[0.04, 0.3, 0.01]} />
          <meshStandardMaterial color="#6e1f2c" roughness={0.5} />
        </mesh>
        {/* lapelas */}
        {[-1, 1].map((l) => (
          <mesh key={l} position={[0.085 * l, 1.27, 0.168]} rotation={[0, 0, -0.18 * l]}>
            <boxGeometry args={[0.07, 0.3, 0.014]} />
            {pano}
          </mesh>
        ))}
        {/* braço direito (aponta com o ponteiro) */}
        <group ref={bracoD} position={[0.255, 1.4, 0]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.2, 6, 12]} />
            {pano}
          </mesh>
          <group ref={antebracoD} position={[0, -0.28, 0]}>
            <mesh position={[0, -0.14, 0]} castShadow>
              <capsuleGeometry args={[0.046, 0.2, 6, 12]} />
              {pano}
            </mesh>
            <mesh position={[0, -0.275, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 0.025, 12]} />
              <meshStandardMaterial color="#f5f2eb" roughness={0.8} />
            </mesh>
            <group position={[0, -0.3, 0]}>
              <Mao lado={1} />
              <mesh position={[0, -0.12, 0.02]} rotation={[0.1, 0, 0]}>
                <cylinderGeometry args={[0.009, 0.009, 0.62, 8]} />
                <meshStandardMaterial color="#c9a45a" metalness={0.6} roughness={0.3} />
              </mesh>
            </group>
          </group>
        </group>
        {/* braço esquerdo */}
        <group ref={bracoE} position={[-0.255, 1.4, 0]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.2, 6, 12]} />
            {pano}
          </mesh>
          <group ref={antebracoE} position={[0, -0.28, 0]}>
            <mesh position={[0, -0.14, 0]} castShadow>
              <capsuleGeometry args={[0.046, 0.2, 6, 12]} />
              {pano}
            </mesh>
            <mesh position={[0, -0.275, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 0.025, 12]} />
              <meshStandardMaterial color="#f5f2eb" roughness={0.8} />
            </mesh>
            <group position={[0, -0.3, 0]}>
              <Mao lado={-1} />
            </group>
          </group>
        </group>
        {/* pescoço */}
        <mesh position={[0, 1.5, 0]}>
          <cylinderGeometry args={[0.055, 0.065, 0.12, 14]} />
          <meshStandardMaterial color={PELE_SOMBRA} roughness={0.6} />
        </mesh>
      </group>
      {/* cabeça */}
      <group ref={cabeca} position={[0, 1.68, 0]}>
        <mesh castShadow scale={[0.94, 1.08, 1]}>
          <sphereGeometry args={[0.15, 32, 28]} />
          <meshStandardMaterial color={PELE} roughness={0.5} />
        </mesh>
        <group ref={queixo} position={[0, -0.02, 0]}>
          <mesh position={[0, -0.075, 0.035]} scale={[0.82, 0.62, 0.85]}>
            <sphereGeometry args={[0.13, 24, 20]} />
            <meshStandardMaterial color={PELE} roughness={0.5} />
          </mesh>
        </group>
        {/* cabelo */}
        <mesh position={[0, 0.045, -0.02]} scale={[1.01, 1, 1.03]}>
          <sphereGeometry args={[0.152, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial color="#2b2119" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.115, 0.06]} rotation={[0.5, 0, 0]} scale={[1, 0.5, 1]}>
          <sphereGeometry args={[0.1, 18, 12]} />
          <meshStandardMaterial color="#2b2119" roughness={0.9} />
        </mesh>
        {[-1, 1].map((l) => (
          <group key={l}>
            {/* orelhas e costeletas */}
            <mesh position={[0.147 * l, -0.005, 0]} scale={[0.5, 1, 0.8]}>
              <sphereGeometry args={[0.032, 12, 12]} />
              <meshStandardMaterial color={PELE_SOMBRA} roughness={0.6} />
            </mesh>
            <mesh position={[0.135 * l, 0.03, 0.03]}>
              <boxGeometry args={[0.014, 0.07, 0.05]} />
              <meshStandardMaterial color="#2b2119" roughness={0.9} />
            </mesh>
            {/* olhos */}
            <group position={[0.058 * l, 0.02, 0.128]}>
              <mesh scale={[1, 0.8, 0.6]}>
                <sphereGeometry args={[0.024, 14, 14]} />
                <meshStandardMaterial color="#f4f1ea" roughness={0.3} />
              </mesh>
              <mesh position={[0, 0, 0.011]}>
                <sphereGeometry args={[0.013, 12, 12]} />
                <meshStandardMaterial color="#3b2a1c" roughness={0.25} />
              </mesh>
              <mesh position={[0, 0, 0.019]}>
                <sphereGeometry args={[0.0065, 8, 8]} />
                <meshStandardMaterial color="#000" roughness={0.1} />
              </mesh>
            </group>
            {/* óculos */}
            <mesh position={[0.058 * l, 0.02, 0.146]}>
              <torusGeometry args={[0.034, 0.0032, 8, 28]} />
              <meshStandardMaterial color="#2a2a30" metalness={0.85} roughness={0.28} />
            </mesh>
            <mesh position={[0.1 * l, 0.02, 0.1]} rotation={[0, 1.2 * l, 0]}>
              <boxGeometry args={[0.005, 0.005, 0.1]} />
              <meshStandardMaterial color="#b88f45" metalness={0.85} roughness={0.28} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.02, 0.15]}>
          <boxGeometry args={[0.03, 0.004, 0.004]} />
          <meshStandardMaterial color="#b88f45" metalness={0.85} roughness={0.28} />
        </mesh>
        <group ref={palpebras} position={[0, 0.03, 0.146]}>
          {[-1, 1].map((l) => (
            <mesh key={l} position={[0.058 * l, 0, 0]}>
              <boxGeometry args={[0.052, 0.05, 0.004]} />
              <meshStandardMaterial color={PELE} roughness={0.55} />
            </mesh>
          ))}
        </group>
        <group ref={sobrancelhas} position={[0, 0.075, 0.14]}>
          {[-1, 1].map((l) => (
            <mesh key={l} position={[0.058 * l, 0, 0]} rotation={[0, 0, -0.08 * l]}>
              <boxGeometry args={[0.05, 0.009, 0.01]} />
              <meshStandardMaterial color="#2b2119" roughness={0.9} />
            </mesh>
          ))}
        </group>
        {/* nariz e boca */}
        <mesh position={[0, -0.012, 0.15]} rotation={[0.25, 0, 0]} scale={[0.8, 1.3, 0.9]}>
          <coneGeometry args={[0.02, 0.05, 10]} />
          <meshStandardMaterial color={PELE_SOMBRA} roughness={0.55} />
        </mesh>
        <mesh ref={boca} position={[0, -0.078, 0.135]}>
          <boxGeometry args={[0.058, 0.02, 0.012]} />
          <meshStandardMaterial color="#4a1a1a" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

function Carteira({ x, z, a }: { x: number; z: number; a: number }) {
  return (
    <group position={[x, -1.4, z]} rotation={[0, a, 0]}>
      <RoundedBox args={[0.82, 0.045, 0.56]} radius={0.015} position={[0, 0.63, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#d9c3a0" roughness={0.4} />
      </RoundedBox>
      {[[-0.36, -0.23], [0.36, -0.23], [-0.36, 0.23], [0.36, 0.23]].map(([px, pz], i) => (
        <mesh key={i} position={[px, 0.31, pz]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 0.62, 10]} />
          <meshStandardMaterial color="#8d949c" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
      <RoundedBox args={[0.42, 0.035, 0.4]} radius={0.012} position={[0, 0.42, 0.52]} castShadow receiveShadow>
        <meshStandardMaterial color="#2f4a7a" roughness={0.45} />
      </RoundedBox>
      <RoundedBox args={[0.42, 0.34, 0.03]} radius={0.012} position={[0, 0.72, 0.73]} castShadow>
        <meshStandardMaterial color="#2f4a7a" roughness={0.45} />
      </RoundedBox>
      {[[-0.18, 0.4], [0.18, 0.4], [-0.18, 0.64], [0.18, 0.64]].map(([px, pz], i) => (
        <mesh key={i} position={[px, i < 2 ? 0.2 : 0.55, pz + 0.12]}>
          <cylinderGeometry args={[0.012, 0.012, i < 2 ? 0.4 : 0.3, 8]} />
          <meshStandardMaterial color="#8d949c" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
      <RoundedBox args={[0.24, 0.02, 0.32]} radius={0.006} position={[0.12, 0.66, 0.04]} rotation={[0, 0.2, 0]} castShadow>
        <meshStandardMaterial color={["#8c2f3a", "#243b6b", "#3d6b4f"][(Math.abs(Math.round(x * 3 + z * 5)) % 3)]} roughness={0.7} />
      </RoundedBox>
      <mesh position={[-0.2, 0.67, 0.1]} rotation={[Math.PI / 2, 0, 0.5]}>
        <cylinderGeometry args={[0.005, 0.005, 0.17, 6]} />
        <meshStandardMaterial color="#e5b523" roughness={0.5} />
      </mesh>
    </group>
  );
}

function Estante() {
  const cores = ["#8c2f3a", "#243b6b", "#c9a45a", "#3d6b4f", "#6b4a2b", "#b9b2a0", "#4d3c6b"];
  const tex = useMemo(() => criarTextura(256, 512, (g, w, h) => madeira(g, w, h, [88, 58, 32], 9, 3)), []);
  return (
    <group position={[-4.3, -1.4, -2.6]}>
      <RoundedBox args={[0.9, 2.4, 0.38]} radius={0.015} position={[0, 1.2, 0]} castShadow receiveShadow>
        <meshStandardMaterial map={tex} roughness={0.55} />
      </RoundedBox>
      {[0.35, 0.95, 1.55, 2.1].map((y, r) => (
        <group key={y}>
          <mesh position={[0, y - 0.01, 0.02]} receiveShadow>
            <boxGeometry args={[0.84, 0.03, 0.34]} />
            <meshStandardMaterial map={tex} roughness={0.5} />
          </mesh>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} position={[-0.34 + i * 0.085, y + 0.14, 0.05]} rotation={[0, 0, i === 8 && r % 2 ? 0.25 : 0]} castShadow>
              <boxGeometry args={[0.06, 0.22 + ((i * 7 + r * 3) % 5) * 0.025, 0.24]} />
              <meshStandardMaterial color={cores[(i + r * 2) % cores.length]} roughness={0.75} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Janela() {
  const ceu = useMemo(
    () =>
      criarTextura(256, 320, (g, w, h) => {
        const f = g.createLinearGradient(0, 0, 0, h);
        f.addColorStop(0, "#7fb6e8");
        f.addColorStop(0.7, "#cfe8f7");
        f.addColorStop(1, "#f3f0d8");
        g.fillStyle = f;
        g.fillRect(0, 0, w, h);
        const r = aleatorio(5);
        for (let i = 0; i < 5; i++) {
          g.fillStyle = "rgba(255,255,255,.7)";
          g.beginPath();
          g.ellipse(r() * w, 40 + r() * 110, 34 + r() * 26, 11 + r() * 8, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = "#4f7a45";
        for (let i = 0; i < 16; i++) {
          g.beginPath();
          g.arc(r() * w, h - 20 + r() * 20, 30 + r() * 26, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = "#6b4a2b";
        g.fillRect(w * 0.7, h - 90, 8, 90);
      }),
    [],
  );
  const moldura = <meshStandardMaterial color="#efe9d8" roughness={0.5} />;
  return (
    <group position={[4.2, 0.9, -2.95]}>
      <mesh castShadow>
        <boxGeometry args={[1.56, 1.96, 0.08]} />
        {moldura}
      </mesh>
      <mesh position={[0, 0, 0.045]}>
        <planeGeometry args={[1.32, 1.72]} />
        <meshBasicMaterial map={ceu} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.065]}>
        <boxGeometry args={[0.05, 1.72, 0.03]} />
        {moldura}
      </mesh>
      <mesh position={[0, 0.3, 0.065]}>
        <boxGeometry args={[1.32, 0.05, 0.03]} />
        {moldura}
      </mesh>
      <mesh position={[0, -1.0, 0.12]} castShadow>
        <boxGeometry args={[1.72, 0.05, 0.22]} />
        {moldura}
      </mesh>
      {/* feixe de luz do sol */}
      <mesh position={[-0.2, -0.8, 1.5]} rotation={[0.85, 0.2, 0]}>
        <planeGeometry args={[1.2, 3.4]} />
        <meshBasicMaterial color="#ffe6b0" transparent opacity={0.07} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Relogio() {
  const ponteiro = useRef<THREE.Mesh>(null!);
  const hora = useRef<THREE.Mesh>(null!);
  useFrame((st) => {
    ponteiro.current.rotation.z = -st.clock.elapsedTime * 0.1047;
    hora.current.rotation.z = -st.clock.elapsedTime * 0.0087 + 1.2;
  });
  const marcas = useMemo(() => Array.from({ length: 12 }, (_, i) => i), []);
  return (
    <group position={[-1.3, 2.7, -2.92]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.27, 0.27, 0.05, 36]} />
        <meshStandardMaterial color="#2b2b2b" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.026]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.24, 0.24, 0.01, 36]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.45} />
      </mesh>
      {marcas.map((i) => (
        <mesh key={i} position={[Math.sin((i * Math.PI) / 6) * 0.2, Math.cos((i * Math.PI) / 6) * 0.2, 0.034]}>
          <boxGeometry args={[0.012, i % 3 === 0 ? 0.04 : 0.02, 0.004]} />
          <meshStandardMaterial color="#222" />
        </mesh>
      ))}
      <mesh ref={hora} position={[0, 0, 0.04]}>
        <boxGeometry args={[0.016, 0.12, 0.006]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      <mesh ref={ponteiro} position={[0, 0, 0.046]}>
        <boxGeometry args={[0.01, 0.19, 0.006]} />
        <meshStandardMaterial color="#8c1f1f" />
      </mesh>
    </group>
  );
}

function Mural() {
  const tex = useMemo(
    () =>
      criarTextura(512, 320, (g, w, h) => {
        const r = aleatorio(21);
        g.fillStyle = "#b98d56";
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 5000; i++) {
          g.fillStyle = r() > 0.5 ? "rgba(90,55,20,.25)" : "rgba(235,200,150,.22)";
          g.fillRect(r() * w, r() * h, 2, 2);
        }
        const cores = ["#f4f1ea", "#f6e08a", "#bcdcf0", "#f4c7c7", "#cfe8c5"];
        for (let i = 0; i < 6; i++) {
          const x = 20 + (i % 3) * 165 + r() * 14;
          const y = 22 + Math.floor(i / 3) * 150 + r() * 10;
          g.save();
          g.translate(x + 60, y + 60);
          g.rotate((r() - 0.5) * 0.14);
          g.fillStyle = "rgba(0,0,0,.22)";
          g.fillRect(-58, -56, 124, 118);
          g.fillStyle = cores[i % cores.length];
          g.fillRect(-60, -60, 120, 116);
          g.fillStyle = "#b3202a";
          g.beginPath();
          g.arc(0, -52, 6, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = "rgba(40,40,40,.55)";
          for (let l = 0; l < 6; l++) g.fillRect(-48, -36 + l * 14, 70 + r() * 26, 4);
          g.restore();
        }
      }),
    [],
  );
  return (
    <group position={[-2.6, 0.7, -2.95]}>
      <mesh position={[0, 0, -0.01]} castShadow>
        <boxGeometry args={[1.64, 1.04, 0.04]} />
        <meshStandardMaterial color="#5e3f22" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.012]}>
        <planeGeometry args={[1.5, 0.94]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
    </group>
  );
}

function Projetor() {
  return (
    <group position={[0.3, 3.35, -0.9]}>
      <mesh position={[0, 0.17, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.36, 10]} />
        <meshStandardMaterial color="#9aa0a8" metalness={0.8} roughness={0.35} />
      </mesh>
      <RoundedBox args={[0.5, 0.14, 0.38]} radius={0.03} castShadow>
        <meshStandardMaterial color="#e8e8e6" roughness={0.45} />
      </RoundedBox>
      <mesh position={[0, -0.005, -0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.03, 20]} />
        <meshStandardMaterial color="#14161a" metalness={0.6} roughness={0.2} />
      </mesh>
      <mesh position={[0.18, 0.04, -0.192]}>
        <sphereGeometry args={[0.009, 8, 8]} />
        <meshBasicMaterial color="#5bd68a" toneMapped={false} />
      </mesh>
    </group>
  );
}

function Mesa() {
  const tex = useMemo(() => criarTextura(512, 256, (g, w, h) => madeira(g, w, h, [110, 74, 42], 5, 17)), []);
  return (
    <group position={[3.0, -1.4, -1.5]}>
      <RoundedBox args={[1.6, 0.07, 0.8]} radius={0.02} position={[0, 0.72, 0]} castShadow receiveShadow>
        <meshStandardMaterial map={tex} roughness={0.4} />
      </RoundedBox>
      <RoundedBox args={[1.5, 0.3, 0.7]} radius={0.02} position={[0, 0.54, 0]} castShadow>
        <meshStandardMaterial map={tex} roughness={0.55} />
      </RoundedBox>
      {[[-0.72, -0.34], [0.72, -0.34], [-0.72, 0.34], [0.72, 0.34]].map(([a, b], i) => (
        <mesh key={i} position={[a, 0.35, b]} castShadow>
          <boxGeometry args={[0.07, 0.7, 0.07]} />
          <meshStandardMaterial map={tex} roughness={0.6} />
        </mesh>
      ))}
      {/* globo com suporte */}
      <mesh position={[-0.45, 0.76, 0]}>
        <cylinderGeometry args={[0.08, 0.1, 0.03, 18]} />
        <meshStandardMaterial color="#c9a45a" metalness={0.85} roughness={0.3} />
      </mesh>
      <mesh position={[-0.45, 1.0, 0]} castShadow>
        <sphereGeometry args={[0.2, 32, 32]} />
        <meshStandardMaterial color="#2f6f9f" roughness={0.38} metalness={0.05} />
      </mesh>
      {[[0.05, 0.12, 0.2], [-0.07, -0.05, 0.19], [0.1, -0.1, 0.17]].map(([a, b, c], i) => (
        <mesh key={i} position={[-0.45 + a, 1.0 + b, c]} scale={[1.5, 1, 0.3]}>
          <sphereGeometry args={[0.06, 10, 10]} />
          <meshStandardMaterial color={i === 1 ? "#6aa056" : "#7fb069"} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[-0.45, 1.0, 0]} rotation={[0.4, 0, 0.4]}>
        <torusGeometry args={[0.235, 0.01, 10, 48]} />
        <meshStandardMaterial color="#c9a45a" metalness={0.9} roughness={0.28} />
      </mesh>
      {/* notebook aberto */}
      <RoundedBox args={[0.36, 0.015, 0.25]} radius={0.005} position={[0.0, 0.765, 0.1]} castShadow>
        <meshStandardMaterial color="#9aa0a8" metalness={0.8} roughness={0.35} />
      </RoundedBox>
      <group position={[0, 0.772, -0.02]} rotation={[-0.25, 0, 0]}>
        <RoundedBox args={[0.36, 0.23, 0.01]} radius={0.004} position={[0, 0.115, 0]} castShadow>
          <meshStandardMaterial color="#9aa0a8" metalness={0.8} roughness={0.35} />
        </RoundedBox>
        <mesh position={[0, 0.115, 0.0056]}>
          <planeGeometry args={[0.33, 0.2]} />
          <meshBasicMaterial color="#cfe0ff" toneMapped={false} />
        </mesh>
      </group>
      {/* livros, caderno e abajur */}
      {[0, 1, 2].map((i) => (
        <RoundedBox key={i} args={[0.34, 0.05, 0.24]} radius={0.008} position={[0.25, 0.79 + i * 0.05, 0.05]} rotation={[0, i * 0.15, 0]} castShadow>
          <meshStandardMaterial color={["#8c2f3a", "#243b6b", "#3d6b4f"][i]} roughness={0.7} />
        </RoundedBox>
      ))}
      <mesh position={[0.62, 0.81, 0.15]} castShadow>
        <sphereGeometry args={[0.06, 18, 18]} />
        <meshStandardMaterial color="#b3202a" roughness={0.35} />
      </mesh>
      <mesh position={[0.62, 0.875, 0.15]}>
        <cylinderGeometry args={[0.004, 0.004, 0.03, 6]} />
        <meshStandardMaterial color="#4a3a22" />
      </mesh>
    </group>
  );
}

function Planta() {
  return (
    <group position={[-4.6, -1.4, 0.4]}>
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.15, 0.4, 16]} />
        <meshStandardMaterial color="#9b5a3a" roughness={0.8} />
      </mesh>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[Math.cos(i * 2.4) * 0.12, 0.65 + (i % 3) * 0.15, Math.sin(i * 2.4) * 0.12]} rotation={[Math.sin(i * 2.4) * 0.5, 0, -Math.cos(i * 2.4) * 0.5]} scale={[0.4, 1.7, 0.1]} castShadow>
          <sphereGeometry args={[0.1, 10, 10]} />
          <meshStandardMaterial color={i % 2 ? "#3f7d3a" : "#2f6a31"} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

export default function SalaDeAula() {
  const carteiras = useMemo(() => {
    const l: [number, number, number][] = [];
    for (const [fi, z] of [0.4, 1.7].entries()) for (const [ci, x] of [-2.4, -0.8, 0.8, 2.4].entries()) l.push([x, z, ((ci * 7 + fi * 3) % 5 - 2) * 0.02]);
    return l;
  }, []);
  const piso = useMemo(() => criarTextura(1024, 1024, (g, w, h) => madeira(g, w, h, [170, 134, 92], 16, 1), [4, 3]), []);
  const parede = useMemo(() => criarTextura(512, 512, (g, w, h) => reboco(g, w, h, "#e6e4dc", 2), [3, 1.5]), []);
  const paredeLateral = useMemo(() => criarTextura(512, 512, (g, w, h) => reboco(g, w, h, "#d9d8d0", 4), [2, 1.5]), []);
  const rodape = useMemo(() => criarTextura(256, 128, (g, w, h) => reboco(g, w, h, "#26344d", 6), [5, 1]), []);
  const tapete = useMemo(
    () =>
      criarTextura(512, 300, (g, w, h) => {
        const r = aleatorio(31);
        g.fillStyle = "#26344d";
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 9000; i++) {
          g.fillStyle = r() > 0.5 ? "rgba(255,200,200,.06)" : "rgba(0,0,0,.1)";
          g.fillRect(r() * w, r() * h, 1.5, 1.5);
        }
        g.strokeStyle = "#b9a46e";
        g.lineWidth = 6;
        g.strokeRect(14, 14, w - 28, h - 28);
        g.lineWidth = 2;
        g.strokeRect(30, 30, w - 60, h - 60);
      }),
    [],
  );
  const forro = useMemo(
    () =>
      criarTextura(
        512,
        512,
        (g, w, h) => {
          g.fillStyle = "#ebeae4";
          g.fillRect(0, 0, w, h);
          const r = aleatorio(77);
          for (let i = 0; i < 5000; i++) {
            g.fillStyle = r() > 0.5 ? "rgba(0,0,0,.05)" : "rgba(255,255,255,.18)";
            g.fillRect(r() * w, r() * h, 1.5, 1.5);
          }
          g.strokeStyle = "rgba(60,60,60,.45)";
          g.lineWidth = 3;
          for (let i = 0; i <= 4; i++) {
            g.beginPath();
            g.moveTo((i * w) / 4, 0);
            g.lineTo((i * w) / 4, h);
            g.moveTo(0, (i * h) / 4);
            g.lineTo(w, (i * h) / 4);
            g.stroke();
          }
        },
        [5, 3],
      ),
    [],
  );
  const placa = useMemo(
    () =>
      criarTextura(1024, 160, (g, w, h) => {
        g.fillStyle = "#1c2a44";
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "#b9a46e";
        g.lineWidth = 4;
        g.strokeRect(10, 10, w - 20, h - 20);
        g.fillStyle = "#e9dfc0";
        g.font = "600 74px Georgia, 'Times New Roman', serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("VIRTUS · HONOR · SABER", w / 2, h / 2 + 4);
      }),
    [],
  );
  useEffect(() => () => [piso, parede, paredeLateral, rodape, tapete, forro, placa].forEach((t) => t.dispose()), [piso, parede, paredeLateral, rodape, tapete, forro, placa]);
  return (
    <group position={[0, -0.15, 0.2]}>
      {/* luz: ambiente quente, sol pela janela (com sombras) e luz do teto */}
      <hemisphereLight args={["#f3f6ff", "#8c7e6c", 0.62]} />
      <directionalLight position={[5.5, 4.2, -4.5]} intensity={2.4} color="#fff1d8" castShadow shadow-mapSize={[1024, 1024]} shadow-camera-near={0.5} shadow-camera-far={20} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={6} shadow-camera-bottom={-6} shadow-bias={-0.0004} shadow-normalBias={0.03} />
      <spotLight position={[0, 3.3, 1.2]} angle={1.0} penumbra={0.9} intensity={110} distance={14} decay={1.6} color="#f6f9ff" castShadow shadow-mapSize={[512, 512]} shadow-bias={-0.0006} />
      <pointLight position={[-4.5, 1.6, 0.5]} intensity={4} color="#fff0dc" distance={8} />
      {/* piso, paredes, rodapé e teto */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.4, 0]} receiveShadow>
        <planeGeometry args={[11, 8]} />
        <meshStandardMaterial map={piso} roughness={0.38} metalness={0.04} />
      </mesh>
      <mesh position={[0, 1.1, -3]} receiveShadow>
        <planeGeometry args={[11, 5.2]} />
        <meshStandardMaterial map={parede} roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.9, -2.985]} receiveShadow>
        <planeGeometry args={[11, 1]} />
        <meshStandardMaterial map={rodape} roughness={0.7} />
      </mesh>
      <mesh position={[0, -0.39, -2.96]} castShadow>
        <boxGeometry args={[11, 0.06, 0.08]} />
        <meshStandardMaterial color="#efe9d8" roughness={0.5} />
      </mesh>
      <mesh position={[0, -1.35, -2.95]}>
        <boxGeometry args={[11, 0.1, 0.06]} />
        <meshStandardMaterial color="#efe9d8" roughness={0.5} />
      </mesh>
      <mesh position={[0, 3.62, -2.94]}>
        <boxGeometry args={[11, 0.12, 0.12]} />
        <meshStandardMaterial color="#efe9d8" roughness={0.5} />
      </mesh>
      <mesh position={[-5.5, 1.1, 0.5]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[7, 5.2]} />
        <meshStandardMaterial map={paredeLateral} roughness={0.95} />
      </mesh>
      <mesh position={[5.5, 1.1, 0.5]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[7, 5.2]} />
        <meshStandardMaterial map={paredeLateral} roughness={0.95} />
      </mesh>
      <mesh position={[0, 3.7, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[11, 7]} />
        <meshStandardMaterial map={forro} roughness={1} />
      </mesh>
      {/* tapete e luminárias */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.395, 0.5]} receiveShadow>
        <planeGeometry args={[6.2, 3.7]} />
        <meshStandardMaterial map={tapete} roughness={0.98} />
      </mesh>
      {[-2.4, 0, 2.4].map((x) => (
        <group key={x} position={[x, 3.55, -0.4]}>
          <mesh>
            <boxGeometry args={[1.7, 0.08, 0.34]} />
            <meshStandardMaterial color="#d6d2c6" roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.045, 0]}>
            <boxGeometry args={[1.56, 0.02, 0.26]} />
            <meshBasicMaterial color="#f8fbff" toneMapped={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[1.5, 2.66, -2.93]} receiveShadow>
        <planeGeometry args={[2.2, 0.34]} />
        <meshStandardMaterial map={placa} roughness={0.6} />
      </mesh>
      <Projetor />
      <Quadro />
      <Mural />
      <Professor />
      <Mesa />
      <Estante />
      <Janela />
      <Relogio />
      <Planta />
      <Sparkles count={26} scale={[1.8, 2.4, 2.6]} position={[3.4, 0.4, -1.4]} size={2} speed={0.12} opacity={0.5} color="#fff0c8" noise={0.4} />
      {carteiras.map(([x, z, a]) => (
        <Carteira key={`${x}-${z}`} x={x} z={z} a={a} />
      ))}
    </group>
  );
}
