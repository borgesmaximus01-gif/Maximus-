import { NextResponse } from "next/server";
import { BooksQuerySchema, buildQuery, iaUrl, mapResponse } from "@/lib/books";
import { SlidingWindowLimiter, clientIp, isSameOrigin } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const perIp = new SlidingWindowLimiter(Number(process.env.MAXIMUS_RATE_BOOKS) || 30, 60_000);
const global = new SlidingWindowLimiter(300, 60_000, 4);
const TRUST_PROXY = process.env.VERCEL === "1" || process.env.MAXIMUS_TRUST_PROXY === "1";
const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } as const;
const MAX_BYTES = 1_000_000;

/** Cache curto em memória: poupa o Internet Archive e acelera buscas repetidas. */
const cache = new Map<string, { t: number; data: unknown }>();
const TTL = 10 * 60_000;

function fail(status: number, error: string, extra?: HeadersInit) {
  return NextResponse.json({ error }, { status, headers: { ...NO_STORE, ...extra } });
}

export async function GET(req: Request) {
  if (!isSameOrigin(req.headers.get("origin"), req.headers.get("host"), req.headers.get("sec-fetch-site"))) {
    return fail(403, "Origem não permitida.");
  }
  const ip = clientIp(req.headers, TRUST_PROXY);
  const g = global.check("all");
  const i = perIp.check(ip);
  if (!g.ok || !i.ok) return fail(429, "Muitas buscas. Aguarde um instante.", { "Retry-After": String(Math.max(g.retryAfterSec, i.retryAfterSec)) });

  const sp = new URL(req.url).searchParams;
  const allowed = new Set(["q", "autor", "lang", "page"]);
  for (const k of sp.keys()) if (!allowed.has(k)) return fail(400, "Parâmetro desconhecido.");
  const parsed = BooksQuerySchema.safeParse(Object.fromEntries(sp));
  if (!parsed.success) return fail(400, "Busca inválida.");
  const query = buildQuery(parsed.data);
  if (!query) return fail(400, "Busca inválida.");

  const key = `${query}|${parsed.data.page}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return NextResponse.json(hit.data, { headers: { ...NO_STORE } });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8_000);
  try {
    // Host fixo (archive.org): nenhuma parte da URL vem do usuário além de parâmetros já saneados.
    const res = await fetch(iaUrl(query, parsed.data.page), { signal: ctrl.signal, redirect: "error", headers: { Accept: "application/json", "User-Agent": "maximus-app/1.0" } });
    if (!res.ok) return fail(502, "O Internet Archive não respondeu agora. Tente de novo em instantes.");
    const reader = res.body?.getReader();
    if (!reader) return fail(502, "Resposta vazia.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return fail(502, "Resposta grande demais.");
      }
      chunks.push(value);
    }
    const data = mapResponse(JSON.parse(new TextDecoder().decode(Buffer.concat(chunks))));
    if (!data) return fail(502, "Resposta inesperada do Internet Archive.");
    if (cache.size >= 200) cache.delete(cache.keys().next().value as string);
    cache.set(key, { t: Date.now(), data });
    return NextResponse.json(data, { headers: { ...NO_STORE } });
  } catch {
    return fail(502, "Não consegui falar com o Internet Archive agora.");
  } finally {
    clearTimeout(timer);
  }
}

export async function POST() {
  return fail(405, "Método não permitido.", { Allow: "GET" });
}
export const PUT = POST;
export const PATCH = POST;
export const DELETE = POST;
