import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { cerebroUnico } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";
import { interpretarPedido, lerCursoJson, mensagensDaAula } from "@/lib/aulaIA";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Aula sob medida: { pedido } -> { curso }. Usa o modelo do usuário; sem IA configurada responde 503 e a tela mostra as aulas prontas. */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_AULA) || 4, 40, 4_000);
const Corpo = z.object({ pedido: z.string().min(2).max(300) }).strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Pedido inválido.");

  const un = cerebroUnico(req.headers);
  if (un === "invalido") return falha(400, "A configuração da IA está fora do formato. Salve de novo em Conexões → Conselho de IAs.");
  if (!un) return falha(503, "A IA não está configurada. As aulas prontas funcionam sem ela; para aulas sob medida, configure em Conexões → Conselho de IAs.");

  const pedido = interpretarPedido(p.data.pedido);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 110_000);
  try {
    const msgs = mensagensDaAula(pedido);
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const texto = await conversarUmaVez(un.key, msgs, ctrl.signal, un.proprio ? 12_000 : 7_000, 40_000, un.cfg);
      const curso = lerCursoJson(texto, pedido);
      if (curso) return NextResponse.json({ curso, pedido }, { headers: SEM_CACHE });
    }
    return falha(502, "A IA devolveu uma aula fora do formato. Tente de novo.");
  } catch {
    return falha(502, "A IA não respondeu agora. Tente de novo em instantes.");
  } finally {
    clearTimeout(timer);
  }
}

export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
