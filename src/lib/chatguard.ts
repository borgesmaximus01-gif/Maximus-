import { NextResponse } from "next/server";
import { think } from "@/lib/brain";
import { ChatRequestSchema, LIMITS, SlidingWindowLimiter, clientIp, isSameOrigin, sanitizeRequest } from "@/lib/security";

/**
 * Porta de entrada compartilhada pelas rotas de conversa (/api/chat e /api/chat/stream):
 * origem (CSRF), tipo de conteúdo, limite de taxa, tamanho do corpo, validação estrita e filtro local de crise/injeção.
 * Os dois endpoints dividem os mesmos contadores de taxa.
 */
const perIp = new SlidingWindowLimiter(Number(process.env.MAXIMUS_RATE_IP) || 20, 60_000);
const global = new SlidingWindowLimiter(Number(process.env.MAXIMUS_RATE_GLOBAL) || 300, 60_000, 4);

/** Na Vercel os cabeçalhos de IP são definidos pela plataforma. Fora dela, só com MAXIMUS_TRUST_PROXY=1. */
const TRUST_PROXY = process.env.VERCEL === "1" || process.env.MAXIMUS_TRUST_PROXY === "1";

export const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } as const;

export function fail(status: number, error: string, extra?: HeadersInit) {
  return NextResponse.json({ error }, { status, headers: { ...NO_STORE, ...extra } });
}

export async function readLimited(req: Request, max: number): Promise<string> {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new Error("too large");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export type Preparado = { res: Response } | { body: ReturnType<typeof sanitizeRequest>; local: ReturnType<typeof think> };

export async function prepararChat(req: Request): Promise<Preparado> {
  /* 1. Origem (CSRF) */
  if (!isSameOrigin(req.headers.get("origin"), req.headers.get("host"), req.headers.get("sec-fetch-site"))) {
    return { res: fail(403, "Origem não permitida.") };
  }

  /* 2. Tipo de conteúdo */
  const ct = req.headers.get("content-type") ?? "";
  if (!ct.toLowerCase().startsWith("application/json")) return { res: fail(415, "Use application/json.") };

  /* 3. Limite de taxa (por IP e global) */
  const ip = clientIp(req.headers, TRUST_PROXY);
  const g = global.check("all");
  const i = perIp.check(ip);
  if (!g.ok || !i.ok) {
    const retry = Math.max(g.retryAfterSec, i.retryAfterSec);
    return { res: fail(429, "Muitas requisições. Aguarde um instante.", { "Retry-After": String(retry) }) };
  }

  /* 4. Corpo com limite rígido de tamanho (não confia em Content-Length) */
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > LIMITS.bodyBytes) return { res: fail(413, "Mensagem grande demais.") };
  let raw: string;
  try {
    raw = await readLimited(req, LIMITS.bodyBytes);
  } catch {
    return { res: fail(413, "Mensagem grande demais.") };
  }

  /* 5. Validação estrita */
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { res: fail(400, "JSON inválido.") };
  }
  const parsed = ChatRequestSchema.safeParse(json);
  if (!parsed.success) return { res: fail(400, "Requisição inválida.") };
  const body = sanitizeRequest(parsed.data);
  if (body.messages.length === 0 || body.messages[body.messages.length - 1].role !== "user") {
    return { res: fail(400, "A última mensagem deve ser do usuário.") };
  }

  /* 6. Filtro local de segurança (crise e injeção) sempre roda primeiro */
  return { body, local: think(body) };
}
