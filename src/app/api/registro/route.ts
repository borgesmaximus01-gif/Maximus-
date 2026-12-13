import { NextResponse } from "next/server";
import { SEM_CACHE, criarPorteiroGet, soGet } from "@/lib/apiguard";
import { NAO_IDENTIFICADOS, REGISTRO, disponibilidade } from "@/lib/registroModelos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Registro de modelos e quais este servidor consegue chamar agora (só se a chave existe; nunca devolve chaves). */
const entrada = criarPorteiroGet(30, 120);

export async function GET(req: Request) {
  const bloqueio = entrada(req);
  if (bloqueio) return bloqueio;
  const disp = new Map(disponibilidade().map((d) => [d.id, d]));
  return NextResponse.json(
    { modelos: REGISTRO.map((r) => ({ ...r, disponibilidade: disp.get(r.id) })), naoIdentificados: NAO_IDENTIFICADOS },
    { headers: SEM_CACHE },
  );
}
export const POST = soGet();
