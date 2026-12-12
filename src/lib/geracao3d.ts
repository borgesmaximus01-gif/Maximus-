/**
 * Imagem -> 3D pelo nó Kaggle (TripoSR). Aqui ficam a validação da imagem, a conferência do GLB devolvido e a chamada à rota
 * /api/no3d. Nada é simulado: sem nó, sem TripoSR ou com erro, a função devolve o motivo e nenhum modelo.
 */
export const MAX_IMAGEM_BYTES = 3 * 1024 * 1024;
export const MAX_GLB_BYTES = 24 * 1024 * 1024;

export function tipoDaImagem(b: Uint8Array): "png" | "jpeg" | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  return null;
}

/** Confere a resposta do nó: base64 que decodifica para um GLB (magic "glTF") dentro do limite. Devolve o base64 ou null. */
export function lerGlb(j: unknown): string | null {
  const b64 = (j as { glb_base64?: unknown } | null)?.glb_base64;
  if (typeof b64 !== "string" || b64.length < 8 || b64.length > Math.ceil((MAX_GLB_BYTES * 4) / 3) + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
  const cabeca = Buffer.from(b64.slice(0, 8), "base64");
  return cabeca.subarray(0, 4).toString("latin1") === "glTF" ? b64 : null;
}

export type Resultado3D = { ok: true; glb: Blob } | { ok: false; motivo: string };

function paraBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function gerarDeImagem(arquivo: Blob, chaveNo: string, buscar: typeof fetch = fetch): Promise<Resultado3D> {
  if (!chaveNo) return { ok: false, motivo: "Ligue o nó Kaggle primeiro (Conselho de IAs)." };
  if (arquivo.size > MAX_IMAGEM_BYTES) return { ok: false, motivo: "A imagem passa de 3 MiB." };
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!tipoDaImagem(bytes)) return { ok: false, motivo: "Use uma imagem PNG ou JPEG." };
  try {
    const r = await buscar("/api/no3d", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chave: chaveNo, imagem_base64: paraBase64(bytes) }) });
    const j = (await r.json().catch(() => null)) as { error?: unknown } | null;
    if (!r.ok) return { ok: false, motivo: typeof j?.error === "string" ? j.error : "Não consegui gerar o modelo." };
    const b64 = lerGlb(j);
    if (!b64) return { ok: false, motivo: "O nó devolveu um arquivo inválido." };
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return { ok: true, glb: new Blob([bin], { type: "model/gltf-binary" }) };
  } catch {
    return { ok: false, motivo: "Sem conexão com o servidor." };
  }
}
