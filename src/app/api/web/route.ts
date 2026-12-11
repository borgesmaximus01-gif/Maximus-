import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { ErroLeitor, lerPagina } from "@/lib/web/leitor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Leitor da web: { url } -> { url, titulo, texto, links }.
 * O servidor busca a página por você (o navegador não pode: a CSP só permite falar com o próprio site) e devolve SÓ TEXTO.
 * Segurança em src/lib/web/leitor.ts: só internet pública, DNS fixado, redirecionamentos revalidados, teto de tamanho e tempo.
 * MAXIMUS_WEB=0 desliga a rota.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_WEB) || 12, 120, 3_000);
const Corpo = z.object({ url: z.string().trim().min(4).max(2000) }).strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  if (process.env.MAXIMUS_WEB === "0") return falha(503, "A leitura da web está desligada neste servidor.");
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Informe o endereço de uma página.");
  try {
    const pg = await lerPagina(p.data.url);
    return NextResponse.json({ url: pg.url, titulo: pg.titulo, texto: pg.texto, links: pg.links }, { headers: SEM_CACHE });
  } catch (err) {
    if (err instanceof ErroLeitor) return falha(err.status, err.message);
    return falha(502, "Não consegui ler essa página agora.");
  }
}

export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
