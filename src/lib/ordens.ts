import { EmergenciaAtiva, emergenciaAtiva } from "./emergencia";
import { AGENTS } from "./agents";
import { cabecalhosIA } from "./conselho";
import { doDia, horarioLivre, semana, toMin } from "./agenda";
import { think } from "./brain";
import { somaDias } from "./calc";
import { METODOS } from "./codigo";
import { blocoDoMetodo } from "./agentesMetodo";
import { relatedTo } from "./library";
import type { Proposta } from "./operacao";
import type { ModeId } from "./security";
import type { State } from "./store";
import { OrdemSchema, type Ordem } from "./ordemTipos";

/**
 * Ordens que o usuário dá aos agentes do Império. Cada ordem vira uma entrega pronta (texto) e, quando faz
 * sentido, propostas de agenda que o usuário aplica com um toque. Com modelo de linguagem configurado, o texto
 * vem dele; sem modelo, cada agente monta a entrega com os dados reais do usuário (agenda, metas, acervo).
 */

export { OrdemSchema, PropostaSchema, type Ordem } from "./ordemTipos";

/** Modo de conhecimento que cada agente usa quando trabalha. */
export const MODO_DO_AGENTE: Record<string, ModeId> = {
  max: "jarvis", invictus: "planejador", prime: "planejador", honor: "jarvis", sentinela: "jarvis",
  logos: "estudos", yasaf: "estudos", knight: "jarvis", sirius: "carreira",
  maestro: "estudos", vulcanus: "estudos", tita: "estudos",
  aurelio: "estudos", constantino: "estudos", legacy: "estudos",
  virtus: "jarvis", concordia: "planejador", elo: "jarvis", rocky: "treino",
  magno: "carreira", apogeu: "carreira", royal: "carreira", courage: "carreira", spartacus: "carreira", colosso: "carreira",
  brasao: "carreira", solis: "carreira",
};

export const modoDoAgente = (id: string): ModeId => MODO_DO_AGENTE[id] ?? "jarvis";

/** Texto enviado ao modelo: pede trabalho pronto, não um plano de como fazer. */
export const pedidoParaIA = (agente: string, pedido: string) =>
  `Ordem para você, ${AGENTS[agente]?.name ?? "agente"}: ${pedido}\n\nEntregue o trabalho pronto, não um plano de como fazer: o resultado, os próximos passos com dia e o que depende de mim. Se faltar informação, assuma o padrão mais seguro, diga a suposição em uma linha e entregue; não me devolva perguntas que você mesmo resolve. Seja direto e firme.`;

const limpa = (s: string) => s.replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
const curto = (s: string, n = 60) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

type Entrega = { texto: string; propostas: Proposta[] };

/** Sessões em dias alternados, sempre no primeiro horário livre depois de `apos` (em minutos). */
function sessoes(s: State, hojeIso: string, texto: string, dur: number, quantas: number, apos: number, passo = 2): Proposta[] {
  const out: Proposta[] = [];
  for (let i = 0; out.length < quantas && i < 14; i += passo) {
    const data = somaDias(hojeIso, 1 + i);
    const hora = horarioLivre(s, data, dur, apos) ?? undefined;
    out.push({ kind: "nova", texto: texto.slice(0, 90), data, hora, dur });
  }
  return out;
}

/** Concórdia e Virtus: dá horário a tudo o que está solto hoje e protege um bloco de foco. */
function blocos(s: State, hojeIso: string, agoraMin: number): Entrega {
  const soltas = doDia(s, hojeIso).filter((t) => !t.feito && !t.hora);
  const props: Proposta[] = [];
  let cursor = Math.max(agoraMin + 10, 8 * 60);
  // simula a agenda já com os blocos propostos, para não empilhar dois no mesmo horário
  let sim = s;
  for (const t of soltas.slice(0, 5)) {
    const dur = t.dur ?? 30;
    const hora = horarioLivre(sim, hojeIso, dur, cursor);
    if (!hora) break;
    props.push({ kind: "mover", id: t.id, data: hojeIso, hora });
    sim = { ...sim, tarefas: sim.tarefas.map((x) => (x.id === t.id ? { ...x, hora } : x)) };
    cursor = toMin(hora) + dur;
  }
  const foco = horarioLivre(sim, hojeIso, 50, cursor);
  if (foco) props.push({ kind: "nova", texto: "Bloco de foco: a tarefa mais importante", data: hojeIso, hora: foco, dur: 50 });
  const linhas = props.map((p) => (p.kind === "mover" ? `- ${p.hora}: ${curto(s.tarefas.find((t) => t.id === p.id)?.texto ?? "tarefa")}` : `- ${p.hora}: ${p.texto} (50 min)`));
  return {
    texto: soltas.length || foco
      ? `Organizei o resto do seu dia em blocos:\n${linhas.join("\n")}\n\nCelular longe no bloco de foco. Toque em "Aplicar" e a agenda fica assim.`
      : "Seu dia já está todo com horário e não sobra espaço para um bloco de foco. Corte ou remarque algo antes de aceitar mais compromissos.",
    propostas: props,
  };
}

