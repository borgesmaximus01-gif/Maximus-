import { NextResponse } from "next/server";
import { think } from "@/lib/brain";
import { CRITIQUE_PROMPT, buildSystemPrompt } from "@/lib/modes";
import { RESEARCH_ADDENDUM, isResearch } from "@/lib/research";
import {
  ChatRequestSchema,
  LIMITS,
  SlidingWindowLimiter,
  clientIp,
  isSameOrigin,
  sanitizeRequest,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const perIp = new SlidingWindowLimiter(Number(process.env.MAXIMUS_RATE_IP) || 20, 60_000);
const global = new SlidingWindowLimiter(Number(process.env.MAXIMUS_RATE_GLOBAL) || 300, 60_000, 4);

const BASE = process.env.MAXIMUS_LLM_BASE_URL || "https://ai-gateway.vercel.sh/v1";
const MODEL = process.env.MAXIMUS_MODEL || "anthropic/claude-sonnet-4.5";

/** Na Vercel os cabeçalhos de IP são definidos pela plataforma. Fora dela, só com MAXIMUS_TRUST_PROXY=1. */
const TRUST_PROXY = process.env.VERCEL === "1" || process.env.MAXIMUS_TRUST_PROXY === "1";

const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } as const;

function fail(status: number, error: string, extra?: HeadersInit) {
  return NextResponse.json({ error }, { status, headers: { ...NO_STORE, ...extra } });
}

export async function POST(req: Request) {
  /* 1. Origem (CSRF) */
  if (!isSameOrigin(req.headers.get("origin"), req.headers.get("host"), req.headers.get("sec-fetch-site"))) {
    return fail(403, "Origem não permitida.");
  }

  /* 2. Tipo de conteúdo */
  const ct = req.headers.get("content-type") ?? "";
  if (!ct.toLowerCase().startsWith("application/json")) return fail(415, "Use application/json.");

  /* 3. Limite de taxa (por IP e global) */
  const ip = clientIp(req.headers, TRUST_PROXY);
  const g = global.check("all");
  const i = perIp.check(ip);
  if (!g.ok || !i.ok) {
    const retry = Math.max(g.retryAfterSec, i.retryAfterSec);
    return fail(429, "Muitas requisições. Aguarde um instante.", { "Retry-After": String(retry) });
  }

  /* 4. Corpo com limite rígido de tamanho (não confia em Content-Length) */
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > LIMITS.bodyBytes) return fail(413, "Mensagem grande demais.");
  let raw: string;
  try {
    raw = await readLimited(req, LIMITS.bodyBytes);
  } catch {
    return fail(413, "Mensagem grande demais.");
  }

  /* 5. Validação estrita */
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail(400, "JSON inválido.");
  }
  const parsed = ChatRequestSchema.safeParse(json);
  if (!parsed.success) return fail(400, "Requisição inválida.");
  const body = sanitizeRequest(parsed.data);
  if (body.messages.length === 0 || body.messages[body.messages.length - 1].role !== "user") {
    return fail(400, "A última mensagem deve ser do usuário.");
  }

  /* 6. Filtro local de segurança (crise e injeção) sempre roda primeiro */
  const local = think(body);
  if (local.flag) return ok({ text: local.text, source: "local", flag: local.flag, profilePatch: local.profilePatch });

  /* 7. LLM (se configurado); cai para o cérebro local em qualquer falha */
  const key = process.env.AI_GATEWAY_API_KEY;
  if (key) {
    try {
      const text = await askModel(key, body);
      if (text) return ok({ text, source: "llm", profilePatch: local.profilePatch });
    } catch {
      /* segue para o cérebro local */
    }
  }
  return ok({ text: local.text, source: "local", profilePatch: local.profilePatch });
}

function ok(data: { text: string; source: "llm" | "local"; flag?: string; profilePatch?: unknown }) {
  return NextResponse.json(data, { headers: NO_STORE });
}

/** Qualquer outro método é recusado. */
export async function GET() {
  return fail(405, "Método não permitido.", { Allow: "POST" });
}
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;

async function readLimited(req: Request, max: number): Promise<string> {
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

type Msg = { role: "system" | "user" | "assistant"; content: string };

async function chatOnce(key: string, messages: Msg[], signal: AbortSignal, maxTokens: number): Promise<string> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, temperature: 0.6, messages }),
  });
  if (!res.ok) throw new Error(`upstream ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content;
  return typeof text === "string" ? text.slice(0, 4000).trim() : "";
}

/**
 * Raciocínio em duas etapas: o modelo escreve um rascunho, critica o próprio rascunho
 * (conta, realismo, segurança) e entrega a versão final. Se a revisão falhar, vale o rascunho.
 */
async function askModel(key: string, body: ReturnType<typeof sanitizeRequest>): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);
  try {
    const ultima = body.messages[body.messages.length - 1]?.content ?? "";
    const sistema = buildSystemPrompt(body.mode, body.profile, body.goals, { agente: body.agente, agenda: body.agenda, agora: body.agora }) + (isResearch(ultima) ? `\n\n${RESEARCH_ADDENDUM}` : "");
    const base: Msg[] = [{ role: "system", content: sistema }, ...body.messages];
    const draft = await chatOnce(key, base, ctrl.signal, 700);
    if (!draft) return "";
    try {
      const final = await chatOnce(key, [...base, { role: "assistant", content: draft }, { role: "user", content: CRITIQUE_PROMPT }], ctrl.signal, 600);
      return final || draft;
    } catch {
      return draft;
    }
  } finally {
    clearTimeout(timer);
  }
}
