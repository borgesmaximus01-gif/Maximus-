import { NextResponse } from "next/server";
import { SEM_CACHE, criarPorteiroGet, soGet } from "@/lib/apiguard";
import { medirServidor } from "@/lib/nucleo/capacidadeServidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const entrada = criarPorteiroGet(20, 60);

/** Medição real deste servidor neste instante. Não devolve variáveis de ambiente nem segredos. */
export async function GET(req: Request) {
  const bloqueio = entrada(req);
  if (bloqueio) return bloqueio;
  return NextResponse.json({ servidor: await medirServidor() }, { headers: SEM_CACHE });
}
export const POST = soGet();
