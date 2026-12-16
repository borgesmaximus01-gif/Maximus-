import { z } from "../zod";

/**
 * Aprendizado por traces. Cada decisão e cada resultado do núcleo viram um registro curto (modelo usado, ferramenta chamada,
 * agente acionado, erro, tempo, veredito do usuário). Com eles o MAXIMUS:
 *   1. enxerga falhas que se repetem (padrões) e diz o que fazer;
 *   2. ajusta as estratégias: o roteador rebaixa o modelo que falha e promove o que acerta, o planejador evita a ferramenta que
 *      vem falhando quando há alternativa.
 * Isto NÃO treina nem altera nenhum modelo: é histórico estruturado + regras de decisão que mudam com ele. O histórico fica no
 * navegador do usuário e viaja de volta em cada pedido (o servidor não guarda nada).
 */
export const TraceSchema = z
  .object({
    id: z.string().max(40),
    t: z.number().int().min(0),
    run: z.string().max(40).optional(),
    tipo: z.enum(["modelo", "ferramenta", "agente", "decisao", "resultado"]),
    /** modelo (id do catálogo), ferramenta, agente ou nome da decisão */
    alvo: z.string().max(80),
    papel: z.string().max(20).optional(),
    ok: z.boolean(),
    ms: z.number().int().min(0).max(600_000).optional(),
    erro: z.string().max(120).optional(),
    status: z.number().int().min(0).max(999).optional(),
    detalhe: z.string().max(200).optional(),
    /** modelos que participaram de um resultado (para o veredito do usuário valer para eles) */
    modelos: z.array(z.string().max(80)).max(8).optional(),
    nota: z.enum(["bom", "ruim"]).optional(),
  })
  .strict();
export type Trace = z.infer<typeof TraceSchema>;
export const MAX_TRACES = 500;

const novoId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export class Traces {
  itens: Trace[] = [];
  constructor(salvos?: unknown[]) {
    for (const b of salvos ?? []) {
      const p = TraceSchema.safeParse(b);
      if (p.success) this.itens.push(p.data);
    }
    this.itens = this.itens.slice(-MAX_TRACES);
  }
  registrar(t: Omit<Trace, "id" | "t"> & { id?: string; t?: number }): Trace {
    const r: Trace = TraceSchema.parse({ ...t, id: t.id ?? novoId(), t: t.t ?? Date.now(), erro: t.erro?.slice(0, 120), detalhe: t.detalhe?.slice(0, 200) });
    this.itens.push(r);
    if (this.itens.length > MAX_TRACES) this.itens.splice(0, this.itens.length - MAX_TRACES);
    return r;
  }
  /** O usuário avalia um trabalho depois: vale para o resultado e para os modelos que o produziram. */
  avaliar(run: string, nota: "bom" | "ruim", agora = Date.now()): boolean {
    const r = [...this.itens].reverse().find((x) => x.tipo === "resultado" && x.run === run);
    if (!r) return false;
    r.nota = nota;
    this.registrar({ run, tipo: "decisao", alvo: "feedback", ok: nota === "bom", detalhe: nota, modelos: r.modelos, t: agora });
    return true;
  }
  desde(t: number) {
    return this.itens.filter((x) => x.t >= t);
  }
}

/* ---------------------------------------------------------------------------------------------- análise */
const MEIA_VIDA = 3 * 86_400_000;
const peso = (t: Trace, agora: number) => Math.pow(0.5, Math.max(0, agora - t.t) / MEIA_VIDA);

export type Estatistica = { n: number; falhas: number; taxaFalha: number; taxaFalhaRecente: number; msMedio: number | null };
export type Padrao = { tipo: Trace["tipo"]; alvo: string; erro: string; ocorrencias: number; de: number; taxaFalha: number; sugestao: string };
export type Analise = { porAlvo: Record<string, Estatistica>; padroes: Padrao[]; resultados: { n: number; bons: number; ruins: number } };

const chave = (t: Trace) => `${t.tipo}:${t.alvo}`;
const normErro = (e?: string) => (e ?? "falha").toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").slice(0, 60);

function sugestaoPara(tipo: Trace["tipo"], alvo: string, erro: string): string {
  if (tipo === "modelo") {
    if (/limite|429|rate/.test(erro)) return `O modelo ${alvo} bate no limite de taxa com frequência: espaçar chamadas ou deixar a reserva assumir mais cedo.`;
    if (/chave|401|403|recus/.test(erro)) return `O provedor de ${alvo} recusa a chave: revisar a chave em Conexões.`;
    if (/modelo|404|exist/.test(erro)) return `O modelo ${alvo} não existe mais no provedor: trocar por outro.`;
    return `O modelo ${alvo} está instável (${erro}): rebaixado na rota até voltar a acertar.`;
  }
  if (tipo === "ferramenta") {
    if (/argumento|inv[aá]lid/.test(erro)) return `O plano gera argumentos inválidos para ${alvo}: reforçar o exemplo no prompt do planejador.`;
    if (/demor|tempo|timeout/.test(erro)) return `${alvo} demora além do prazo: evitar em tarefas urgentes ou subir o prazo.`;
    return `${alvo} falha de forma recorrente (${erro}): o planejador passa a preferir alternativas.`;
  }
  if (tipo === "agente") return `O agente ${alvo} entrega trabalho que não passa na conferência (${erro}): revisar o método dele ou delegar a outro.`;
  return `Falha recorrente em ${alvo}: ${erro}.`;
}