function missao(s: State, hojeIso: string, pedido: string): Entrega {
  const p = METODOS.find((m) => m.id === "plano")!;
  const alvo = curto(limpa(pedido), 70);
  const props: Proposta[] = [
    { kind: "nova", texto: `Primeiro passo: ${alvo}`, data: somaDias(hojeIso, 1), hora: horarioLivre(s, somaDias(hojeIso, 1), 30, 7 * 60) ?? undefined, dur: 30 },
    { kind: "nova", texto: `Marco 1 (checar): ${alvo}`, data: somaDias(hojeIso, 7), dur: 20 },
    { kind: "nova", texto: `Revisão da missão: ${alvo}`, data: somaDias(hojeIso, 14), dur: 20 },
  ];
  return {
    texto: `Missão: **${alvo}**.\n${p.passos.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n\nJá deixei agendados o primeiro passo amanhã, o marco de 7 dias e a revisão de 14 dias. Aplique e cumpra; eu cobro.`,
    propostas: props,
  };
}

function estudo(s: State, hojeIso: string, pedido: string): Entrega {
  const livros = relatedTo(pedido, 3);
  const alvo = curto(limpa(pedido), 60);
  return {
    texto:
      `Plano de estudo para **${alvo}**: três sessões de 40 minutos nesta semana, com recordação ativa (feche o material e escreva o que lembra) e uma revisão no fim de semana.` +
      (livros.length ? `\n\nDo acervo, comece por:\n${livros.map((l) => `- ${l.titulo} (${l.autor}): ${l.aplicar}`).join("\n")}` : "\n\nNão achei obra do acervo sobre isso; use a Pesquisa para trazer fontes."),
    propostas: sessoes(s, hojeIso, `Estudo: ${alvo}`, 40, 3, 19 * 60),
  };
}

function treino(s: State, hojeIso: string, pedido: string): Entrega {
  const base = think({ mode: "treino", messages: [{ role: "user", content: pedido }] }).text;
  return { texto: `${base}\n\nAgendei 3 sessões de 45 minutos em dias alternados. Treino marcado é treino feito.`, propostas: sessoes(s, hojeIso, "Treino", 45, 3, 17 * 60) };
}

function auditoria(s: State, hojeIso: string, pedido: string): Entrega {
  const sem = semana(s, somaDias(hojeIso, -6));
  const tot = sem.reduce((a, d) => a + d.total, 0);
  const fei = sem.reduce((a, d) => a + d.feitas, 0);
  const taxa = tot ? Math.round((fei / tot) * 100) : 0;
  const veredito = !tot ? "Sem dados: não há o que auditar ainda." : taxa >= 80 ? "Aprovado. Execução forte." : taxa >= 50 ? "Aprovado com ressalvas: proteja os blocos que mais falham." : "Reprovado: a agenda está maior que a semana. Corte antes de adicionar.";
  return {
    texto: `Auditoria: **${curto(limpa(pedido), 60)}**.\n- Últimos 7 dias: ${fei} de ${tot} tarefas concluídas${tot ? ` (${taxa}%)` : ""}.\n- Veredito: ${veredito}\n- Teste moral do pedido: é verdadeiro, justo, prudente e caridoso? Se falhar em um, ajuste antes de seguir.`,
    propostas: [{ kind: "nova", texto: "Revisão pós-ação da semana (20 min)", data: somaDias(hojeIso, 1), dur: 20 }],
  };
}

