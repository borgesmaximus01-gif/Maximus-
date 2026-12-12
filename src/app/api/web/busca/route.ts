import { NextResponse } from "next/server";
import { SEM_CACHE, criarPorteiroGet, falha, soGet } from "@/lib/apiguard";
import { BuscaQuery, mapearWikipedia, wikiUrl } from "@/lib/web/busca";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Busca por assunto: GET ?q=&lang=pt|en -> [{ titulo, trecho, url }] da Wikipédia (API pública oficial).
 * O host é fixo (pt|en.wikipedia.org); só o texto da busca vem do usuário, e vai codificado.
 * Para ler um resultado, o cliente chama POST /api/web com a url.
 */
const entrada = criarPorteiroGet(Number(process.env.MAXIMUS_RATE_WEB) || 12, 120);

export async function GET(req: Request) {
  const barrado = entrada(req);
  if (barrado) return barrado;
  if (process.env.MAXIMUS_WEB === "0") return falha(503, "A leitura da web está desligada neste servidor.");
  const sp = new URL(req.url).searchParams;
  for (const k of sp.keys()) if (k !== "q" && k !== "lang") return falha(400, "Parâmetro desconhecido.");
  const p = BuscaQuery.safeParse(Object.fromEntries(sp));
  if (!p.success) return falha(400, "Escreva o assunto (2 a 120 caracteres).");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8_000);
  try {
    const res = await fetch(wikiUrl(p.data.lang, p.data.q), { signal: ctrl.signal, redirect: "error", headers: { Accept: "application/json", "User-Agent": "maximus-leitor/1.0 (leitor pessoal)" } });
    if (!res.ok) return falha(502, "A Wikipédia não respondeu agora.");
    const texto = await res.text();
    if (texto.length > 600_000) return falha(502, "Resposta grande demais.");
    return NextResponse.json({ resultados: mapearWikipedia(JSON.parse(texto), p.data.lang) }, { headers: SEM_CACHE });
  } catch {
    return falha(502, "Não consegui falar com a Wikipédia agora.");
  } finally {
    clearTimeout(timer);
  }
}

export const POST = soGet();
export const PUT = POST;
export const PATCH = POST;
export const DELETE = POST;
