"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ELEMENTOS, type Corpo, type ModeloAtlas, type V3 } from "@/lib/atlas";

type Hover = (label: string | null) => void;
const v = (p: V3) => new THREE.Vector3(...p);

/** Peça interativa: passar o mouse ou tocar identifica a peça (alimenta a legenda do painel). */
function peca(onHover: Hover, label: string) {
  return {
    onPointerOver: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onHover(label);
    },
    onPointerDown: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onHover(label);
    },
    onPointerOut: () => onHover(null),
  };
}

function Bastao({ a, b, raio, cor, label, onHover }: { a: THREE.Vector3; b: THREE.Vector3; raio: number; cor: string; label: string; onHover: Hover }) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const pos = a.clone().addScaledVector(dir, 0.5);
  return (
    <mesh position={pos} quaternion={q} {...peca(onHover, label)}>
      <cylinderGeometry args={[raio, raio, dir.length(), 14]} />
      <meshStandardMaterial color={cor} roughness={0.45} metalness={0.15} />
    </mesh>
  );
}

function Molecula({ corpo, onHover }: { corpo: Extract<Corpo, { tipo: "molecula" }>; onHover: Hover }) {
  return (
    <group>
      {corpo.atomos.map((a, i) => {
        const e = ELEMENTOS[a.el];
        return (
          <mesh key={i} position={a.p} {...peca(onHover, `${a.el} · ${e.nome}`)}>
            <sphereGeometry args={[e.raio * 0.5, 32, 24]} />
            <meshStandardMaterial color={e.cor} roughness={0.35} metalness={0.15} />
          </mesh>
        );
      })}
      {corpo.ligacoes.map((l, i) => {
        const A = v(corpo.atomos[l.a].p);
        const B = v(corpo.atomos[l.b].p);
        const dir = new THREE.Vector3().subVectors(B, A);
        const lado = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
        const desloc = l.ordem === 1 ? [0] : l.ordem === 2 ? [-0.09, 0.09] : [-0.13, 0, 0.13];
        const nome = l.ordem === 1 ? "simples" : l.ordem === 2 ? "dupla" : "tripla";
        return desloc.map((o, k) => (
          <Bastao key={`${i}-${k}`} a={A.clone().addScaledVector(lado, o)} b={B.clone().addScaledVector(lado, o)} raio={0.07} cor="#9a9da5" label={`Ligação ${nome} · ${dir.length().toFixed(2).replace(".", ",")} Å`} onHover={onHover} />
        ));
      })}
    </group>
  );
}

const COR_BASE: Record<string, string> = { A: "#5aa469", T: "#d8a03f", G: "#3f6fd8", C: "#d84a3f" };
function Dna({ corpo, onHover }: { corpo: Extract<Corpo, { tipo: "dna" }>; onHover: Hover }) {
  const tubos = useMemo(() => [corpo.fita1, corpo.fita2].map((f) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(f.map(v)), 200, 0.9, 10)), [corpo]);
  return (
    <group>
      {tubos.map((g, i) => (
        <mesh key={i} geometry={g} {...peca(onHover, "Esqueleto de açúcar-fosfato")}>
          <meshStandardMaterial color="#c9a45c" roughness={0.4} metalness={0.2} />
        </mesh>
      ))}
      {corpo.pares.map((p, i) => {
        const A = v(corpo.fita1[i]);
        const B = v(corpo.fita2[i]);
        const meio = A.clone().lerp(B, 0.5);
        return [
          [A, p[0]],
          [B, p[1]],
        ].map(([from, base], k) => <Bastao key={`${i}-${k}`} a={from as THREE.Vector3} b={meio} raio={0.7} cor={COR_BASE[base as string]} label={`Base ${base} · par ${p[0]}–${p[1]}`} onHover={onHover} />);
      })}
    </group>
  );
}