/** Entrega feita no navegador, sem modelo de linguagem. */
export function entregaLocal(agente: string, pedido: string, s: State, hojeIso: string, agoraMin: number): Entrega {
  switch (agente) {
    case "concordia":
    case "virtus":
      return blocos(s, hojeIso, agoraMin);
    case "prime":
    case "invictus":
      return missao(s, hojeIso, pedido);
    case "rocky":
      return treino(s, hojeIso, pedido);
    case "aurelio":
    case "constantino":
    case "legacy":
    case "logos":
    case "yasaf":
      return estudo(s, hojeIso, pedido);
    case "honor":
      return auditoria(s, hojeIso, pedido);
    default: {
      const texto = think({ mode: modoDoAgente(agente), messages: [{ role: "user", content: pedido }], goals: s.goals.filter((g) => !g.feito).slice(0, 5) }).text;
      return { texto: `${texto}\n\n${blocoDoMetodo(agente)}`.trim(), propostas: [{ kind: "nova", texto: `${AGENTS[agente]?.name ?? "Agente"}: ${curto(limpa(pedido), 60)}`, data: somaDias(hojeIso, 1), hora: horarioLivre(s, somaDias(hojeIso, 1), 30, 9 * 60) ?? undefined, dur: 30 }] };
    }
  }
}

/**
 * O agente trabalha: tenta o modelo de linguagem (se o servidor tiver chave) e, sem ele, entrega o trabalho
 * montado no navegador com os dados do usuário. As propostas de agenda vêm sempre do motor local.
 */
export async function cumprirOrdem(agente: string, pedido: string, s: State, hojeIso: string, agoraMin: number, espera = 900): Promise<{ entrega: string; fonte: "ia" | "local"; propostas: Proposta[] }> {
  if (emergenciaAtiva()) throw new EmergenciaAtiva();
  const local = entregaLocal(agente, pedido, s, hojeIso, agoraMin);
  let entrega = local.texto;
  let fonte: "ia" | "local" = "local";
  try {
    const r = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...cabecalhosIA() },
      credentials: "same-origin",
      body: JSON.stringify({
        mode: modoDoAgente(agente),
        agente,
        messages: [{ role: "user", content: pedidoParaIA(agente, pedido).slice(0, 1800) }],
        goals: s.goals.filter((g) => !g.feito).slice(0, 8).map((g) => ({ area: g.area.slice(0, 20), texto: g.texto })),
      }),
    });
    const j = (await r.json()) as { text?: unknown; source?: unknown };
    if (r.ok && j.source === "llm" && typeof j.text === "string" && j.text.trim()) {
      entrega = j.text;
      fonte = "ia";
    }
  } catch {
    /* sem rede ou sem servidor: vale a entrega local */
  }
  // um instante de trabalho visível na torre, mesmo quando a resposta é imediata
  if (espera > 0) await new Promise((ok) => setTimeout(ok, espera));
  return { entrega, fonte, propostas: local.propostas };
}

/* ------------------------------------------------------------- estado das ordens */
const opDe = (s: State) => s.operacao ?? { autonomia: "sugerir" as const, dispensados: [], log: [] };
export const ordensDe = (s: State): Ordem[] => opDe(s).ordens ?? [];

const novoId = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)).slice(0, 36);

export const novaOrdem = (agente: string, pedido: string, quando = Date.now()): Ordem => ({ id: novoId(), agente, pedido: pedido.trim().slice(0, 300), criada: quando, status: "trabalhando", fase: "planejando" });

export function inserirOrdem(s: State, ordem: Ordem): State {
  const o = opDe(s);
  return { ...s, operacao: { ...o, ordens: [ordem, ...(o.ordens ?? []).filter((x) => x.id !== ordem.id)].slice(0, 20) } };
}

export function concluirOrdem(s: State, id: string, patch: Partial<Pick<Ordem, "status" | "entrega" | "fonte" | "propostas" | "aplicada">>): State {
  const o = opDe(s);
  return { ...s, operacao: { ...o, ordens: (o.ordens ?? []).map((x) => (x.id === id ? OrdemSchema.parse({ ...x, ...patch, entrega: patch.entrega?.slice(0, 4000) ?? x.entrega }) : x)) } };
}

export function removerOrdem(s: State, id: string): State {
  const o = opDe(s);
  return { ...s, operacao: { ...o, ordens: (o.ordens ?? []).filter((x) => x.id !== id) } };
}

/** Troca uma ordem inteira (usada pelo ciclo de vida das ordens, que valida as transições antes). */
export function substituirOrdem(s: State, ordem: Ordem): State {
  const o = opDe(s);
  const valida = OrdemSchema.parse({ ...ordem, entrega: ordem.entrega?.slice(0, 4000) });
  const atuais = o.ordens ?? [];
  return { ...s, operacao: { ...o, ordens: atuais.some((x) => x.id === valida.id) ? atuais.map((x) => (x.id === valida.id ? valida : x)) : [valida, ...atuais].slice(0, 20) } };
}
