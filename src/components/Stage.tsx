"use client";

import { PERFIS, type PerfilId } from "@/lib/perfilGrafico";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls, PerformanceMonitor, Sparkles } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { SceneId } from "@/lib/scenes";
import { MODELS } from "./models";
import { Horizonte } from "./Imperio";
import AtlasModel from "./Atlas";
import EstudioScene from "./EstudioScene";
import type { Obj } from "@/lib/studio";
import type { ModeloAtlas } from "@/lib/atlas";

type Props = { perfil?: PerfilId; mode: SceneId; color: string; streak: number; progress: number; reduced?: boolean; atlas?: ModeloAtlas | null; estudio?: Obj[]; onHover?: (label: string | null) => void };

/** Troca de modelo com animação: encolhe o atual, troca, e cresce o novo. */
function Swapper({ mode, color, streak, progress, atlas, estudio, onHover }: Props) {
  const group = useRef<THREE.Group>(null!);
  const [shown, setShown] = useState<SceneId>(mode);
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
      {shown === "estudio" ? <EstudioScene objs={estudio ?? []} /> : atlas && shown === "lab" ? <AtlasModel key={atlas.id} modelo={atlas} onHover={onHover ?? (() => {})} /> : <Model color={color} streak={streak} progress={progress} />}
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

/** Piso em grade, pedestal metálico (reflete o ambiente) e anéis de graduação: a "plataforma de holograma". */
function Floor({ color }: { color: string }) {
  const ticksA = useRef<THREE.InstancedMesh>(null!);
  const ticksB = useRef<THREE.InstancedMesh>(null!);
  const ring = useRef<THREE.Group>(null!);
  useEffect(() => {
    const m = new THREE.Object3D();
    const fill = (mesh: THREE.InstancedMesh, n: number, r: number, big: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const long = i % big === 0;
        m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        m.rotation.set(0, -a, 0);
        m.scale.set(long ? 2.2 : 1, 1, 1);
        m.updateMatrix();
        mesh.setMatrixAt(i, m.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    fill(ticksA.current, 72, 2.72, 6);
    fill(ticksB.current, 48, 3.5, 4);
  }, []);
  useFrame((_, dt) => {
    ring.current.rotation.y += dt * 0.08;
    ticksB.current.rotation.y -= dt * 0.05;
  });
  return (
    <group position={[0, -2.35, 0]}>
      {/* piso de pedra polida: reflete o ambiente em vez de uma grade */}
      <mesh position={[0, -0.205, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[30, 96]} />
        <meshPhysicalMaterial color="#070707" metalness={0.8} roughness={0.55} clearcoat={0.25} clearcoatRoughness={0.6} envMapIntensity={0.7} />
      </mesh>
      <mesh position={[0, -0.1, 0]}>
        <cylinderGeometry args={[2.55, 2.7, 0.2, 96]} />
        <meshPhysicalMaterial color="#0b0b0e" metalness={0.95} roughness={0.2} clearcoat={1} clearcoatRoughness={0.12} envMapIntensity={1.6} />
      </mesh>
      <ContactShadows position={[0, 0.02, 0]} opacity={0.65} blur={2.6} far={4.5} scale={7} resolution={512} color="#000000" />
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.35, 2.4, 128]} />
        <meshBasicMaterial color={color} transparent opacity={0.9} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.2, 1.205, 96]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.35, 64]} />
        <meshBasicMaterial color={color} transparent opacity={0.05} toneMapped={false} depthWrite={false} />
      </mesh>
      <group ref={ring}>
        <instancedMesh ref={ticksA} args={[undefined, undefined, 72]} position={[0, 0.01, 0]}>
          <boxGeometry args={[0.16, 0.012, 0.018]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </instancedMesh>
      </group>
      <instancedMesh ref={ticksB} args={[undefined, undefined, 48]} position={[0, 0.01, 0]}>
        <boxGeometry args={[0.12, 0.01, 0.014]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** Feixe de varredura que sobe e desce pelo modelo, dando a sensação de scanner. */
function Scanner({ color }: { color: string }) {
  const g = useRef<THREE.Group>(null!);
  const mat = useRef<THREE.MeshBasicMaterial>(null!);
  useFrame((st) => {
    const k = (st.clock.elapsedTime % 7) / 7;
    g.current.position.y = -2.3 + k * 4.4;
    mat.current.opacity = Math.sin(k * Math.PI) * 0.55;
  });
  return (
    <group ref={g}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.36, 2.4, 128]} />
        <meshBasicMaterial ref={mat} color={color} transparent blending={THREE.AdditiveBlending} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Inclina levemente a cena na direção do ponteiro: profundidade sem tirar o controle do usuário. */
function Tilt({ children, enabled }: { children: React.ReactNode; enabled: boolean }) {
  const g = useRef<THREE.Group>(null!);
  useFrame((st, dt) => {
    const k = Math.min(1, dt * 3);
    const tx = enabled ? -st.pointer.y * 0.1 : 0;
    const tz = enabled ? st.pointer.x * 0.05 : 0;
    g.current.rotation.x += (tx - g.current.rotation.x) * k;
    g.current.rotation.z += (tz - g.current.rotation.z) * k;
  });
  return <group ref={g}>{children}</group>;
}

/** Ajusta a câmera para telas estreitas (celular), mantendo o modelo inteiro visível. */
function Rig({ longe, sala }: { longe: boolean; sala?: boolean }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / size.height;
    if (sala) {
      // sala de aula: de frente para o quadro, um pouco acima das carteiras
      const z = aspect < 0.9 ? 11 : aspect < 1.4 ? 8.4 : 8;
      camera.position.set(0, 1.0, z);
      camera.lookAt(0, 0.55, 0);
      return;
    }
    if (longe) {
      // Império: a torre inteira e um pedaço da cidade
      const z = aspect < 0.9 ? 18 : aspect < 1.4 ? 15 : 12.5;
      camera.position.set(0, 2.6, z);
      camera.lookAt(0, 0.5, 0);
      return;
    }
    const z = aspect < 0.9 ? 10.5 : aspect < 1.4 ? 8.6 : 7.4;
    camera.position.set(0, 0.6, z);
    camera.lookAt(0, -0.55, 0);
  }, [camera, size, longe, sala]);
  return null;
}

export default function Stage(props: Props) {
  const cidade = props.mode === "imperio";
  const [dpr, setDpr] = useState(2); // só desce (nunca volta), para não piscar redimensionando; nunca abaixo de 1,25 (menos que isso serrilha)
  // Estilo pixel art: a cena é desenhada em baixa resolução e ampliada sem suavizar (CSS image-rendering: pixelated).
  // O Estúdio 3D e o Atlas do laboratório ficam em alta resolução, porque ali você precisa ver o detalhe.
  const sala = props.mode === "aula";
  const pix = props.mode !== "estudio" && !sala && !(props.mode === "lab" && props.atlas);
  const pf = PERFIS[props.perfil ?? "equilibrado"];
  const pixDpr = typeof window !== "undefined" && window.innerWidth < 700 ? Math.min(0.42, pf.pixDpr + 0.1) : pf.pixDpr;
  const [visivel, setVisivel] = useState(true);
  useEffect(() => {
    const f = () => setVisivel(!document.hidden);
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);
  return (
    <Canvas
      key={pix ? "pixel" : "nitido"}
      dpr={pix ? pixDpr : [Math.min(1.5, dpr, pf.dprMax), Math.min(dpr, pf.dprMax)]}
      frameloop={visivel ? "always" : "never"}
      camera={{ fov: 42, near: 0.1, far: 60, position: [0, 0.6, 7.4] }}
      gl={{ antialias: !pix && pf.msaa > 0, powerPreference: "high-performance" }}
      aria-label="Modelo 3D interativo do modo atual. Arraste para girar; passe o mouse nas peças para identificá-las."
      role="img"
    >
      {/* se o aparelho não acompanha, baixa a resolução em vez de travar */}
      {!pix && <PerformanceMonitor onDecline={() => setDpr(1.25)} />}
      <color attach="background" args={["#050506"]} />
      <fog attach="fog" args={["#050506", cidade ? 12 : sala ? 22 : 9, cidade ? 30 : sala ? 40 : 24]} />
      <ambientLight intensity={0.3} />
      <pointLight position={[3, 4, 5]} intensity={46} color="#fff1d0" />
      <pointLight position={[-5, 1, -3]} intensity={22} color="#8f8a80" />
      <pointLight position={[4, -2, -4]} intensity={18} color="#e6bb5a" />
      {/* ambiente procedural (sem baixar nada): dá reflexos ao pedestal metálico */}
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.4} position={[0, 5, 0]} scale={[10, 10, 1]} rotation-x={Math.PI / 2} color="#fff4dc" />
        <Lightformer form="rect" intensity={3} position={[-5, 1, -2]} scale={[6, 3, 1]} rotation-y={Math.PI / 2} color="#bdb3a0" />
        <Lightformer form="rect" intensity={2} position={[5, 0, -3]} scale={[4, 6, 1]} rotation-y={-Math.PI / 2} color="#e6bb5a" />
        <Lightformer form="ring" intensity={2} position={[4, 0, 3]} scale={3} color="#ffffff" />
      </Environment>
      <Rig longe={cidade} sala={sala} />
      {!cidade && !sala && (
        <>
          <Dust color={props.color} />
          {pf.particulas > 0 && <Sparkles count={pf.particulas} scale={[6, 4.5, 6]} size={2.2} speed={0.2} opacity={0.5} color={props.color} noise={0.6} />}
          <Floor color={props.color} />
          <Scanner color={props.color} />
          <Horizonte />
        </>
      )}
      <Tilt enabled={!props.reduced && !sala}>
        <Swapper {...props} />
      </Tilt>
      <OrbitControls
        key={cidade ? "cidade" : "palco"}
        target={cidade ? [0, 0.7, 0] : sala ? [0, 0.55, 0] : [0, 0, 0]}
        enablePan={false}
        enableZoom={cidade}
        minDistance={sala ? 6 : 6}
        maxDistance={sala ? 14 : 18}
        minPolarAngle={cidade ? Math.PI / 4 : Math.PI / 3.2}
        maxPolarAngle={cidade ? Math.PI / 2.08 : Math.PI / 1.8}
        autoRotate={!props.reduced && !sala && pf.autoRotacao}
        minAzimuthAngle={sala ? -0.55 : undefined}
        maxAzimuthAngle={sala ? 0.55 : undefined}
        autoRotateSpeed={cidade ? 0.25 : 0.5}
      />
      {(pf.bloom || pf.msaa > 0) && (
        <EffectComposer multisampling={pix ? 0 : pf.msaa}>
          <Bloom intensity={pf.bloom ? (sala ? 0.3 : 0.7) : 0} luminanceThreshold={sala ? 0.95 : 0.3} luminanceSmoothing={0.35} mipmapBlur />
          <Vignette eskil={false} offset={0.25} darkness={0.85} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
