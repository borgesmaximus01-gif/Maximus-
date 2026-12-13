import { AGENTS } from "../agents";
import { ehAuxiliar } from "../auxiliares";
import { FASES, type Fase, type Ordem } from "../ordemTipos";
import { contratoDe } from "./contrato";

/**
 * Fila de trabalho dos agentes: máquina de estados sobre as ordens (que já são persistidas no estado do app).
 * Estados do agente: disponível, planejando, executando, aguardando dependência, revisando, concluído, bloqueado.
 * Um agente só aparece em um estado quando existe uma ordem real nessa fase; nada é animação.
 */
export type EstadoAgente = "disponivel" | "planejando" | "executando" | "aguardando" | "revisando" | "concluido" | "bloqueado";

const TRANSICOES: Record<Fase, Fase[]> = {
  planejando: ["executando", "aguardando", "bloqueada"],
  aguardando: ["executando", "bloqueada"],
  executando: ["revisando", "concluida", "aguardando", "bloqueada"],
  revisando: ["concluida", "executando", "bloqueada"],
  concluida: [],
  bloqueada: ["planejando", "executando"],
};
export const transicaoValida = (de: Fase, para: Fase) => TRANSICOES[de].includes(para);

/** Projeção legada, para o que ainda lê `status`. */
export const statusDaFase = (f: Fase): Ordem["status"] => (f === "concluida" ? "entregue" : f === "bloqueada" ? "falhou" : "trabalhando");

/** Fase efetiva de uma ordem, inclusive das antigas (sem `fase`). */
export const faseDe = (o: Ordem): Fase => o.fase ?? (o.status === "entregue" ? "concluida" : o.status === "falhou" ? "bloqueada" : "executando");

export type ResultadoMudanca = { ok: true; ordem: Ordem } | { ok: false; erro: string };

/** Muda a fase, recusando saltos que a máquina não permite, e registra no histórico. */
export function mudarFase(o: Ordem, para: Fase, quando: number, extra: Partial<Ordem> = {}): ResultadoMudanca {
  const de = faseDe(o);
  if (de === para) return { ok: true, ordem: { ...o, ...extra } };
  if (!transicaoValida(de, para)) return { ok: false, erro: `transição inválida: ${de} → ${para}` };
  const historico = [...(o.historico ?? [{ fase: de, quando: o.criada }]), { fase: para, quando }].slice(-14);
  const fim = para === "concluida" || para === "bloqueada" ? quando : undefined;
  return { ok: true, ordem: { ...o, ...extra, fase: para, status: statusDaFase(para), historico, ...(fim !== undefined ? { fim } : {}) } };
}

/* ------------------------------------------------------------------ espera: recursos e autorização (Estatuto §9) */
export type Espera = NonNullable<Ordem["espera"]>;

/** Põe a ordem em espera com o motivo real (só de "planejando", "executando" ou "aguardando"). */
export function aguardar(o: Ordem, espera: Espera, motivo: string, quando: number): ResultadoMudanca {
  return mudarFase(o, "aguardando", quando, { espera, motivoBloqueio: motivo.slice(0, 300) });
}
/** Retoma uma ordem em espera. Espera por autorização só retoma com `autorizada: true` (decisão do dono, nunca do agente). */
export function retomar(o: Ordem, quando: number, opcoes: { autorizada?: boolean } = {}): ResultadoMudanca {
  if (faseDe(o) !== "aguardando") return { ok: false, erro: "a ordem não está em espera" };
  if (o.espera === "autorizacao" && !opcoes.autorizada) return { ok: false, erro: "aguardando autorização do dono" };
  const r = mudarFase(o, "executando", quando);
  if (!r.ok) return r;
  const { espera: _e, motivoBloqueio: _m, ...resto } = r.ordem;
  return { ok: true, ordem: resto };
}
/** Rótulo honesto da situação da ordem, com os estados do Estatuto (aguardando recursos/autorização, reprovada). */
export function rotuloDaOrdem(o: Ordem): string {
  const f = faseDe(o);
  if (f === "aguardando") return o.espera === "recursos" ? "aguardando recursos" : o.espera === "autorizacao" ? "aguardando autorização" : "aguardando dependência";
  if (f === "bloqueada") return o.revisao?.veredito === "reprovado" ? "reprovada" : "bloqueada";
  return { planejando: "planejando", executando: "em execução", revisando: "em revisão", concluida: "concluída" }[f];
}

/** Estado do agente a partir das ordens dele. Prioridade: revisando > executando > planejando > aguardando > bloqueado/concluído (a mais recente). */
export function estadoDoAgente(id: string, ordens: Ordem[]): EstadoAgente {
  const minhas = ordens.filter((o) => o.agente === id);
  const tem = (f: Fase) => minhas.some((o) => faseDe(o) === f);
  if (tem("revisando")) return "revisando";
  if (tem("executando")) return "executando";
  if (tem("planejando")) return "planejando";
  if (tem("aguardando")) return "aguardando";
  const ultima = [...minhas].sort((a, b) => b.criada - a.criada)[0];
  if (!ultima) return "disponivel";
  return faseDe(ultima) === "bloqueada" ? "bloqueado" : "concluido";
}
/** Agentes que estão revisando para outros também aparecem como "revisando". */
export const estadoComRevisoes = (id: string, ordens: Ordem[]): EstadoAgente =>
  ordens.some((o) => faseDe(o) === "revisando" && o.revisao === undefined && contratoDe(o.agente)?.revisor === id) ? "revisando" : estadoDoAgente(id, ordens);

