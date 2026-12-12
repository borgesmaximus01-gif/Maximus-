import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { lerChaveKaggle } from "@/lib/cerebroia";
import { lerGlb } from "@/lib/geracao3d";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/*
 * Imagem -> modelo 3D (GLB) no nó Kaggle, que roda o TripoSR numa GPU grátis. POST { chave, imagem_base64 } -> { glb_base64 }.
 * A chave `ENDEREÇO|TOKEN` passa pela mesma validação de SSRF das outras rotas do nó. O GLB devolvido é conferido (magic "glTF" e tamanho)
 * antes de sair daqui. Sem nó, sem TripoSR ou com falha, a rota diz o motivo: nunca devolve um modelo inventado.
 * NÃO verificado num nó real nesta sessão (sem rede para o Kaggle/Hugging Face).
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_3D) || 4, 20, 5 * 1024 * 1024);
const Corpo = z.object({ chave: z.string().regex(/^[\x21-\x7e]{8,200}$/), imagem_base64: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/).min(100).max(4_200_000) }).strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Pedido inválido: envie a chave do nó e uma imagem PNG/JPEG de até 3 MiB.");
  const no = lerChaveKaggle(p.data.chave);
  if (!no) return falha(400, "Endereço ou token do nó fora do formato.");
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 290_000);
  try {
    const r = await fetch(`${no.url}/maximus/3d`, {
      method: "POST",
      signal: ctrl.signal,
      redirect: "error",
      headers: { Authorization: `Bearer ${no.token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ imagem_base64: p.data.imagem_base64 }),
    });
    if (r.status === 401 || r.status === 403) return falha(401, "O nó recusou o token.");
    if (r.status === 501) return falha(501, "Este nó não tem o TripoSR instalado.");
    const txt = await r.text();
    if (txt.length > 40_000_000) return falha(502, "Resposta do nó grande demais.");
    let j: unknown;
    try {
      j = JSON.parse(txt);
    } catch {
      return falha(502, "O nó respondeu algo que não entendi.");
    }
    if (!r.ok) {
      const msg = (j as { error?: unknown })?.error;
      return falha(502, typeof msg === "string" ? msg.slice(0, 160) : "O nó não conseguiu gerar o modelo.");
    }
    const glb = lerGlb(j);
    if (!glb) return falha(502, "O nó devolveu um arquivo que não é um GLB válido.");
    return NextResponse.json({ glb_base64: glb, gerador: "triposr" }, { headers: SEM_CACHE });
  } catch {
    return falha(504, "O nó não respondeu a tempo.");
  } finally {
    clearTimeout(t);
  }
}

export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
