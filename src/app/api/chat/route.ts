import { NextResponse } from "next/server";
import { CRITIQUE_PROMPT, buildSystemPrompt } from "@/lib/modes";
import { RESEARCH_ADDENDUM, isResearch } from "@/lib/research";
import type { sanitizeRequest } from "@/lib/security";
import { NO_STORE, fail, prepararChat } from "@/lib/chatguard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE = process.env.MAXIMUS_LLM_BASE_URL || "https://ai-gateway.vercel.sh/v1";
const MODEL = process.env.MAXIMUS_MODEL || "anthropic/claude-sonnet-4.5";

export async function POST(req: Request) {
  const pre = await prepararChat(req);
  if ("res" in pre) return pre.res;
  const { body, local } = pre;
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
    const sistema = buildSystemPrompt(body.mode, body.profile, body.goals, { agente: body.agente, agenda: body.agenda, agora: body.agora, memoria: body.memoria, ultima }) + (isResearch(ultima) ? `\n\n${RESEARCH_ADDENDUM}` : "");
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
