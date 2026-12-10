import { NextResponse } from "next/server";
import { SlidingWindowLimiter, clientIp, isSameOrigin } from "@/lib/security";

/**
 * Porta de entrada genérica para rotas POST com JSON (usada por /api/estudio e /api/imagem):
 * origem (CSRF), tipo de conteúdo, limite de taxa por IP e global, corpo com teto rígido e JSON válido.
 * Cada rota cria seus próprios contadores com `criarPorteiro`.
 */
const TRUST_PROXY = () => process.env.VERCEL === "1" || process.env.MAXIMUS_TRUST_PROXY === "1";
export const SEM_CACHE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } as const;

export function falha(status: number, error: string, extra?: HeadersInit) {
  return NextResponse.json({ error }, { status, headers: { ...SEM_CACHE, ...extra } });
}

export function criarPorteiro(porIp: number, global: number, maxBytes: number) {
  const ip = new SlidingWindowLimiter(porIp, 60_000);
  const todos = new SlidingWindowLimiter(global, 60_000, 4);
  return async function entrada(req: Request): Promise<{ res: Response } | { json: unknown }> {
    if (!isSameOrigin(req.headers.get("origin"), req.headers.get("host"), req.headers.get("sec-fetch-site"))) return { res: falha(403, "Origem não permitida.") };
    if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return { res: falha(415, "Use application/json.") };
    const g = todos.check("all");
    const i = ip.check(clientIp(req.headers, TRUST_PROXY()));
    if (!g.ok || !i.ok) return { res: falha(429, "Muitas requisições. Aguarde um instante.", { "Retry-After": String(Math.max(g.retryAfterSec, i.retryAfterSec)) }) };
    if (Number(req.headers.get("content-length") ?? 0) > maxBytes) return { res: falha(413, "Pedido grande demais.") };
    let raw = "";
    try {
      const reader = req.body?.getReader();
      const partes: Uint8Array[] = [];
      let tam = 0;
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        tam += value.byteLength;
        if (tam > maxBytes) {
          await reader.cancel();
          return { res: falha(413, "Pedido grande demais.") };
        }
        partes.push(value);
      }
      raw = new TextDecoder().decode(Buffer.concat(partes));
    } catch {
      return { res: falha(400, "Pedido inválido.") };
    }
    try {
      return { json: JSON.parse(raw) };
    } catch {
      return { res: falha(400, "JSON inválido.") };
    }
  };
}

export const soPost = (allow = "POST") => () => falha(405, "Método não permitido.", { Allow: allow });

/** Portaria para rotas GET (consulta de estado, download): origem e limite de taxa, sem corpo. */
export function criarPorteiroGet(porIp: number, global: number) {
  const ip = new SlidingWindowLimiter(porIp, 60_000);
  const todos = new SlidingWindowLimiter(global, 60_000, 4);
  return function entrada(req: Request): Response | null {
    if (!isSameOrigin(req.headers.get("origin"), req.headers.get("host"), req.headers.get("sec-fetch-site"))) return falha(403, "Origem não permitida.");
    const g = todos.check("all");
    const i = ip.check(clientIp(req.headers, TRUST_PROXY()));
    if (!g.ok || !i.ok) return falha(429, "Muitas requisições. Aguarde um instante.", { "Retry-After": String(Math.max(g.retryAfterSec, i.retryAfterSec)) });
    return null;
  };
}

export const soGet = () => () => falha(405, "Método não permitido.", { Allow: "GET" });
