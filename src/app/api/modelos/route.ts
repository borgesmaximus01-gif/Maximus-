import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { PROV_IDS, baseEChave } from "@/lib/cerebroia";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { lerCatalogo } from "@/lib/modelos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Catálogo vivo: pergunta ao provedor, com a chave do próprio usuário, quais modelos ele oferece agora.
 * O endereço vem de uma lista fixa (o navegador escolhe só o NOME do provedor), a chave é só repassada e nada é guardado.
 * Resposta: no máximo 300 modelos de chat, já filtrados e com o nome validado.
 */
const porteiro = criarPorteiro(Number(process.env.MAXIMUS_RATE_MODELOS) || 12, 120, 2_000);
const Corpo = z.object({ p: z.enum(PROV_IDS), k: z.string().regex(/^[\x21-\x7e]{8,200}$/) }).strict();

export async function POST(req: Request) {
  const pre = await porteiro(req);
  if ("res" in pre) return pre.res;
  const c = Corpo.safeParse(pre.json);
  if (!c.success) return falha(400, "Pedido inválido.");
  const bc = baseEChave(c.data.p, c.data.k);
  if (!bc) return falha(400, "Chave fora do formato.");
  // O Cloudflare lista os modelos de texto num endereço próprio; os demais seguem o padrão OpenAI (/models).
  const url = c.data.p === "cloudflare" ? `${bc.base.replace(/\/ai\/v1$/, "")}/ai/models/search?task=Text%20Generation&per_page=100` : `${bc.base}/models`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { Authorization: `Bearer ${bc.key}`, Accept: "application/json" }, redirect: "error" });
    if (!r.ok) return falha(r.status === 401 || r.status === 403 ? 401 : 502, r.status === 401 || r.status === 403 ? "O provedor recusou a chave." : "O provedor não listou os modelos agora.");
    const texto = await r.text();
    if (texto.length > 3_000_000) return falha(502, "Lista grande demais.");
    let json: unknown;
    try {
      json = JSON.parse(texto);
    } catch {
      return falha(502, "Resposta do provedor fora do formato.");
    }
    const modelos = lerCatalogo(c.data.p, json).slice(0, 300);
    return NextResponse.json({ modelos, total: modelos.length }, { headers: SEM_CACHE });
  } catch {
    return falha(504, "O provedor demorou demais para listar os modelos.");
  } finally {
    clearTimeout(t);
  }
}
export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
