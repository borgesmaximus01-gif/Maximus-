import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import type { Obj } from "@/lib/studio";

function geometria(forma: Obj["forma"]): THREE.BufferGeometry {
  switch (forma) {
    case "cubo": return new THREE.BoxGeometry(1, 1, 1);
    case "esfera": return new THREE.SphereGeometry(0.5, 40, 28);
    case "cilindro": return new THREE.CylinderGeometry(0.4, 0.4, 1, 36);
    case "cone": return new THREE.ConeGeometry(0.5, 1, 36);
    case "toro": return new THREE.TorusGeometry(0.4, 0.15, 20, 48);
    case "plano": return new THREE.BoxGeometry(1, 0.05, 1);
  }
}

function montar(objs: Obj[]): THREE.Scene {
  const cena = new THREE.Scene();
  objs.forEach((o, i) => {
    const m = new THREE.Mesh(geometria(o.forma), new THREE.MeshStandardMaterial({ color: o.cor, roughness: 0.45, metalness: 0.15 }));
    m.name = `${o.forma}-${i + 1}`;
    m.position.set(...o.pos);
    if (o.forma === "plano") m.scale.set(o.esc * 2, 1, o.esc * 2);
    else if (o.forma === "toro") {
      m.scale.setScalar(o.esc * 1.2);
      m.rotation.x = Math.PI / 2;
    } else m.scale.setScalar(o.esc);
    cena.add(m);
  });
  return cena;
}

/** Desenha a cena fora da tela, de um ângulo que enquadra tudo, e devolve um PNG 1280x800. */
export async function exportarPng(objs: Obj[]): Promise<Blob> {
  const cena = montar(objs);
  const caixa = new THREE.Box3().setFromObject(cena);
  const centro = caixa.getCenter(new THREE.Vector3());
  const raio = Math.max(caixa.getSize(new THREE.Vector3()).length() / 2, 0.8);
  cena.background = new THREE.Color("#04101c");
  const grade = new THREE.GridHelper(Math.ceil(raio * 4), Math.ceil(raio * 4) * 2, "#4fd8ff", "#16384f");
  grade.position.y = caixa.min.y - 0.001;
  cena.add(grade);
  cena.add(new THREE.HemisphereLight("#cfeaff", "#0b1a28", 1.1));
  const sol = new THREE.DirectionalLight("#ffffff", 2.2);
  sol.position.set(centro.x + raio * 2, centro.y + raio * 3, centro.z + raio * 2);
  cena.add(sol);

  const cam = new THREE.PerspectiveCamera(40, 1280 / 800, 0.1, 200);
  const dist = raio / Math.sin(THREE.MathUtils.degToRad(40) / 2) * 0.68;
  cam.position.copy(centro).add(new THREE.Vector3(0.75, 0.55, 1).normalize().multiplyScalar(dist));
  cam.lookAt(centro);

  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 800;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setSize(1280, 800, false);
  try {
    r.render(cena, cam);
    return await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("sem imagem"))), "image/png"));
  } finally {
    r.dispose();
    r.forceContextLoss();
  }
}

/** Monta a cena em memória (não usa o palco) e exporta. Só o próprio usuário recebe o arquivo, no navegador. */
export async function exportarCena(objs: Obj[], fmt: "obj" | "glb"): Promise<Blob> {
  const cena = montar(objs);
  if (fmt === "obj") return new Blob([new OBJExporter().parse(cena)], { type: "text/plain" });
  const buf = (await new GLTFExporter().parseAsync(cena, { binary: true })) as ArrayBuffer;
  return new Blob([buf], { type: "model/gltf-binary" });
}