/* ------------------------------------------------------------------ delegação */
export const PROFUNDIDADE_MAX = 2;
export const FILHOS_MAX = 3;

export type Delegacao = { ok: true } | { ok: false; erro: string };

const cadeia = (o: Ordem | undefined, ordens: Ordem[]): Ordem[] => {
  const out: Ordem[] = [];
  const vistos = new Set<string>();
  for (let x = o; x && !vistos.has(x.id); x = x.pai ? ordens.find((y) => y.id === x!.pai) : undefined) {
    out.push(x);
    vistos.add(x.id);
  }
  return out;
};

/**
 * Pode `de` delegar `para` dentro da ordem-mãe `pai`? Regras: o dono delega a qualquer um; agentes só ao escopo do contrato;
 * ninguém delega a si mesmo; sem ciclo (o destino não pode já estar na cadeia de mães); profundidade máxima 2; no máximo 3 filhos por ordem.
 */
export function podeDelegar(de: string, para: string, pai: Ordem | undefined, ordens: Ordem[]): Delegacao {
  if (de !== "dono") {
    if (de === para) return { ok: false, erro: "um agente não delega a si mesmo" };
    const c = contratoDe(de);
    if (!c) return { ok: false, erro: "agente desconhecido" };
    if (!c.delegaPara.includes(para)) return { ok: false, erro: `${c.nome} não tem permissão para delegar a ${contratoDe(para)?.nome ?? para}` };
  }
  if (!contratoDe(para)) return { ok: false, erro: "destinatário desconhecido" };
  if (pai) {
    const c = cadeia(pai, ordens);
    if (c.some((o) => o.agente === para)) return { ok: false, erro: "ciclo de delegação: o destino já está na cadeia desta ordem" };
    if (c.length > PROFUNDIDADE_MAX) return { ok: false, erro: `profundidade máxima de delegação (${PROFUNDIDADE_MAX}) atingida` };
    if (ordens.filter((o) => o.pai === pai.id).length >= FILHOS_MAX) return { ok: false, erro: `no máximo ${FILHOS_MAX} delegações por ordem` };
  }
  return { ok: true };
}

/** Quando todos os filhos terminam, a mãe pode voltar a executar; se algum bloqueou, a mãe bloqueia com o motivo. */
export function aoMudarFilho(pai: Ordem, filhos: Ordem[], quando: number): Ordem {
  if (faseDe(pai) !== "aguardando" || !filhos.length) return pai;
  const bloq = filhos.find((f) => faseDe(f) === "bloqueada");
  if (bloq) {
    const r = mudarFase(pai, "bloqueada", quando, { motivoBloqueio: `delegação bloqueada em ${AGENTS[bloq.agente]?.name ?? bloq.agente}`.slice(0, 300) });
    return r.ok ? r.ordem : pai;
  }
  if (filhos.every((f) => faseDe(f) === "concluida")) {
    const r = mudarFase(pai, "executando", quando);
    return r.ok ? r.ordem : pai;
  }
  return pai;
}

/** Ordem pronta para começar? Todas as dependências concluídas. */
export const dependenciasProntas = (o: Ordem, ordens: Ordem[]) => (o.dependeDe ?? []).every((id) => { const d = ordens.find((x) => x.id === id); return !!d && faseDe(d) === "concluida"; });

/* ------------------------------------------------------------------ indicadores */
export type Indicadores = {
  total: number;
  concluidas: number;
  bloqueadas: number;
  emAndamento: number;
  /** ordens que passaram por revisão e o resultado dela */
  revisadas: number;
  aprovadas: number;
  reprovacoes: number;
  retrabalhos: number;
  /** concluídas e revisadas com aprovação / revisadas conclusivas; null se nada foi revisado */
  taxaAprovacao: number | null;
  /** tempo médio, em ms, das concluídas que têm início e fim registrados; null sem amostra */
  tempoMedioMs: number | null;
  /** quantas ordens a amostra cobre (as últimas guardadas no aparelho) */
  amostra: number;
};

export function indicadores(id: string, ordens: Ordem[]): Indicadores {
  const m = ordens.filter((o) => o.agente === id);
  const rev = m.filter((o) => o.revisao && (o.revisao.veredito === "aprovado" || o.revisao.veredito === "ressalvas" || o.revisao.veredito === "reprovado"));
  const aprov = rev.filter((o) => o.revisao!.veredito !== "reprovado").length;
  const tempos = m.filter((o) => faseDe(o) === "concluida" && o.fim !== undefined && o.fim >= o.criada).map((o) => o.fim! - o.criada);
  return {
    total: m.length,
    concluidas: m.filter((o) => faseDe(o) === "concluida").length,
    bloqueadas: m.filter((o) => faseDe(o) === "bloqueada").length,
    emAndamento: m.filter((o) => !["concluida", "bloqueada"].includes(faseDe(o))).length,
    revisadas: rev.length,
    aprovadas: aprov,
    reprovacoes: m.reduce((n, o) => n + (o.retrabalhos ?? 0), 0) + m.filter((o) => o.revisao?.veredito === "reprovado").length,
    retrabalhos: m.reduce((n, o) => n + (o.retrabalhos ?? 0), 0),
    taxaAprovacao: rev.length ? aprov / rev.length : null,
    tempoMedioMs: tempos.length ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length) : null,
    amostra: m.length,
  };
}
export { FASES };
export const ehNomeado = (id: string) => !ehAuxiliar(id) && Object.hasOwn(AGENTS, id);
