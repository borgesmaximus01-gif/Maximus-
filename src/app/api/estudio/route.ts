import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { DESCRICAO_MAX, extrairCena, mensagensEstudio } from "@/lib/estudioia";
import { conversarUmaVez } from "@/lib/llmstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Estúdio 3D por IA: { descricao } -> { objetos } já validados. Sem chave do modelo, responde 503 com a explicação. */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_ESTUDIO) || 6, 60, 2_000);
const Corpo = z.object({ descricao: z.string().trim().min(3).max(DESCRICAO_MAX) }).strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, `Descreva o objeto em 3 a ${DESCRICAO_MAX} caracteres.`);

  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key) return falha(503, "A IA não está configurada neste servidor. Use os comandos em português, como “monte uma casa” ou “crie um cubo vermelho”.");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 40_000);
  try {
    const texto = await conversarUmaVez(key, mensagensEstudio(p.data.descricao), ctrl.signal, 1500);
    const objetos = extrairCena(texto);
    if (!objetos.length) return falha(502, "A IA não devolveu uma cena que eu consiga montar. Tente descrever de outro jeito.");
    return NextResponse.json({ objetos }, { headers: SEM_CACHE });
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
