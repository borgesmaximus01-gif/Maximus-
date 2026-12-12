import { describe, expect, it } from "vitest";
import { gerarDeImagem, lerGlb, tipoDaImagem } from "../src/lib/geracao3d";

const png = () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(200).fill(1)])]);
const glb64 = Buffer.from("glTF\0\0\0\0\0\0\0\0\0\0\0\0").toString("base64");
const resp = (status: number, corpo: unknown) => (async () => new Response(JSON.stringify(corpo), { status })) as unknown as typeof fetch;

describe("imagem para 3D (nó Kaggle, rede simulada)", () => {
  it("reconhece PNG e JPEG pelos bytes, não pelo nome", () => {
    expect(tipoDaImagem(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5]))).toBe("png");
    expect(tipoDaImagem(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(tipoDaImagem(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
  it("só aceita GLB de verdade na resposta do nó", () => {
    expect(lerGlb({ glb_base64: glb64 })).toBe(glb64);
    expect(lerGlb({ glb_base64: Buffer.from("<html>nao-e-glb").toString("base64") })).toBeNull();
    expect(lerGlb({ glb_base64: "@@@" })).toBeNull();
    expect(lerGlb(null)).toBeNull();
  });
  it("devolve o GLB quando o servidor entrega, e o motivo quando não", async () => {
    const ok = await gerarDeImagem(png(), "https://a-b.trycloudflare.com|" + "t".repeat(30), resp(200, { glb_base64: glb64 }));
    expect(ok.ok).toBe(true);
    const sem = await gerarDeImagem(png(), "", resp(200, {}));
    expect(sem).toEqual({ ok: false, motivo: expect.stringContaining("nó Kaggle") });
    const erro = await gerarDeImagem(png(), "x", resp(501, { error: "Este nó não tem o TripoSR instalado." }));
    expect(erro).toEqual({ ok: false, motivo: "Este nó não tem o TripoSR instalado." });
    const ruim = await gerarDeImagem(new Blob(["texto"]), "x", resp(200, {}));
    expect(ruim.ok).toBe(false);
    const rede = await gerarDeImagem(png(), "x", (async () => { throw new Error("off"); }) as unknown as typeof fetch);
    expect(rede.ok).toBe(false);
  });
});
