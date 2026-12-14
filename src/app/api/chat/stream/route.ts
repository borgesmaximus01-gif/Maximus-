import { CRITIQUE_PROMPT, PENSAR_PRIMEIRO, buildSystemPrompt } from "@/lib/modes";
import { RESEARCH_ADDENDUM, isResearch } from "@/lib/research";
import { NO_STORE, fail, prepararChat } from "@/lib/chatguard";
import { conversarEmFluxo, llmConfig } from "@/lib/llmstream";
import { ErroProvedor, avisoDoErro } from "@/lib/cerebroia";
import { candidatosDeJuiz, cerebroUnico, conselhoDosCabecalhos, debaterVozes, deveReunir, mensagensSintese, nomeReal, reunirVozes, rotearConselho, type Voz } from "@/lib/conselho";
import { preVoo, profundidade } from "@/lib/cognicao/profundidade";
import { ajustarHistorico, orcamentoMinimo, textoParaTarefa } from "@/lib/contexto";
import { DICA_TAREFA, ROTULO_TAREFA, classificarTarefa, ordenarPorTarefa } from "@/lib/modelos";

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
 *   {"t":"fb","de":"…","para":"…","motivo":"…"}   fallback: uma voz caiu e outra assumiu (nomes reais: provedor · modelo)
 *   "modelos": quem de fato respondeu (provedor · modelo); "tarefa": como a pergunta foi classificada.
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
  const conselhoBase = cons && cons !== "invalido" ? cons : null;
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
          const paraTarefa = textoParaTarefa(body.messages);
          const tarefa = classificarTarefa(paraTarefa);
          const { conselho } = conselhoBase ? rotearConselho(conselhoBase, paraTarefa, body.competencia) : { conselho: null };
          const sistema = buildSystemPrompt(body.mode, body.profile, body.goals, { agente: body.agente, agenda: body.agenda, agora: body.agora, memoria: body.memoria, projeto: body.projeto, ultima }) + (isResearch(ultima) ? `\n\n${RESEARCH_ADDENDUM}` : "") + `\n\n${PENSAR_PRIMEIRO}` + (DICA_TAREFA[tarefa] ? `\n\n${DICA_TAREFA[tarefa]}` : "") + (preVoo(profundidade(ultima)) ? `\n\n${preVoo(profundidade(ultima))}` : "");
          const destinos = conselho ? [conselho.juiz, ...conselho.vozes, ...conselho.reservas].map((v) => v.cfg.base) : [cfg.base];
          const base = ajustarHistorico([{ role: "system" as const, content: sistema }, ...body.messages], orcamentoMinimo(destinos));

          // Conselho: vários modelos respondem juntos e o juiz escreve a resposta final.
          if (conselho && deveReunir(conselho, ultima)) {
            emit({ t: "e", n: "conselho" });
            // Com debate, a primeira rodada tem menos tempo para sobrar à segunda e à síntese.
            const r1 = await reunirVozes(conselho, base, ctrl.signal, teto(1000), (r) => emit({ t: "v", n: r.rotulo, s: r.texto.slice(0, 1500) }), conselho.debate ? 45_000 : 65_000, 10_000, (t) => emit({ t: "fb", ...t }));
            const erros = r1.erros;
            const trocas = [...r1.trocas];
            let respostas = r1.respostas;
            if (!respostas.length) return fimLocal(avisoDoErro(erros[0]));
            if (conselho.debate && respostas.length > 1) {
              emit({ t: "e", n: "debate" });
              respostas = await debaterVozes(conselho, base, respostas, ctrl.signal, teto(800), (r) => emit({ t: "v", n: `${r.rotulo} (revisão)`, s: r.texto.slice(0, 1500) }), 30_000);
            }
            const aviso = respostas.length < conselho.vozes.length ? `${respostas.length} de ${conselho.vozes.length} IAs do conselho responderam.` : undefined;
            let texto = respostas[0].texto; // se todos os juízes falharem, vale a melhor resposta individual
            let escreveu: string[] = respostas.map((r) => r.modelo);
            if (respostas.length > 1) {
              emit({ t: "e", n: "sintese" });
              let final = "";
              // Se o juiz cair, a próxima voz que respondeu assume a síntese (e a troca é registrada).
              const juizes = candidatosDeJuiz(conselho, respostas);
              for (const [i, j] of juizes.entries()) {
                try {
                  for await (const p of conversarEmFluxo(j.key, mensagensSintese(base, respostas), ctrl.signal, teto(900), j.cfg)) {
                    if (p.k === "r") emit({ t: "r", s: p.s.slice(0, 600) });
                    else if (final.length < MAX_FINAL) {
                      const s = p.s.slice(0, MAX_FINAL - final.length);
                      final += s;
                      emit({ t: "a", s });
                    }
                  }
                } catch {
                  /* este juiz falhou */
                }
                if (final.trim()) {
                  escreveu = [...escreveu, `juiz: ${nomeReal(j)}`];
                  break;
                }
                const prox = juizes[i + 1];
                if (prox && !ctrl.signal.aborted) {
                  const t = { de: nomeReal(j), para: nomeReal(prox), motivo: "juiz sem resposta" };
                  trocas.push(t);
                  emit({ t: "fb", ...t });
                }
              }
              if (final.trim()) texto = final.trim();
              else emit({ t: "a", s: texto });
            } else emit({ t: "a", s: texto });
            return emit({ t: "fim", text: texto.slice(0, MAX_FINAL), source: "llm", ...(aviso ? { aviso } : {}), modelos: escreveu, tarefa: ROTULO_TAREFA[tarefa], ...(trocas.length ? { trocas } : {}), profilePatch: local.profilePatch });
          }

          // Etapa 1: rascunho (vai para o painel de raciocínio).
          emit({ t: "e", n: "rascunho" });
          let rascunho = "";
          let pensouAntes = false;
          // Quem responde: o juiz (ou, em conversa rápida com roteamento, a voz mais ágil). Se cair, a próxima assume, com aviso.
          const candidatos: { key: string; cfg: typeof cfg; nome: string }[] = conselho
            ? (() => {
                const todas: Voz[] = [conselho.juiz, ...conselho.vozes.filter((v) => v !== conselho.juiz), ...conselho.reservas];
                const ord = conselho.rotear && tarefa === "rapido" ? ordenarPorTarefa(todas, "rapido") : todas;
                return (ord.length ? ord : todas).map((v) => ({ key: v.key, cfg: v.cfg, nome: nomeReal(v) }));
              })()
            : [{ key: key!, cfg, nome: proprio ? cfg.model : "servidor" }];
          const trocas1: { de: string; para: string; motivo: string }[] = [];
          let quem = candidatos[0];
          for (const [i, c] of candidatos.entries()) {
            quem = c;
            try {
              for await (const p of conversarEmFluxo(c.key, base, ctrl.signal, teto(1000), c.cfg)) {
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
              // Só troca de modelo se este ainda não escreveu nada e o usuário não cancelou.
              const prox = candidatos[i + 1];
              if (rascunho.trim() || ctrl.signal.aborted || !prox) throw e;
              const t = { de: c.nome, para: prox.nome, motivo: e instanceof ErroProvedor && e.status === 429 ? "limite grátis" : "provedor indisponível" };
              trocas1.push(t);
              emit({ t: "fb", ...t });
              pensouAntes = false;
              continue;
            }
            if (rascunho.trim()) break;
            const prox = candidatos[i + 1];
            if (!prox) break;
            const t = { de: c.nome, para: prox.nome, motivo: "resposta vazia" };
            trocas1.push(t);
            emit({ t: "fb", ...t });
          }
          const key1 = quem.key;
          const cfg1 = quem.cfg;
          const meta = { modelos: [quem.nome], tarefa: ROTULO_TAREFA[tarefa], ...(trocas1.length ? { trocas: trocas1 } : {}) };
          rascunho = rascunho.trim();
          if (!rascunho) return fimLocal(proprio ? "O modelo respondeu vazio. Tente outro modelo em Conexões → Conselho de IAs." : undefined);

          // Rascunho curto, ou de um modelo que já raciocinou antes de responder: é a resposta, sem segunda chamada
          // (poupa tempo e o limite grátis do provedor, e não arrisca estragar uma resposta que já foi pensada).
          if (rascunho.length < CURTO || pensouAntes) {
            emit({ t: "a", s: rascunho });
            return emit({ t: "fim", text: rascunho, source: "llm", ...meta, profilePatch: local.profilePatch });
          }

          // Etapa 2: o modelo critica o rascunho e entrega a versão final, que é transmitida como a resposta.
          emit({ t: "e", n: "revisao" });
          let final = "";
          try {
            for await (const p of conversarEmFluxo(key1, [...base, { role: "assistant", content: rascunho }, { role: "user", content: CRITIQUE_PROMPT }], ctrl.signal, teto(600), cfg1)) {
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
          emit({ t: "fim", text: texto, source: "llm", ...meta, profilePatch: local.profilePatch });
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
