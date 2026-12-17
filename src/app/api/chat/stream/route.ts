import { CRITIQUE_PROMPT, PENSAR_PRIMEIRO, buildSystemPrompt } from "@/lib/modes";
import { RESEARCH_ADDENDUM, isResearch } from "@/lib/research";
import { NO_STORE, fail, prepararChat } from "@/lib/chatguard";
import { conversarEmFluxo, llmConfig } from "@/lib/llmstream";
import { ErroProvedor, avisoDoErro } from "@/lib/cerebroia";
import { cerebroUnico, coletar, conselhoDosCabecalhos, debaterVozes, deveReunir, mensagensSintese, reunirVozes, rotuloDe, type Voz } from "@/lib/conselho";
import { executarMax } from "@/lib/nucleo/orquestrador";
import { analisarIntencao, pelomenos } from "@/lib/nucleo/intencao";
import { ehAgenteDoEcossistema } from "@/lib/nucleo/agentes";
import { chaveMetrica } from "@/lib/nucleo/metricas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Modelos que pensam fundo (Nemotron Ultra, Kimi) levam bem mais de 45 s.
export const maxDuration = 120;

/*
 * Conversa em fluxo (NDJSON, uma linha JSON por evento):
 *   {"t":"e","n":"rascunho"|"revisao"}   etapa que começou
 *   {"t":"r","s":"…"}                    raciocínio enviado pelo provedor (só se ele enviar)
 *   {"t":"d","s":"…"}                    texto do rascunho (aparece no painel "Como pensei")
 *   {"t":"v","n":"Nome","s":"…"}         resposta de um modelo do conselho de IAs (painel "Como pensei")
 *   {"t":"a","s":"…"}                    texto da resposta final, aos poucos
 *   {"t":"fim","text":"…","source":"llm"|"local","flag"?,"aviso"?,"profilePatch"?}   sempre o último evento
 *   "aviso": por que o modelo não respondeu (chave recusada, limite grátis, modelo inexistente); nunca inclui a chave.
 * Mesma porta de entrada do /api/chat (origem, taxa, tamanho, schema, filtro de crise e injeção).
 */

const MAX_RASCUNHO = 3000;
const MAX_FINAL = 4000;
/** Rascunho curto já é a resposta: pular a revisão economiza tempo e o limite grátis do provedor. */
const CURTO = 450;

type Evento = Record<string, unknown>;

