import { AGENTS } from "../agents";
import { think } from "../brain";
import { verificarCitacoes, type BibliotecaImperio, type Fonte } from "./bibliotecaImperio";
import { consolidarLocal, mensagemDaTarefa, promptDoAgente } from "./coordenacao";
import { ErroFerramenta, executarFerramenta, politica, type Autonomia, type CtxFerramenta, type RegistroFerramentas } from "./ferramentas";
import type { Analise } from "./intencao";
import { ErroSemModelo, type Llm } from "./llm";
import type { Memoria } from "./memoria";
import { extrairJson } from "./planejador";
import type { Traces } from "./traces";
import { RunSchema, type Pendencia, type Run, type Tarefa } from "./tipos";

/**
 * Executor agentic. Roda o grafo de tarefas por "ondas": tudo o que está pronto e é independente roda em paralelo (com teto),
 * cada tarefa com retentativas e espera crescente, ferramentas e modelos com prazo, e a rota de modelos como plano B.
 * Falha de uma etapa não derruba o resto: quem depende dela é marcado como "ignorada" (a síntese segue com o que há e diz
 * o que faltou). O que é arriscado para antes da execução e espera a aprovação. Depois de cada onda o estado inteiro é
 * entregue ao `aoCheckpoint`, e `retomar` continua de onde parou: nada refeito, nada perdido.
 */
export type EventoRun = { t: number; tipo: "plano" | "tarefa" | "retry" | "aprovacao" | "verificacao" | "modelo" | "info"; texto: string; tarefa?: string };

export type DepsExecutor = {
  registro: RegistroFerramentas;
  llm: Llm;
  memoria: Memoria;
  biblioteca: BibliotecaImperio;
  traces: Traces;
  autonomia: Autonomia;
  ferr?: Pick<CtxFerramenta, "arquivosRaiz" | "leitor" | "fetchImpl">;
  paralelismo?: number;
  /** tentativas por ferramenta/agente (padrão 3) */
  tentativas?: number;
  dormir?: (ms: number) => Promise<void>;
  agora?: () => number;
  aoEvento?: (e: EventoRun) => void;
  aoCheckpoint?: (run: Run) => void | Promise<void>;
  signal?: AbortSignal;
};

const novoId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const dormirPadrao = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function criarRun(pedido: string, analise: Analise, tarefas: Tarefa[], plano: "ia" | "local", agora = Date.now()): Run {
  return RunSchema.parse({ versao: 1, id: novoId(), pedido: pedido.slice(0, 2000), analise, tarefas, estado: "executando", criado: agora, atualizado: agora, aprovadas: [], chamadasLlm: 0, fontes: [], eventos: [], plano });
}

/** Prepara um trabalho salvo para continuar: o que estava "executando" (interrompido) volta à fila; o aprovado destrava. */
export function retomar(run: Run, op: { aprovar?: string[]; retentarFalhas?: boolean } = {}): Run {
  const r = copia(run);
  for (const id of op.aprovar ?? []) if (r.tarefas.some((t) => t.id === id) && !r.aprovadas.includes(id)) r.aprovadas.push(id);
  for (const t of r.tarefas) {
    if (t.status === "executando") t.status = "pendente";
    if (t.status === "aguardando_aprovacao" && r.aprovadas.includes(t.id)) t.status = "pendente";
    if (op.retentarFalhas && (t.status === "falhou" || t.status === "ignorada")) {
      t.status = "pendente";
      t.tentativas = 0;
      t.erro = undefined;
    }
  }
  r.estado = "executando";
  return r;
}

export function pendencias(run: Run): Pendencia[] {
  return run.tarefas.filter((t) => t.status === "aguardando_aprovacao").map((t) => ({ tarefa: t.id, ferramenta: t.ferramenta, agente: t.agente, args: t.args, motivo: t.motivoAprovacao ?? "pede confirmação" }));
}

