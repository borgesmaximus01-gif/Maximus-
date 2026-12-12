"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { viz } from "@/lib/neural/viz";

/** Seis famílias de conceitos (k-means sobre os vetores), nas cores do MAXIMUS. */
export const CORES_GRUPO = ["#e6bb5a", "#b08d57", "#c4465a", "#e9e4d6", "#f0cf72", "#8f9a86"];
const COR = CORES_GRUPO.map((c) => new THREE.Color(c));
const PASSO_MS = 520;

function textoParaTextura(txt: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.font = "500 34px 'IBM Plex Sans', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = "rgba(0,0,0,0.95)";
  g.shadowBlur = 10;
  g.fillStyle = "#f4f0e8";
  g.fillText(txt, 128, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Enquanto a memória não existe: um núcleo em espera. */
function Espera({ color }: { color: string }) {
  const g = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    g.current.rotation.y += dt * 0.4;
    g.current.rotation.x += dt * 0.15;
  });
  return (
    <group ref={g}>
      <mesh>
        <icosahedronGeometry args={[1.1, 1]} />
        <meshBasicMaterial color={color} wireframe toneMapped={false} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.35, 3]} />
        <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0.6} metalness={0.9} roughness={0.2} clearcoat={1} />
      </mesh>
    </group>
  );
}

function Mapa() {
  const m = viz.memoria!;
  const n = m.nos.length;
  const grupo = useRef<THREE.Group>(null!);
  const inst = useRef<THREE.InstancedMesh>(null!);
  const halo = useRef<THREE.InstancedMesh>(null!);
  const linhas = useRef<THREE.LineSegments>(null!);
  const hov = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmp = useMemo(() => new THREE.Color(), []);
  const ativ = useMemo(() => new Float64Array(n), [n]);

  const geoLinhas = useMemo(() => {
    const pos = new Float32Array(m.arestas.length * 6);
    m.arestas.forEach(([a, b], k) => {
      pos.set(m.nos[a].p, k * 6);
      pos.set(m.nos[b].p, k * 6 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(m.arestas.length * 6), 3));
    return g;
  }, [m]);

  const sprites = useMemo(
    () =>
      m.nos.map((no) => {
        const mat = new THREE.SpriteMaterial({ map: textoParaTextura(no.palavra), transparent: true, depthWrite: false, depthTest: false, toneMapped: false, opacity: 0 });
        const s = new THREE.Sprite(mat);
        s.scale.set(1.0, 0.25, 1);
        s.position.set(no.p[0], no.p[1] + 0.2 + 0.1 * no.peso, no.p[2]);
        s.renderOrder = 10;
        return s;
      }),
    [m],
  );
  useEffect(
    () => () => {
      for (const s of sprites) {
        s.material.map?.dispose();
        s.material.dispose();
      }
      geoLinhas.dispose();
      document.body.style.removeProperty("cursor");
    },
    [sprites, geoLinhas],
  );

  useFrame((s, dt) => {
    grupo.current.rotation.y += dt * 0.05;
    // atividade atual: mistura dois passos consecutivos do pensamento
    ativ.fill(0);
    const pen = viz.pensamento;
    if (pen) {
      const f = Math.max(0, (performance.now() - pen.inicio) / PASSO_MS);
      const i0 = Math.min(pen.passos.length - 1, Math.floor(f));
      const i1 = Math.min(pen.passos.length - 1, i0 + 1);
      const fr = Math.min(1, f - Math.floor(f));
      const A = pen.passos[i0];
      const B = pen.passos[i1];
      for (let k = 0; k < n; k++) ativ[k] = A[k] + (B[k] - A[k]) * fr;
    }
    const t = s.clock.elapsedTime;
    for (let k = 0; k < n; k++) {
      const no = m.nos[k];
      const a = ativ[k];
      const h = hov.current === k || viz.foco === k ? 1 : 0;
      const base = 0.045 + 0.1 * no.peso;
      const esc = base * (1 + 2.1 * a + 0.7 * h) * (1 + 0.04 * Math.sin(t * 1.3 + k));
      dummy.position.set(no.p[0], no.p[1], no.p[2]);
      dummy.scale.setScalar(esc);
      dummy.updateMatrix();
      inst.current.setMatrixAt(k, dummy.matrix);
      tmp.copy(COR[no.grupo % COR.length]).multiplyScalar(0.3 + 0.9 * a + 0.5 * h);
      inst.current.setColorAt(k, tmp);
      dummy.scale.setScalar(a > 0.03 || h ? esc * (2.4 + 0.5 * Math.sin(t * 4 + k)) : 0.0001);
      dummy.updateMatrix();
      halo.current.setMatrixAt(k, dummy.matrix);
      tmp.copy(COR[no.grupo % COR.length]).multiplyScalar(Math.min(0.9, 0.1 + 0.8 * a + 0.5 * h));
      halo.current.setColorAt(k, tmp);
      sprites[k].material.opacity = Math.min(1, Math.max(a * 1.6, h, no.peso > 0.7 ? 0.4 : 0));
    }
    inst.current.instanceMatrix.needsUpdate = true;
    halo.current.instanceMatrix.needsUpdate = true;
    if (inst.current.instanceColor) inst.current.instanceColor.needsUpdate = true;
    if (halo.current.instanceColor) halo.current.instanceColor.needsUpdate = true;

    const cor = geoLinhas.getAttribute("color") as THREE.BufferAttribute;
    m.arestas.forEach(([a, b, w], k) => {
      const pulso = Math.min(1, ativ[a] * ativ[b] * 2.2 + 0.35 * Math.min(ativ[a], ativ[b]));
      const base = 0.05 + 0.1 * w;
      for (let q = 0; q < 2; q++) {
        const i = k * 6 + q * 3;
        cor.array[i] = base * 0.8 + pulso * 1.5;
        cor.array[i + 1] = base * 0.85 + pulso * 1.1;
        cor.array[i + 2] = base * 1.2 + pulso * 0.45;
      }
    });
    cor.needsUpdate = true;
  });

  return (
    <group ref={grupo} scale={0.82}>
      <lineSegments ref={linhas} geometry={geoLinhas}>
        <lineBasicMaterial vertexColors transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </lineSegments>
      <instancedMesh ref={halo} args={[undefined, undefined, n]} frustumCulled={false}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh
        ref={inst}
        args={[undefined, undefined, n]}
        frustumCulled={false}
        onPointerMove={(e) => {
          e.stopPropagation();
          const id = e.instanceId ?? -1;
          if (id !== hov.current) {
            hov.current = id;
            document.body.style.setProperty("cursor", "pointer");
            viz.aoPassar?.(id >= 0 ? m.nos[id].palavra : null);
          }
        }}
        onPointerOut={() => {
          hov.current = -1;
          document.body.style.removeProperty("cursor");
          viz.aoPassar?.(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.instanceId !== undefined) viz.aoClicar?.(m.nos[e.instanceId].palavra);
        }}
      >
        <sphereGeometry args={[1, 28, 20]} />
        <meshPhysicalMaterial metalness={0.55} roughness={0.22} clearcoat={1} clearcoatRoughness={0.1} envMapIntensity={1.8} />
      </instancedMesh>
      {sprites.map((s, i) => (
        <primitive key={i} object={s} />
      ))}
    </group>
  );
}

export default function CerebroModel({ color }: { color: string }) {
  const [ver, setVer] = useState(viz.versao);
  useFrame(() => {
    if (viz.versao !== ver) setVer(viz.versao);
  });
  return viz.memoria ? <Mapa key={ver} /> : <Espera color={color} />;
}