export async function POST(req: Request) {
  const pre = await prepararChat(req);
  if ("res" in pre) return pre.res;
  const { body, local } = pre;

  // O conselho de IAs (várias chaves grátis) ou o cérebro de um modelo só do usuário têm prioridade sobre a chave do servidor.
  const un = cerebroUnico(req.headers);
  const proprio = un === "invalido" ? ("invalido" as const) : un?.proprio ? un : null;
  const key = un && un !== "invalido" ? un.key : undefined;
  const cfg = un && un !== "invalido" ? un.cfg : llmConfig();
  const cons = conselhoDosCabecalhos(req.headers);
  const conselho = cons && cons !== "invalido" ? cons : null;
  // Modelos que pensam (Nemotron, GPT-OSS, Gemini) gastam parte do teto em raciocínio: no cérebro próprio o teto é maior.
  const teto = (n: number) => (proprio && proprio !== "invalido" ? n * 3 : n);
  const enc = new TextEncoder();
  const ctrl = new AbortController(); // se o navegador fechar a conexão, a chamada ao modelo é cancelada
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      ctrl.abort();
    },
    async start(ctl) {
      const emit = (e: Evento) => {
        try {
          ctl.enqueue(enc.encode(JSON.stringify(e) + "\n"));
        } catch {
          /* conexão já fechada */
        }
      };
      const fimLocal = (aviso?: string) => emit({ t: "fim", text: local.text, source: "local", ...(local.flag ? { flag: local.flag } : {}), ...(aviso ? { aviso } : {}), profilePatch: local.profilePatch });
      try {
        if (local.flag || local.exato) return fimLocal(); // crise ou conta exata: o cérebro local responde
        if (proprio === "invalido") return fimLocal("A configuração da IA está fora do formato. Salve de novo em Conexões → Conselho de IAs.");
        if (!key) return fimLocal();

        const timer = setTimeout(() => ctrl.abort(), 110_000);
        try {
          const ultima = body.messages[body.messages.length - 1]?.content ?? "";
          const sistema = buildSystemPrompt(body.mode, body.profile, body.goals, { agente: body.agente, agenda: body.agenda, agora: body.agora, memoria: body.memoria, ultima }) + (isResearch(ultima) ? `\n\n${RESEARCH_ADDENDUM}` : "") + `\n\n${PENSAR_PRIMEIRO}`;
          const base = [{ role: "system" as const, content: sistema }, ...body.messages];

          // Núcleo do Max: pedido que pede planejamento (vários passos, várias áreas, indireto ou sensível) é entendido,
          // planejado, delegado a agentes, auditado pelo Honor e consolidado em uma resposta. Se falhar, segue o caminho antigo.
          const intencao = analisarIntencao(ultima);
          if (proprio && pelomenos(intencao.complexidade, "media")) {
            const unica: Voz | null = !conselho && proprio.membro ? { rotulo: rotuloDe(proprio.membro.p, proprio.membro.m), key: proprio.key, cfg: proprio.cfg, membro: proprio.membro } : null;
            const vozes = conselho ? conselho.vozes : unica ? [unica] : [];
            if (vozes.length) {
              try {
                emit({ t: "e", n: "plano" });
                const r = await executarMax({
                  pedido: ultima,
                  base,
                  vozes,
                  juiz: conselho ? conselho.juiz : vozes[0],
                  membros: vozes.map((v) => v.membro),
                  vozDe: (m) => vozes.find((v) => v.membro.p === m.p && v.membro.m === m.m),
                  metricas: conselho?.metricas ?? {},
                  emit,
                  deps: {
                    chamar: (v, msgs, max, prazo) => coletar(v, msgs, ctrl.signal, teto(max), prazo),
                    fluxo: (v, msgs, max) => conversarEmFluxo(v.key, msgs, ctrl.signal, teto(max), v.cfg),
                    memoria: (ag, tarefa) => (ehAgenteDoEcossistema(ag) ? (body.notas?.[ag] ?? []).slice(0, 4) : []).filter(() => tarefa.length > 0),
                  },
                });
                const aviso = r.relatorio.avisos.length ? r.relatorio.avisos.slice(0, 2).join("; ") : undefined;
                return emit({ t: "fim", text: r.texto, source: "llm", ...(aviso ? { aviso: aviso.slice(0, 200) } : {}), notas: r.notas, max: { complexidade: r.relatorio.complexidade, chamadas: r.relatorio.chamadas, estrategia: r.relatorio.estrategia, agentes: r.relatorio.agentes.map((a) => a.id) }, profilePatch: local.profilePatch });
              } catch {
                if (ctrl.signal.aborted) return fimLocal();
                /* o núcleo falhou: segue para o conselho ou o modelo único */
              }
            }
          }

          // Conselho: vários modelos respondem juntos e o juiz escreve a resposta final.
          if (conselho && deveReunir(conselho, ultima)) {
            emit({ t: "e", n: "conselho" });
            // Com debate, a primeira rodada tem menos tempo para sobrar à segunda e à síntese.
            const r1 = await reunirVozes(conselho, base, ctrl.signal, teto(1000), (r) => emit({ t: "v", n: r.rotulo, s: r.texto.slice(0, 1500) }), conselho.debate ? 45_000 : 65_000, 10_000, (v, ok, ms, e) => emit({ t: "m", k: chaveMetrica(v.cfg.base, v.cfg.model), ok, ms, ...(ok ? {} : { status: e instanceof ErroProvedor ? e.status : 0, ...(e instanceof Error && e.message === "vazio" ? { vazio: true } : {}) }) }));
            const erros = r1.erros;
            let respostas = r1.respostas;
            if (!respostas.length) return fimLocal(avisoDoErro(erros[0]));
            if (conselho.debate && respostas.length > 1) {
              emit({ t: "e", n: "debate" });
              respostas = await debaterVozes(conselho, base, respostas, ctrl.signal, teto(800), (r) => emit({ t: "v", n: `${r.rotulo} (revisão)`, s: r.texto.slice(0, 1500) }), 30_000);
            }
            const aviso = respostas.length < conselho.vozes.length ? `${respostas.length} de ${conselho.vozes.length} IAs do conselho responderam.` : undefined;
            let texto = respostas[0].texto; // se a síntese falhar, vale a voz do juiz (ou a primeira que respondeu)
            if (respostas.length > 1) {
              emit({ t: "e", n: "sintese" });
              let final = "";
              try {
                for await (const p of conversarEmFluxo(conselho.juiz.key, mensagensSintese(base, respostas), ctrl.signal, teto(900), conselho.juiz.cfg)) {
                  if (p.k === "r") emit({ t: "r", s: p.s.slice(0, 600) });
                  else if (final.length < MAX_FINAL) {
                    const s = p.s.slice(0, MAX_FINAL - final.length);
                    final += s;
                    emit({ t: "a", s });
                  }
                }
              } catch {
                /* o juiz falhou: vale a melhor resposta individual */
              }
              if (final.trim()) texto = final.trim();
              else emit({ t: "a", s: texto });
            } else emit({ t: "a", s: texto });
            return emit({ t: "fim", text: texto.slice(0, MAX_FINAL), source: "llm", ...(aviso ? { aviso } : {}), profilePatch: local.profilePatch });
          }

          // Etapa 1: rascunho (vai para o painel de raciocínio).
          emit({ t: "e", n: "rascunho" });
          let rascunho = "";
          let pensouAntes = false;
          const t0 = Date.now();
          const km = chaveMetrica(cfg.base, cfg.model);
          try {
            for await (const p of conversarEmFluxo(key, base, ctrl.signal, teto(1000), cfg)) {
              if (p.k === "r") {
                pensouAntes = true;
                emit({ t: "r", s: p.s.slice(0, 600) });
              } else if (rascunho.length < MAX_RASCUNHO) {
                const s = p.s.slice(0, MAX_RASCUNHO - rascunho.length);
                rascunho += s;
                emit({ t: "d", s });
              }
            }
          } catch (e) {
            if (proprio && !ctrl.signal.aborted) emit({ t: "m", k: km, ok: false, ms: Date.now() - t0, status: e instanceof ErroProvedor ? e.status : 0 });
            throw e;
          }
          rascunho = rascunho.trim();
          if (proprio) emit({ t: "m", k: km, ok: rascunho.length > 0, ms: Date.now() - t0, ...(rascunho ? {} : { vazio: true }) });
          if (!rascunho) return fimLocal(proprio ? "O modelo respondeu vazio. Tente outro modelo em Conexões → Conselho de IAs." : undefined);

          // Rascunho curto, ou de um modelo que já raciocinou antes de responder: é a resposta, sem segunda chamada
          // (poupa tempo e o limite grátis do provedor, e não arrisca estragar uma resposta que já foi pensada).
          if (rascunho.length < CURTO || pensouAntes) {
            emit({ t: "a", s: rascunho });
            return emit({ t: "fim", text: rascunho, source: "llm", profilePatch: local.profilePatch });
          }

          // Etapa 2: o modelo critica o rascunho e entrega a versão final, que é transmitida como a resposta.
          emit({ t: "e", n: "revisao" });
          let final = "";
          try {
            for await (const p of conversarEmFluxo(key, [...base, { role: "assistant", content: rascunho }, { role: "user", content: CRITIQUE_PROMPT }], ctrl.signal, teto(600), cfg)) {
              if (p.k === "r") emit({ t: "r", s: p.s.slice(0, 600) });
              else if (final.length < MAX_FINAL) {
                const s = p.s.slice(0, MAX_FINAL - final.length);
                final += s;
                emit({ t: "a", s });
              }
            }
          } catch {
            /* a revisão falhou: vale o rascunho */
          }
          const texto = (final.trim() || rascunho).slice(0, MAX_FINAL);
          emit({ t: "fim", text: texto, source: "llm", profilePatch: local.profilePatch });
        } catch (e) {
          fimLocal(avisoDoErro(e));
        } finally {
          clearTimeout(timer);
        }
      } finally {
        try {
          ctl.close();
        } catch {
          /* já fechado */
        }
      }
    },
  });

  return new Response(stream, { headers: { ...NO_STORE, "Content-Type": "application/x-ndjson; charset=utf-8" } });
}

/** Qualquer outro método é recusado. */
export async function GET() {
  return fail(405, "Método não permitido.", { Allow: "POST" });
}
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
