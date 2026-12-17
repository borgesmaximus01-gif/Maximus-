import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { ACOES } from "@/lib/nucleo/agentes";
import { donoAutorizado, emitirBilhete } from "@/lib/nucleo/aprovacao";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Emite o bilhete de aprovação de UMA ação de um agente (ver lib/nucleo/aprovacao.ts). Só o dono, com o token
 * `x-maximus-dono` igual a MAXIMUS_DONO_TOKEN no servidor. Sem as variáveis configuradas, recusa tudo (falha fechada).
 * O bilhete é amarrado ao agente, à ação e ao conteúdo exato, vale 5 minutos e um uso.
 */
const entrada = criarPorteiro(10, 60, 8_000);
const Corpo = z.object({ agente: z.string().max(20), acao: z.enum(ACOES), params: z.unknown() }).strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  if (!donoAutorizado(req.headers)) return falha(403, "Só o dono pode aprovar.");
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Pedido inválido.");
  const bilhete = await emitirBilhete({ agente: p.data.agente, acao: p.data.acao, params: p.data.params });
  if (!bilhete) return falha(409, "Esta ação não pede aprovação ou a aprovação não está configurada no servidor.");
  return NextResponse.json({ bilhete, validadeSegundos: 300 }, { headers: { "Cache-Control": "no-store" } });
}
export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