export function analisar(itens: readonly Trace[], agora = Date.now(), janelaMs = 14 * 86_400_000): Analise {
  const dentro = itens.filter((t) => agora - t.t <= janelaMs && (t.tipo === "modelo" || t.tipo === "ferramenta" || t.tipo === "agente"));
  const grupos = new Map<string, Trace[]>();
  for (const t of dentro) grupos.set(chave(t), [...(grupos.get(chave(t)) ?? []), t]);
  const porAlvo: Record<string, Estatistica> = {};
  const padroes: Padrao[] = [];
  for (const [k, ts] of grupos) {
    const falhas = ts.filter((t) => !t.ok);
    const ws = ts.reduce((a, t) => a + peso(t, agora), 0);
    const wf = falhas.reduce((a, t) => a + peso(t, agora), 0);
    const comMs = ts.filter((t) => t.ms !== undefined);
    porAlvo[k] = { n: ts.length, falhas: falhas.length, taxaFalha: falhas.length / ts.length, taxaFalhaRecente: ws ? wf / ws : 0, msMedio: comMs.length ? Math.round(comMs.reduce((a, t) => a + (t.ms ?? 0), 0) / comMs.length) : null };
    const porErro = new Map<string, number>();
    for (const t of falhas) porErro.set(normErro(t.erro), (porErro.get(normErro(t.erro)) ?? 0) + 1);
    for (const [erro, c] of porErro) {
      // recorrente: pelo menos 3 vezes, em pelo menos 30% das chamadas
      if (c >= 3 && c / ts.length >= 0.3) padroes.push({ tipo: ts[0].tipo, alvo: ts[0].alvo, erro, ocorrencias: c, de: ts.length, taxaFalha: Math.round((c / ts.length) * 100) / 100, sugestao: sugestaoPara(ts[0].tipo, ts[0].alvo, erro) });
    }
  }
  padroes.sort((a, b) => b.ocorrencias - a.ocorrencias || (a.alvo < b.alvo ? -1 : 1));
  const res = itens.filter((t) => t.tipo === "resultado" && agora - t.t <= janelaMs);
  return { porAlvo, padroes, resultados: { n: res.length, bons: res.filter((r) => r.nota === "bom").length, ruins: res.filter((r) => r.nota === "ruim").length } };
}

export type Estrategia = {
  /** ajuste somado à nota de cada modelo no roteador */
  ajustesModelo: Record<string, number>;
  /** ferramentas que vêm falhando muito: o planejador as evita quando há alternativa */
  evitarFerramentas: string[];
  padroes: Padrao[];
};

/** Transforma o histórico em decisões: quanto subir ou descer cada modelo e quais ferramentas evitar. */
export function estrategia(itens: readonly Trace[], agora = Date.now()): Estrategia {
  const a = analisar(itens, agora);
  const ajustesModelo: Record<string, number> = {};
  for (const [k, s] of Object.entries(a.porAlvo)) {
    if (!k.startsWith("modelo:") || s.n < 4) continue;
    const id = k.slice(7);
    // falha recente pesa mais; acertar de forma consistente rende um bônus pequeno (nunca passa de +0,10)
    const delta = -0.5 * s.taxaFalhaRecente + (s.taxaFalhaRecente < 0.1 ? Math.min(0.1, s.n * 0.01) : 0);
    ajustesModelo[id] = Math.round(Math.max(-0.5, Math.min(0.1, delta)) * 100) / 100;
  }
  // o veredito do usuário vale mais do que a ausência de erro técnico
  const veredito = new Map<string, { bom: number; ruim: number }>();
  for (const t of itens.filter((x) => x.tipo === "decisao" && x.alvo === "feedback" && x.modelos && agora - x.t <= 30 * 86_400_000)) {
    for (const m of t.modelos ?? []) {
      const v = veredito.get(m) ?? { bom: 0, ruim: 0 };
      if (t.detalhe === "bom") v.bom++;
      else v.ruim++;
      veredito.set(m, v);
    }
  }
  for (const [m, v] of veredito) {
    if (v.bom + v.ruim < 2) continue;
    const extra = 0.15 * ((v.bom - v.ruim) / (v.bom + v.ruim));
    ajustesModelo[m] = Math.round(Math.max(-0.5, Math.min(0.15, (ajustesModelo[m] ?? 0) + extra)) * 100) / 100;
  }
  const evitarFerramentas = Object.entries(a.porAlvo)
    .filter(([k, s]) => k.startsWith("ferramenta:") && s.n >= 5 && s.taxaFalhaRecente >= 0.6)
    .map(([k]) => k.slice(11));
  return { ajustesModelo, evitarFerramentas, padroes: a.padroes };
}
