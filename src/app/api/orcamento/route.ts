import { NextResponse } from "next/server";
import { SEM_CACHE, criarPorteiroGet, soGet } from "@/lib/apiguard";
import { painel } from "@/lib/orcamento";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Contadores reais do orçamento do servidor (nunca inclui chaves). Com o portão de acesso ligado, só o dono chega aqui. */
const entrada = criarPorteiroGet(30, 120);

export async function GET(req: Request) {
  const bloqueio = entrada(req);
  if (bloqueio) return bloqueio;
  return NextResponse.json(painel(), { headers: SEM_CACHE });
}
export const POST = soGet();
