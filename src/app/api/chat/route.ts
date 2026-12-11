import { NextResponse } from "next/server";
import { CRITIQUE_PROMPT, PENSAR_PRIMEIRO, buildSystemPrompt } from "@/lib/modes";
import { RESEARCH_ADDENDUM, isResearch } from "@/lib/research";
import type { sanitizeRequest } from "@/lib/security";
import { NO_STORE, fail, prepararChat } from "@/lib/chatguard";
import { semPensamento } from "@/lib/pensamento";
import { ErroProvedor, avisoDoErro } from "@/lib/cerebroia";
import { cerebroUnico, conselhoDosCabecalhos, debaterVozes, deveReunir, mensagensSintese, modeloParaPergunta, reunirVozes, type ConselhoServidor } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Cfg = { base: string; model: string; key: string; proprio: boolean; extra?: Record<string, unknown> };

export async function POST(req: Request) {
  const pre = await prepararChat(req);
  if ("res" in pre) return pre.res;
  const { body, local } = pre;
  if (local.flag || local.exato) return ok({ text: local.text, source: "local", flag: local.flag, profilePatch: local.profilePatch });

  /* 7. LLM (se configurado); cai para o cérebro local em qualquer falha */
  const un = cerebroUnico(req.headers);
  if (un === "invalido") return ok({ text: local.text, source: "local", profilePatch: local.profilePatch, aviso: "A configuração da IA está fora do formato. Salve de novo em Conexões → Conselho de IAs." });
  const cons = conselhoDosCabecalhos(req.headers);
  const conselho = cons && cons !== "invalido" ? cons : null;
  const cfg: Cfg | null = un ? { base: un.cfg.base, model: un.cfg.model, extra: un.cfg.extra, key: un.key, proprio: un.proprio } : null;
  let aviso: string | undefined;
  if (cfg) {
    try {
      const text = await askModel(cfg, body, conselho);
      if (text) return ok({ text, source: "llm", profilePatch: local.profilePatch });
    } catch (e) {
      aviso = cfg.proprio ? avisoDoErro(e) : undefined; // sem a chave do usuário, cai para o cérebro local em silêncio
    }
  }
  return ok({ text: local.text, source: "local", profilePatch: local.profilePatch, ...(aviso ? { aviso } : {}) });
}

function ok(data: { text: string; source: "llm" | "local"; flag?: string; profilePatch?: unknown; aviso?: string }) {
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

async function chatOnce(c: Cfg, messages: Msg[], signal: AbortSignal, maxTokens: number): Promise<string> {
  const envia = (extra?: Record<string, unknown>) =>
    fetch(`${c.base}/chat/completions`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.key}` },
      body: JSON.stringify({ ...extra, model: c.model, max_tokens: c.proprio ? maxTokens * 3 : maxTokens, temperature: 0.6, messages }),
    });
  let res = await envia(c.extra);
  if (res.status === 400 && c.extra && Object.keys(c.extra).length) res = await envia(); // o provedor não aceitou o pedido de raciocínio
  if (!res.ok) throw new ErroProvedor(res.status);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content;
  return typeof text === "string" ? semPensamento(text).slice(0, 4000) : "";
}

/**
 * Raciocínio em duas etapas: o modelo escreve um rascunho, critica o próprio rascunho
 * (conta, realismo, segurança) e entrega a versão final. Se a revisão falhar, vale o rascunho.
 */
async function askModel(cfg: Cfg, body: ReturnType<typeof sanitizeRequest>, conselho: ConselhoServidor | null): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 110_000);
  try {
    const ultima = body.messages[body.messages.length - 1]?.content ?? "";
    const sistema = buildSystemPrompt(body.mode, body.profile, body.goals, { agente: body.agente, agenda: body.agenda, agora: body.agora, memoria: body.memoria, ultima }) + (isResearch(ultima) ? `\n\n${RESEARCH_ADDENDUM}` : "") + `\n\n${PENSAR_PRIMEIRO}`;
    const base: Msg[] = [{ role: "system", content: sistema }, ...body.messages];
    if (conselho && deveReunir(conselho, ultima)) {
      // Vários modelos respondem juntos; o juiz confere e escreve a resposta final.
      const r1 = await reunirVozes(conselho, base, ctrl.signal, 3000, undefined, conselho.debate ? 45_000 : 65_000);
      let respostas = r1.respostas;
      if (!respostas.length) throw r1.erros[0] ?? new Error("sem resposta");
      if (conselho.debate && respostas.length > 1) respostas = await debaterVozes(conselho, base, respostas, ctrl.signal, 2400, undefined, 30_000);
      if (respostas.length === 1) return respostas[0].texto.slice(0, 4000);
      try {
        const final = await conversarUmaVez(conselho.juiz.key, mensagensSintese(base, respostas), ctrl.signal, 2700, 4000, conselho.juiz.cfg);
        return final || respostas[0].texto.slice(0, 4000);
      } catch {
        return respostas[0].texto.slice(0, 4000);
      }
    }
    // Roteamento por complexidade e cadeia de reserva entre provedores (conselho do ambiente).
    const rota = modeloParaPergunta({ key: cfg.key, cfg: { base: cfg.base, model: cfg.model, extra: cfg.extra } }, conselho, ultima);
    const cadeia: Cfg[] = [{ ...cfg, base: rota.cfg.base, model: rota.cfg.model, key: rota.key, extra: rota.cfg.extra }];
    if (conselho?.origem === "ambiente") for (const v of [conselho.juiz, ...conselho.vozes]) if (!cadeia.some((c) => c.model === v.cfg.model)) cadeia.push({ base: v.cfg.base, model: v.cfg.model, key: v.key, extra: v.cfg.extra, proprio: true });
    let draft = "";
    let usado = cadeia[0];
    for (let n = 0; n < cadeia.length && !draft; n++) {
      try {
        draft = await chatOnce(cadeia[n], base, ctrl.signal, 1000);
        usado = cadeia[n];
      } catch (e) {
        if (n === cadeia.length - 1) throw e;
      }
    }
    if (!draft) return "";
    if (draft.length < 450) return draft; // rascunho curto já é a resposta
    try {
      const final = await chatOnce(usado, [...base, { role: "assistant", content: draft }, { role: "user", content: CRITIQUE_PROMPT }], ctrl.signal, 600);
      return final || draft;
    } catch {
      return draft;
    }
  } finally {
    clearTimeout(timer);
  }
}