function Solar({ corpo, onHover }: { corpo: Extract<Corpo, { tipo: "solar" }>; onHover: Hover }) {
  const pivots = useRef<THREE.Group[]>([]);
  useFrame((_, dt) => {
    corpo.planetas.forEach((p, i) => {
      if (pivots.current[i]) pivots.current[i].rotation.y += (Math.min(dt, 0.05) * 0.6) / p.periodo;
    });
  });
  return (
    <group>
      <mesh {...peca(onHover, "Sol")}>
        <sphereGeometry args={[1.6, 48, 32]} />
        <meshBasicMaterial color="#f2c45a" toneMapped={false} />
      </mesh>
      {corpo.planetas.map((p, i) => {
        const r = 3 + i * 1.6;
        return (
          <group key={p.nome}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <ringGeometry args={[r - 0.01, r + 0.01, 128]} />
              <meshBasicMaterial color="#5b6b7a" side={THREE.DoubleSide} />
            </mesh>
            <group ref={(el) => void (el && (pivots.current[i] = el))} rotation={[0, i * 1.3, 0]}>
              <mesh position={[r, 0, 0]} {...peca(onHover, `${p.nome} · período de ${String(p.periodo).replace(".", ",")} ano(s)`)}>
                <sphereGeometry args={[p.tamanho, 32, 24]} />
                <meshStandardMaterial color={p.cor} roughness={0.5} />
                {p.nome === "Saturno" && (
                  <mesh rotation={[(75 * Math.PI) / 180, 0, 0]}>
                    <ringGeometry args={[p.tamanho * 1.3, p.tamanho * 2.1, 64]} />
                    <meshBasicMaterial color="#cdb27a" side={THREE.DoubleSide} transparent opacity={0.7} />
                  </mesh>
                )}
              </mesh>
            </group>
          </group>
        );
      })}
    </group>
  );
}

function Platao({ onHover }: { onHover: Hover }) {
  const g = useRef<THREE.Group>(null!);
  const solidos: [string, () => THREE.BufferGeometry][] = [
    ["Tetraedro · V4 A6 F4", () => new THREE.TetrahedronGeometry(1)],
    ["Cubo · V8 A12 F6", () => new THREE.BoxGeometry(1.15, 1.15, 1.15)],
    ["Octaedro · V6 A12 F8", () => new THREE.OctahedronGeometry(1)],
    ["Dodecaedro · V20 A30 F12", () => new THREE.DodecahedronGeometry(1)],
    ["Icosaedro · V12 A30 F20", () => new THREE.IcosahedronGeometry(1)],
  ];
  const geos = useMemo(() => solidos.map(([, f]) => f()), []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => g.current.children.forEach((c) => ((c.rotation.y += Math.min(dt, 0.05) * 0.5), (c.rotation.x += Math.min(dt, 0.05) * 0.2))));
  return (
    <group ref={g}>
      {solidos.map(([label], i) => (
        <mesh key={label} geometry={geos[i]} position={[(i - 2) * 2.6, 0, 0]} {...peca(onHover, label)}>
          <meshStandardMaterial color="#15293a" metalness={0.3} roughness={0.5} transparent opacity={0.85} />
          <lineSegments geometry={new THREE.EdgesGeometry(geos[i])}>
            <lineBasicMaterial color="#9be8ff" />
          </lineSegments>
        </mesh>
      ))}
    </group>
  );
}

function Superficie({ onHover }: { onHover: Hover }) {
  const geo = useMemo(() => {
    const S = 80;
    const L = Math.PI * 2;
    const g = new THREE.PlaneGeometry(2 * L, 2 * L, S, S);
    const p = g.attributes.position;
    const cores: number[] = [];
    const lo = new THREE.Color("#0c2b40");
    const hi = new THREE.Color("#f2b544");
    for (let i = 0; i < p.count; i++) {
      const z = Math.sin(p.getX(i)) * Math.cos(p.getY(i));
      p.setZ(i, z * 1.5);
      const c = lo.clone().lerp(hi, (z + 1) / 2);
      cores.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(cores, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group rotation={[-Math.PI / 2, 0, 0]}>
      <mesh geometry={geo} {...peca(onHover, "f(x, y) = sen(x)·cos(y)")}>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.6} />
      </mesh>
      <lineSegments geometry={useMemo(() => new THREE.WireframeGeometry(geo), [geo])}>
        <lineBasicMaterial color="#4fd8ff" transparent opacity={0.14} />
      </lineSegments>
    </group>
  );
}

/** Renderiza um modelo do Atlas, já na escala certa para a cena. */
export default function AtlasModel({ modelo, onHover }: { modelo: ModeloAtlas; onHover: Hover }) {
  const k = 3.45 / modelo.dist;
  const c = modelo.corpo;
  return (
    <group scale={k} position={[0, c.tipo === "superficie" ? -0.2 : 0, 0]}>
      {c.tipo === "molecula" && <Molecula corpo={c} onHover={onHover} />}
      {c.tipo === "dna" && <Dna corpo={c} onHover={onHover} />}
      {c.tipo === "solar" && <Solar corpo={c} onHover={onHover} />}
      {c.tipo === "platao" && <Platao onHover={onHover} />}
      {c.tipo === "superficie" && <Superficie onHover={onHover} />}
    </group>
  );
}