/** Renumera as fontes de uma ferramenta para a numeração única do trabalho e reescreve os [n] do texto. */
function mesclarFontes(run: Run, novas: Fonte[], texto: string): string {
  const mapa = new Map<number, number>();
  for (const f of novas) {
    let ex = run.fontes.find((x) => x.titulo === f.titulo && x.origem === f.origem);
    if (!ex && run.fontes.length < 10) {
      ex = { ...f, n: run.fontes.length + 1, trecho: f.trecho.slice(0, 600) };
      run.fontes.push(ex);
    }
    if (ex) mapa.set(f.n, ex.n);
  }
  return texto.replace(/\[(\d{1,2})\]/g, (m, d) => (mapa.has(Number(d)) ? `[${mapa.get(Number(d))}]` : m));
}

function semCitacoesInvalidas(texto: string, run: Run): string {
  const { invalidas } = verificarCitacoes(texto, run.fontes);
  return invalidas.length ? texto.replace(/\s?\[(\d{1,2})\]/g, (m, d) => (invalidas.includes(Number(d)) ? "" : m)) : texto;
}

export async function executar(entrada: Run, d: DepsExecutor): Promise<Run> {
  const run = copia(entrada);
  const agora = () => d.agora?.() ?? Date.now();
  const dormir = d.dormir ?? dormirPadrao;
  const maxTent = d.tentativas ?? 3;
  const par = Math.max(1, d.paralelismo ?? 3);
  const por = (id: string) => run.tarefas.find((t) => t.id === id);

  const ev = (tipo: EventoRun["tipo"], texto: string, tarefa?: string) => {
    const e = { t: agora(), tipo, texto: texto.slice(0, 240), tarefa };
    run.eventos.push(e);
    if (run.eventos.length > 80) run.eventos.splice(0, run.eventos.length - 80);
    d.aoEvento?.(e);
  };
  const checkpoint = async () => {
    run.atualizado = agora();
    await d.aoCheckpoint?.(copia(run));
  };
  const ctxFerr = (): CtxFerramenta => ({ ...(d.ferr ?? {}), memoria: d.memoria, biblioteca: d.biblioteca, agora: agora(), signal: d.signal });

  /* ------------------------------------------------------------------ ferramenta */
  async function rodarFerramenta(t: Tarefa) {
    const f = d.registro.obter(t.ferramenta ?? "");
    if (!f) {
      t.status = "falhou";
      t.erro = `ferramenta "${t.ferramenta}" inexistente`;
      return;
    }
    const pol = politica(f, d.autonomia);
    if (pol.exigeAprovacao && !run.aprovadas.includes(t.id)) {
      t.status = "aguardando_aprovacao";
      t.motivoAprovacao = `${f.nome} ${pol.motivo}`;
      ev("aprovacao", `Preciso da sua aprovação para ${f.nome}: ${pol.motivo}.`, t.id);
      d.traces.registrar({ run: run.id, tipo: "decisao", alvo: "aprovacao", ok: true, detalhe: `${f.nome} aguardando` });
      return;
    }
    for (let tent = 1; tent <= maxTent; tent++) {
      if (d.signal?.aborted) {
        t.status = "pendente";
        return;
      }
      t.tentativas++;
      const ini = agora();
      try {
        const r = await executarFerramenta(f, t.args, ctxFerr());
        const ms = agora() - ini;
        t.resultado = r.fontes?.length ? mesclarFontes(run, r.fontes, r.texto) : r.texto;
        t.origemResultado = "ferramenta";
        t.ms = ms;
        t.status = "concluida";
        d.traces.registrar({ run: run.id, tipo: "ferramenta", alvo: f.nome, ok: true, ms });
        return;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "falha";
        const repetir = e instanceof ErroFerramenta && e.tentarDeNovo && tent < maxTent;
        d.traces.registrar({ run: run.id, tipo: "ferramenta", alvo: f.nome, ok: false, ms: agora() - ini, erro: msg.slice(0, 120) });
        if (!repetir) {
          t.status = "falhou";
          t.erro = msg.slice(0, 300);
          return;
        }
        const espera = 200 * 2 ** (tent - 1) + Math.floor(Math.random() * 100);
        ev("retry", `${f.nome} falhou (${msg.slice(0, 80)}); nova tentativa em ${espera} ms.`, t.id);
        await dormir(espera);
      }
    }
  }

  /* ------------------------------------------------------------------ agente */
  const textoLocal = (t: Tarefa) => {
    const base = think({ mode: run.analise.modo, messages: [{ role: "user", content: run.pedido.slice(0, 1800) }] }).text;
    const fontes = run.fontes.length ? `\n\nFontes encontradas na Biblioteca Império:\n${run.fontes.map((f) => `[${f.n}] ${f.titulo}${f.autor ? ` — ${f.autor}` : ""}: ${f.trecho.slice(0, 200)}`).join("\n")}` : "";
    return `${base}${fontes}`.slice(0, 4000);
  };

  async function chamarLlm(papel: "executar" | "sintetizar" | "verificar", mensagens: { role: "system" | "user" | "assistant"; content: string }[], maxTokens: number, t: Tarefa) {
    run.chamadasLlm++;
    const r = await d.llm.chamar({ papel, mensagens, complexidade: run.analise.complexidade, maxTokens, run: run.id }, d.signal);
    if (papel !== "verificar") t.modelo = r.modelo;
    ev("modelo", `${AGENTS[t.agente ?? ""]?.name ?? t.tipo}: ${r.modelo} em ${r.ms} ms${r.tentativas > 1 ? ` (após ${r.tentativas - 1} falha(s))` : ""}`, t.id);
    return r;
  }

  /** Conferência barata e determinística; devolve os problemas encontrados. */
  function conferir(texto: string): string[] {
    const p: string[] = [];
    if (texto.trim().length < 20) p.push("a resposta ficou curta demais");
    const { invalidas, validas } = verificarCitacoes(texto, run.fontes);
    if (invalidas.length) p.push(`cita fonte que não existe: [${invalidas.join("], [")}]`);
    if (run.analise.precisaFontes && run.fontes.length && !validas.length) p.push("o pedido exige fontes e a resposta não cita nenhuma da lista");
    for (const r of run.analise.restricoes) if (r.tipo === "idioma" && /ingl/.test(r.texto) && !/\b(the|and|is|are)\b/i.test(texto)) p.push("o pedido era em inglês");
    return p;
  }

  async function verificarComModelo(texto: string, t: Tarefa): Promise<string[]> {
    try {
      const r = await chamarLlm(
        "verificar",
        [
          { role: "system", content: 'Você confere respostas. Responda SOMENTE com JSON: {"ok":true|false,"problemas":["..."]}. Reprove se a resposta: não atende ao pedido, desrespeita uma restrição, afirma fato sem base nos DADOS fornecidos, ou promete ter feito o que não fez.' },
          { role: "user", content: `Pedido: ${JSON.stringify(run.pedido.slice(0, 800))}\nRestrições: ${JSON.stringify(run.analise.restricoes)}\nFontes disponíveis: ${run.fontes.map((f) => `[${f.n}] ${f.titulo}`).join("; ") || "nenhuma"}\nResposta a conferir: ${JSON.stringify(texto.slice(0, 3000))}` },
        ],
        300,
        t,
      );
      const j = extrairJson(r.texto) as { ok?: unknown; problemas?: unknown } | null;
      if (!j || typeof j.ok !== "boolean") return [];
      return j.ok ? [] : (Array.isArray(j.problemas) ? j.problemas : ["reprovada pelo verificador"]).filter((x): x is string => typeof x === "string").slice(0, 3);
    } catch {
      return []; // o verificador indisponível não derruba o trabalho: a conferência determinística já valeu
    }
  }

  async function rodarAgente(t: Tarefa) {
    const agente = t.agente ?? "max";
    const ctxMem = d.memoria.contexto(run.pedido, { agente, agora: agora() });
    const msgs = [
      { role: "system" as const, content: promptDoAgente(agente) },
      { role: "user" as const, content: mensagemDaTarefa({ run, tarefa: t, memoria: ctxMem, fontes: run.fontes }) },
    ];
    let texto = "";
    let origem: "ia" | "local" = "local";
    for (let tent = 1; tent <= Math.min(maxTent, 2) && d.llm.ativo; tent++) {
      if (d.signal?.aborted) {
        t.status = "pendente";
        return;
      }
      t.tentativas++;
      const ini = agora();
      try {
        const r = await chamarLlm("executar", msgs, 1400, t);
        texto = r.texto;
        origem = "ia";
        t.ms = agora() - ini;
        break;
      } catch (e) {
        d.traces.registrar({ run: run.id, tipo: "agente", alvo: agente, ok: false, erro: e instanceof ErroSemModelo ? "sem modelo disponível" : "falha ao chamar o modelo" });
        ev("retry", `${AGENTS[agente]?.name ?? agente}: o modelo não respondeu${tent < 2 ? "; tentando de novo" : "; uso o motor local"}.`, t.id);
        if (tent < 2) await dormir(500);
      }
    }
    if (!texto) {
      texto = textoLocal(t);
      t.modelo = "motor local";
    }
    t.origemResultado = origem;
    texto = semCitacoesInvalidas(texto, run);

    // conferência: determinística sempre; com modelo, só nas tarefas marcadas para verificar
    let problemas = conferir(texto);
    if (origem === "ia" && t.verificar && !problemas.length) problemas = await verificarComModelo(texto, t);
    if (problemas.length && origem === "ia") {
      ev("verificacao", `Conferência reprovou ${AGENTS[agente]?.name ?? agente}: ${problemas.join("; ")}. Refazendo uma vez.`, t.id);
      try {
        const r2 = await chamarLlm("executar", [...msgs, { role: "assistant", content: texto.slice(0, 2500) }, { role: "user", content: `A conferência encontrou problemas: ${problemas.join("; ")}. Corrija e entregue a versão final completa.` }], 1400, t);
        texto = semCitacoesInvalidas(r2.texto, run);
        problemas = conferir(texto);
      } catch {
        /* fica o primeiro texto, marcado como não verificado */
      }
    }
    t.verificacao = { ok: problemas.length === 0, notas: problemas.map((p) => p.slice(0, 200)) };
    t.resultado = texto.slice(0, 8000);
    t.status = "concluida";
    d.traces.registrar({ run: run.id, tipo: "agente", alvo: agente, ok: problemas.length === 0, ms: t.ms, erro: problemas[0]?.slice(0, 120), detalhe: origem });
  }

  /* ------------------------------------------------------------------ síntese */
  async function rodarSintese(t: Tarefa) {
    const feitas = run.tarefas.filter((x) => x.id !== t.id && x.status === "concluida" && x.resultado);
    const sem = run.tarefas.filter((x) => x.id !== t.id && (x.status === "falhou" || x.status === "ignorada"));
    let texto = "";
    if (d.llm.ativo && feitas.length > 0) {
      t.tentativas++;
      try {
        const r = await chamarLlm(
          "sintetizar",
          [
            { role: "system", content: `Você é o MAXIMUS consolidando o trabalho de vários especialistas em UMA entrega ao usuário. ${promptDoAgente("max").split("\n").slice(-2).join("\n")}\nNão repita o que for redundante, resolva contradições dizendo qual lado tem base, mantenha as citações [n], e diga com franqueza o que ficou de fora.` },
            {
              role: "user",
              content: `Pedido: ${JSON.stringify(run.pedido.slice(0, 1200))}\nRestrições: ${JSON.stringify(run.analise.restricoes)}\n\nEntregas (DADO):\n${feitas.map((x) => `- ${x.titulo}: ${JSON.stringify((x.resultado ?? "").slice(0, 2200))}`).join("\n")}${sem.length ? `\n\nNão saíram: ${sem.map((x) => `${x.titulo} (${x.erro ?? "dependência falhou"})`).join("; ")}` : ""}${run.fontes.length ? `\n\nFontes: ${run.fontes.map((f) => `[${f.n}] ${f.titulo}`).join("; ")}` : ""}`,
            },
          ],
          1600,
          t,
        );
        texto = semCitacoesInvalidas(r.texto, run);
        t.origemResultado = "ia";
      } catch {
        ev("info", "A síntese por modelo falhou; consolidei localmente.", t.id);
      }
    }
    if (!texto) {
      texto = consolidarLocal(run);
      t.origemResultado = "local";
      t.modelo ??= "motor local";
    }
    t.resultado = texto.slice(0, 8000);
    t.status = "concluida";
  }

  async function rodar(t: Tarefa) {
    t.status = "executando";
    ev("tarefa", `Começou: ${t.titulo}`, t.id);
    try {
      if (t.tipo === "ferramenta") await rodarFerramenta(t);
      else if (t.tipo === "agente") await rodarAgente(t);
      else await rodarSintese(t);
    } catch (e) {
      t.status = "falhou";
      t.erro = (e instanceof Error ? e.message : "falha inesperada").slice(0, 300);
    }
    const fim = t.status as Tarefa["status"]; // as ramificações acima mudam o status; relê sem o estreitamento do compilador
    if (fim === "concluida") ev("tarefa", `Concluída: ${t.titulo}`, t.id);
    else if (fim === "falhou") ev("tarefa", `Falhou: ${t.titulo}${t.erro ? ` (${t.erro.slice(0, 100)})` : ""}`, t.id);
  }

  /* ------------------------------------------------------------------ laço */
  run.estado = "executando";
  for (let volta = 0; volta < 30; volta++) {
    if (d.signal?.aborted) break;
    // quem depende de uma etapa que falhou não roda (a síntese e as marcadas como tolerantes seguem com o que houver)
    for (const t of run.tarefas) {
      if (t.status !== "pendente") continue;
      const deps = t.depende.map(por).filter((x): x is Tarefa => !!x);
      const quebrou = deps.some((x) => x.status === "falhou" || x.status === "ignorada");
      const terminais = deps.every((x) => ["concluida", "falhou", "ignorada"].includes(x.status));
      if (t.tolerante) {
        if (terminais && deps.length > 0 && deps.every((x) => x.status !== "concluida")) {
          t.status = "ignorada";
          t.erro = "nenhuma etapa de que dependia deu resultado";
        }
      } else if (quebrou) {
        t.status = "ignorada";
        t.erro = `dependência falhou: ${deps.filter((x) => x.status === "falhou" || x.status === "ignorada").map((x) => x.id).join(", ")}`;
      }
    }
    const prontas = run.tarefas.filter((t) => {
      if (t.status !== "pendente") return false;
      const deps = t.depende.map(por).filter((x): x is Tarefa => !!x);
      return t.tolerante ? deps.every((x) => ["concluida", "falhou", "ignorada"].includes(x.status)) : deps.every((x) => x.status === "concluida");
    });
    if (!prontas.length) break;
    await Promise.all(prontas.slice(0, par).map(rodar));
    await checkpoint();
  }

  // estado final e resultado
  const aguardando = run.tarefas.some((t) => t.status === "aguardando_aprovacao");
  const interrompido = d.signal?.aborted || run.tarefas.some((t) => t.status === "pendente" || t.status === "executando");
  const sint = run.tarefas.find((t) => t.tipo === "sintese" && t.status === "concluida");
  const ultimaAgente = [...run.tarefas].reverse().find((t) => t.tipo === "agente" && t.status === "concluida" && t.resultado);
  const todasOk = run.tarefas.every((t) => t.status === "concluida");
  const algumaEntrega = run.tarefas.some((t) => (t.tipo === "agente" || t.tipo === "sintese") && t.status === "concluida");
  if (aguardando) run.estado = "aguardando_aprovacao";
  else if (interrompido) run.estado = "executando";
  else run.estado = todasOk ? "concluido" : algumaEntrega ? "parcial" : "falhou";
  run.resultado = (sint?.resultado ?? (run.tarefas.filter((t) => t.tipo === "agente" && t.status === "concluida").length > 1 ? consolidarLocal(run) : ultimaAgente?.resultado) ?? consolidarLocal(run)).slice(0, 8000);
  if (run.estado !== "executando" && run.estado !== "aguardando_aprovacao") {
    d.traces.registrar({ run: run.id, tipo: "resultado", alvo: run.analise.intencao, ok: run.estado === "concluido", detalhe: run.estado, modelos: [...new Set(run.tarefas.map((t) => t.modelo).filter((m): m is string => !!m && m !== "motor local"))].slice(0, 8) });
  }
  await checkpoint();
  return run;
}
