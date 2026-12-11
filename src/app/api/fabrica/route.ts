import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { cerebroUnico } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";
import { TAREFAS, TOKENS, limparDados, mensagensDaFabrica } from "@/lib/fabrica/ia";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

/** Fábrica do Império: { tarefa, dados } -> { texto }. Usa o modelo principal do usuário; sem IA configurada, responde 503 e a tela usa os modelos prontos. */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_FABRICA) || 8, 80, 24_000);
const Corpo = z.object({ tarefa: z.enum(TAREFAS), dados: z.record(z.string().max(20), z.string().max(6_000)) }).strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success || Object.keys(p.data.dados).length > 14) return falha(400, "Pedido inválido.");

  const un = cerebroUnico(req.headers);
  if (un === "invalido") return falha(400, "A configuração da IA está fora do formato. Salve de novo em Conexões → Conselho de IAs.");
  if (!un) return falha(503, "A IA não está configurada. Os modelos prontos da Fábrica funcionam sem ela; para escrever com IA, configure em Conexões → Conselho de IAs.");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 80_000);
  try {
    const msgs = mensagensDaFabrica(p.data.tarefa, limparDados(p.data.dados));
    const t = TOKENS[p.data.tarefa];
    const texto = await conversarUmaVez(un.key, msgs, ctrl.signal, un.proprio ? t * 2 : t, 12_000, un.cfg);
    if (!texto.trim()) return falha(502, "A IA não devolveu texto. Tente de novo.");
    return NextResponse.json({ texto }, { headers: SEM_CACHE });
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
