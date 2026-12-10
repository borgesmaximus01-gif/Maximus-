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

/** Monta a cena em memória (não usa o palco) e exporta. Só o próprio usuário recebe o arquivo, no navegador. */
export async function exportarCena(objs: Obj[], fmt: "obj" | "glb"): Promise<Blob> {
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
  if (fmt === "obj") return new Blob([new OBJExporter().parse(cena)], { type: "text/plain" });
  const buf = (await new GLTFExporter().parseAsync(cena, { binary: true })) as ArrayBuffer;
  return new Blob([buf], { type: "model/gltf-binary" });
}
