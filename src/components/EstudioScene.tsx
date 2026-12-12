"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { assinarModeloGerado, modeloGerado } from "@/lib/modeloGerado";
import { carregarAcabamento, type AcabamentoId } from "@/lib/texturas";
import type { Obj } from "@/lib/studio";

function Geo({ forma }: { forma: Obj["forma"] }) {
  switch (forma) {
    case "cubo": return <boxGeometry args={[1, 1, 1]} />;
    case "esfera": return <sphereGeometry args={[0.5, 40, 28]} />;
    case "cilindro": return <cylinderGeometry args={[0.4, 0.4, 1, 36]} />;
    case "cone": return <coneGeometry args={[0.5, 1, 36]} />;
    case "toro": return <torusGeometry args={[0.4, 0.15, 20, 48]} />;
    case "plano": return <boxGeometry args={[1, 0.05, 1]} />;
  }
}

/** Cena do Estúdio 3D: cada objeto é uma forma simples com material padrão (iluminada pelas luzes do palco). */
function ModeloGerado() {
  const [obj, setObj] = useState<THREE.Object3D | null>(null);
  useEffect(() => {
    let vivo = true;
    const ler = async () => {
      const b = modeloGerado();
      if (!b) return setObj(null);
      try {
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        // parse() lê os bytes direto: nenhuma requisição (a CSP não precisa abrir blob: em connect-src)
        const g = await new GLTFLoader().parseAsync(b.slice(0), "");
        if (!vivo) return;
        const caixa = new THREE.Box3().setFromObject(g.scene);
        const tam = caixa.getSize(new THREE.Vector3());
        const centro = caixa.getCenter(new THREE.Vector3());
        const k = 2.2 / Math.max(tam.x, tam.y, tam.z, 1e-6);
        g.scene.position.sub(centro);
        const grupo = new THREE.Group();
        grupo.add(g.scene);
        grupo.scale.setScalar(k);
        grupo.position.set(0, 1.2, 0);
        setObj(grupo);
      } catch {
        if (vivo) setObj(null);
      }
    };
    void ler();
    const sai = assinarModeloGerado(ler);
    return () => {
      vivo = false;
      sai();
    };
  }, []);
  return obj ? <primitive object={obj} /> : null;
}

export default function EstudioScene({ objs }: { objs: Obj[] }) {
  const [mapa, setMapa] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let vivo = true;
    let atual: THREE.Texture | null = null;
    const aplicar = async () => {
      const id = (localStorage.getItem("maximus.acabamento.v1") ?? "liso") as AcabamentoId;
      const img = await carregarAcabamento(id);
      if (!vivo) return;
      atual?.dispose();
      atual = null;
      if (img) {
        atual = new THREE.Texture(img);
        atual.colorSpace = THREE.SRGBColorSpace;
        atual.wrapS = atual.wrapT = THREE.RepeatWrapping;
        atual.needsUpdate = true;
      }
      setMapa(atual);
    };
    void aplicar();
    window.addEventListener("maximus:acabamento", aplicar);
    return () => {
      vivo = false;
      window.removeEventListener("maximus:acabamento", aplicar);
      atual?.dispose();
    };
  }, []);
  const g = useRef<THREE.Group>(null!);
  useFrame(() => {
    if (g.current) g.current.scale.setScalar(0.55);
  });
  return (
    <group ref={g} position={[0, -1.2, 0]}>
      {objs.map((o) => (
        <mesh key={o.id} position={o.pos} scale={o.forma === "plano" ? [o.esc * 2, 1, o.esc * 2] : o.forma === "toro" ? [o.esc * 1.2, o.esc * 1.2, o.esc * 1.2] : [o.esc, o.esc, o.esc]} rotation={o.forma === "toro" ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
          <Geo forma={o.forma} />
          <meshPhysicalMaterial color={o.cor} map={mapa} roughness={0.32} metalness={0.2} clearcoat={0.6} clearcoatRoughness={0.25} envMapIntensity={1.2} />
        </mesh>
      ))}
      <ModeloGerado />
    </group>
  );
}
