import { AGENTS } from "../agents";
import { bibliotecaPadrao, type BibliotecaImperio } from "./bibliotecaImperio";
import { analisar } from "./intencao";
import { criarRun, executar, pendencias, retomar, type DepsExecutor, type EventoRun } from "./executor";
import { criarRegistro, type Autonomia, type RegistroFerramentas } from "./ferramentas";
import type { Llm } from "./llm";
import { Memoria, blocoDaMemoria, extrairPreferencias, type ItemMemoria } from "./memoria";
import { planejar } from "./planejador";
import { estrategia, Traces, type Trace } from "./traces";
import type { Pendencia, Run } from "./tipos";

/**
 * Núcleo agentic do MAXIMUS. Um pedido passa por:
 *   entender (intenção, objetivos, restrições, complexidade) → lembrar (preferências, fatos, procedimentos) →
 *   planejar (grafo de tarefas, com o que o histórico ensinou) → executar (ferramentas e agentes, em paralelo quando dá) →
 *   verificar (conferência e citações) → consolidar → aprender (memória e traces).
 * Cada passo é testável sozinho; este arquivo só os encadeia. Nada aqui guarda estado: memória, traces e o trabalho em
 * andamento entram e saem como dados (o navegador do usuário é o dono deles).
 */
export type OpcoesTrabalho = {
  llm: Llm;
  memoria?: Memoria;
  traces?: Traces;
  registro?: RegistroFerramentas;
  biblioteca?: BibliotecaImperio;
  autonomia?: Autonomia;
  ferr?: DepsExecutor["ferr"];
  /** continuar um trabalho interrompido ou que esperava aprovação */
  retomarDe?: Run;
  aprovar?: string[];
  retentarFalhas?: boolean;
  paralelismo?: number;
  dormir?: DepsExecutor["dormir"];
  agora?: () => number;
  aoEvento?: (e: EventoRun) => void;
  aoCheckpoint?: (run: Run) => void | Promise<void>;
  signal?: AbortSignal;
};

export type ResultadoTrabalho = {
  texto: string;
  run: Run;
  estado: Run["estado"];
  pendencias: Pendencia[];
  /** o que a memória aprendeu neste trabalho */
  aprendido: { acao: string; item: ItemMemoria }[];
  tracesNovos: Trace[];
  notas: string[];
};

export async function trabalhar(pedido: string, o: OpcoesTrabalho): Promise<ResultadoTrabalho> {
  const agora = () => o.agora?.() ?? Date.now();
  const memoria = o.memoria ?? new Memoria();
  const traces = o.traces ?? new Traces();
  const registro = o.registro ?? criarRegistro();
  const biblioteca = o.biblioteca ?? bibliotecaPadrao();
  const inicio = agora();
  const notas: string[] = [];
  const aprendido: ResultadoTrabalho["aprendido"] = [];

  let run: Run;
  if (o.retomarDe) {
    run = retomar(o.retomarDe, { aprovar: o.aprovar, retentarFalhas: o.retentarFalhas });
    notas.push(`Retomei o trabalho ${run.id}.`);
  } else {
    const analise = analisar(pedido);
    // preferências ditas de forma explícita entram na memória ANTES de planejar: já valem neste trabalho
    for (const p of extrairPreferencias(pedido)) {
      const r = memoria.lembrar({ tipo: "preferencia", texto: p.texto, chave: p.chave, fonte: "conversa" }, agora());
      if (!("recusado" in r)) aprendido.push({ acao: r.acao, item: r.item });
    }
    const ctx = memoria.contexto(pedido, { agora: agora() });
    const est = estrategia(traces.itens, agora());
    const plano = await planejar(analise, registro, o.llm, { evitar: est.evitarFerramentas, memoria: blocoDaMemoria(ctx), signal: o.signal });
    notas.push(...plano.notas);
    run = criarRun(pedido, analise, plano.tarefas, plano.origem, agora());
    traces.registrar({ run: run.id, tipo: "decisao", alvo: "plano", ok: true, detalhe: `${plano.origem}: ${plano.tarefas.map((t) => t.id).join(",")}`.slice(0, 200) });
    memoria.lembrar({ tipo: "sessao", texto: `Pedido: ${analise.texto.slice(0, 160)}`, fonte: "conversa" }, agora());
  }

  const final = await executar(run, {
    registro,
    llm: o.llm,
    memoria,
    biblioteca,
    traces,
    autonomia: o.autonomia ?? "sugerir",
    ferr: o.ferr,
    paralelismo: o.paralelismo,
    dormir: o.dormir,
    agora: o.agora,
    aoEvento: o.aoEvento,
    aoCheckpoint: o.aoCheckpoint,
    signal: o.signal,
  });

  // aprender: o episódio e, se o jeito de fazer funcionou, o procedimento
  if (final.estado === "concluido" || final.estado === "parcial" || final.estado === "falhou") {
    const agentes = [...new Set(final.tarefas.filter((t) => t.tipo === "agente" && t.agente).map((t) => AGENTS[t.agente as string]?.name ?? t.agente))];
    const falhas = final.tarefas.filter((t) => t.status === "falhou").map((t) => t.titulo);
    const ep = memoria.lembrar(
      { tipo: "episodica", texto: `Pediu: ${final.analise.texto.slice(0, 140)}. Resultado: ${final.estado}${agentes.length ? `; atenderam ${agentes.join(", ")}` : ""}${falhas.length ? `; falhou: ${falhas.join(", ").slice(0, 100)}` : ""}.`, tags: [final.analise.intencao], fonte: final.id, confianca: final.estado === "concluido" ? 0.65 : 0.5 },
      agora(),
    );
    if (!("recusado" in ep)) aprendido.push({ acao: ep.acao, item: ep.item });
    const verificadas = final.tarefas.filter((t) => t.verificacao).every((t) => t.verificacao?.ok);
    if (final.estado === "concluido" && verificadas && final.tarefas.length >= 3 && final.analise.complexidade >= 0.4) {
      const pr = memoria.lembrar(
        { tipo: "procedimento", titulo: `${final.analise.intencao}: ${final.analise.objetivos[0]?.slice(0, 50) ?? "tarefa"}`, texto: `Para ${final.analise.intencao} (${final.analise.objetivos[0]?.slice(0, 80) ?? ""})`, passos: final.tarefas.map((t) => (t.tipo === "agente" ? `${AGENTS[t.agente as string]?.name ?? t.agente}: ${t.titulo.replace(/^[^:]+:\s*/, "").slice(0, 70)}` : t.tipo === "ferramenta" ? `Usar ${t.ferramenta}` : "Consolidar")).slice(0, 10), fonte: final.id, confianca: 0.6 },
        agora(),
      );
      if (!("recusado" in pr)) aprendido.push({ acao: pr.acao, item: pr.item });
    }
  }
  memoria.podar(agora());

  return { texto: final.resultado ?? "", run: final, estado: final.estado, pendencias: pendencias(final), aprendido, tracesNovos: traces.desde(inicio), notas };
}
