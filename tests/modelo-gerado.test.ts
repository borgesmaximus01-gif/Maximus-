import { describe, expect, it, vi } from "vitest";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { assinarModeloGerado, definirModeloGerado, modeloGerado } from "../src/lib/modeloGerado";

/** GLB mínimo: uma cena com um nó vazio (sem buffers). */
function glbMinimo(): ArrayBuffer {
  const json = JSON.stringify({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: "vazio" }] });
  const j = new TextEncoder().encode(json + " ".repeat((4 - (json.length % 4)) % 4));
  const out = new ArrayBuffer(12 + 8 + j.length);
  const v = new DataView(out);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, out.byteLength, true);
  v.setUint32(12, j.length, true);
  v.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20).set(j);
  return out;
}

describe("modelo gerado no palco", () => {
  it("o carregador lê o GLB direto dos bytes, sem requisição", async () => {
    const g = await new GLTFLoader().parseAsync(glbMinimo().slice(0), "");
    expect(g.scene.children[0].name).toBe("vazio");
  });
  it("a memória avisa quem assinou", () => {
    const f = vi.fn();
    const sai = assinarModeloGerado(f);
    definirModeloGerado(glbMinimo());
    expect(modeloGerado()).not.toBeNull();
    expect(f).toHaveBeenCalledOnce();
    sai();
    definirModeloGerado(null);
    expect(f).toHaveBeenCalledOnce();
  });
});
