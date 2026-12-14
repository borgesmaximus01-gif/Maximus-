import { NextResponse } from "next/server";
import { CRITIQUE_PROMPT, PENSAR_PRIMEIRO, buildSystemPrompt } from "@/lib/modes";
import { RESEARCH_ADDENDUM, isResearch } from "@/lib/research";
import type { sanitizeRequest } from "@/lib/security";
import { NO_STORE, fail, prepararChat } from "@/lib/chatguard";
import { semPensamento } from "@/lib/pensamento";
import { ErroProvedor, avisoDoErro } from "@/lib/cerebroia";
import { aplicarRegime, regimeDoCabecalho } from "@/lib/regime";
import { candidatosDeJuiz, cerebroUnico, conselhoDosCabecalhos, conselhoFullPower, debaterVozes, deveReunir, mensagensSintese, nomeReal, reunirVozes, rotearConselho, type ConselhoServidor } from "@/lib/conselho";
import { preVoo, profundidade } from "@/lib/cognicao/profundidade";
import { ajustarHistorico, orcamentoMinimo, textoParaTarefa } from "@/lib/contexto";
import { DICA_TAREFA, classificarTarefa } from "@/lib/modelos";
import { conversarUmaVez } from "@/lib/llmstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const PROVEDOR_DA_BASE = (base: string) => (/openrouter/.test(base) ? "openrouter" : /nvidia/.test(base) ? "nvidia" : /groq/.test(base) ? "groq" : /googleapis/.test(base) ? "gemini" : /trycloudflare/.test(base) ? "kaggle" : /cloudflare/.test(base) ? "cloudflare" : /mistral/.test(base) ? "mistral" : "provedor");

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
  const regime = regimeDoCabecalho(req.headers);
  // Full Power no conselho do servidor: trio de 1T + todos os Nemotron com chave (quem configurou o próprio conselho mantém o seu)
  const fp = regime === "fullpower" && cons && cons !== "invalido" && cons.origem === "ambiente" ? conselhoFullPower() : null;
  const conselho = fp ?? (cons && cons !== "invalido" ? aplicarRegime(cons, regime) : null);
  const cfg: Cfg | null = un ? { base: un.cfg.base, model: un.cfg.model, extra: un.cfg.extra, key: un.key, proprio: un.proprio } : null;
  let aviso: string | undefined;
  if (cfg) {
    try {
      const r = await askModel(cfg, body, conselho);
      if (r.text) return ok({ text: r.text, source: "llm", modelos: r.modelos, profilePatch: local.profilePatch });
    } catch (e) {
      aviso = cfg.proprio ? avisoDoErro(e) : undefined; // sem a chave do usuário, cai para o cérebro local em silêncio
    }
  }
  return ok({ text: local.text, source: "local", profilePatch: local.profilePatch, ...(aviso ? { aviso } : {}) });
}

function ok(data: { text: string; source: "llm" | "local"; flag?: string; profilePatch?: unknown; aviso?: string; modelos?: string[] }) {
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
      redirect: "error",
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
async function askModel(cfg: Cfg, body: ReturnType<typeof sanitizeRequest>, conselhoBase: ConselhoServidor | null): Promise<{ text: string; modelos: string[] }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 110_000);
  try {
    const ultima = body.messages[body.messages.length - 1]?.content ?? "";
    const paraTarefa = textoParaTarefa(body.messages);
    const tarefa = classificarTarefa(paraTarefa);
    const conselho = conselhoBase ? rotearConselho(conselhoBase, paraTarefa, body.competencia).conselho : null;
    const sistema = buildSystemPrompt(body.mode, body.profile, body.goals, { agente: body.agente, agenda: body.agenda, agora: body.agora, memoria: body.memoria, projeto: body.projeto, ultima }) + (isResearch(ultima) ? `\n\n${RESEARCH_ADDENDUM}` : "") + `\n\n${PENSAR_PRIMEIRO}` + (DICA_TAREFA[tarefa] ? `\n\n${DICA_TAREFA[tarefa]}` : "") + (preVoo(profundidade(ultima)) ? `\n\n${preVoo(profundidade(ultima))}` : "");
    const destinos = conselho ? [conselho.juiz, ...conselho.vozes, ...conselho.reservas].map((v) => v.cfg.base) : [cfg.base];
    const base: Msg[] = ajustarHistorico<Msg>([{ role: "system", content: sistema }, ...body.messages], orcamentoMinimo(destinos));
    if (conselho && deveReunir(conselho, ultima)) {
      // Vários modelos respondem juntos; o juiz confere e escreve a resposta final.
      const r1 = await reunirVozes(conselho, base, ctrl.signal, 3000, undefined, conselho.debate ? 45_000 : 65_000);
      let respostas = r1.respostas;
      if (!respostas.length) throw r1.erros[0] ?? new Error("sem resposta");
      if (conselho.debate && respostas.length > 1) respostas = await debaterVozes(conselho, base, respostas, ctrl.signal, 2400, undefined, 30_000);
      const quem = respostas.map((r) => r.modelo);
      if (respostas.length === 1) return { text: respostas[0].texto.slice(0, 4000), modelos: quem };
      // juiz com fallback: se cair, a próxima voz que respondeu escreve a síntese
      for (const j of candidatosDeJuiz(conselho, respostas)) {
        try {
          const final = await conversarUmaVez(j.key, mensagensSintese(base, respostas), ctrl.signal, 2700, 4000, j.cfg);
          if (final) return { text: final, modelos: [...quem, `juiz: ${nomeReal(j)}`] };
        } catch {
          /* tenta o próximo */
        }
      }
      return { text: respostas[0].texto.slice(0, 4000), modelos: quem };
    }
    // Sem reunião: o juiz responde; se ele cair, uma voz do conselho (ou reserva) assume.
    const tentativas: Cfg[] = conselhoBase ? [conselhoBase.juiz, ...conselhoBase.vozes.filter((v) => v !== conselhoBase.juiz), ...conselhoBase.reservas].map((v) => ({ base: v.cfg.base, model: v.cfg.model, extra: v.cfg.extra, key: v.key, proprio: true })) : [cfg];
    let c = tentativas[0];
    let draft = "";
    for (const [i, t] of tentativas.entries()) {
      c = t;
      try {
        draft = await chatOnce(t, base, ctrl.signal, 1000);
      } catch (e) {
        if (i === tentativas.length - 1 || ctrl.signal.aborted) throw e;
        continue;
      }
      if (draft) break;
    }
    const nome = conselhoBase ? `${PROVEDOR_DA_BASE(c.base)} · ${c.model}` : c.proprio ? c.model : "servidor";
    if (!draft) return { text: "", modelos: [] };
    if (draft.length < 450) return { text: draft, modelos: [nome] }; // rascunho curto já é a resposta
    try {
      const final = await chatOnce(c, [...base, { role: "assistant", content: draft }, { role: "user", content: CRITIQUE_PROMPT }], ctrl.signal, 600);
      return { text: final || draft, modelos: [nome] };
    } catch {
      return { text: draft, modelos: [nome] };
    }
  } finally {
    clearTimeout(timer);
  }
}
