import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { COOKIE, DURACAO_S, criarSessao, modo, tokenConfere } from "@/lib/acesso";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Login do dono: troca MAXIMUS_DONO_TOKEN por um cookie de sessão. Limite de 5 tentativas por minuto por IP. */
const entrada = criarPorteiro(5, 30, 2_000);
const Corpo = z.object({ token: z.string().min(1).max(200) }).strict();

export async function POST(req: Request) {
  const m = modo();
  if (m === "aberto") return falha(404, "Acesso privado não está ligado.");
  if (m === "mal-configurado") return falha(503, "Acesso privado ligado sem segredo configurado.");
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success || !tokenConfere(p.data.token, process.env.MAXIMUS_DONO_TOKEN!)) return falha(401, "Token recusado.");
  const valor = await criarSessao(process.env.MAXIMUS_SESSAO_SEGREDO!);
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(COOKIE, valor, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: DURACAO_S });
  return res;
}
export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
