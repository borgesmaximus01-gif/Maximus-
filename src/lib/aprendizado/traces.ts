import { z } from "../zod";
import { ROTULO_TAREFA, type Tarefa } from "../modelos";
import { registrar as somar, lerRegistro, type Registro } from "../cognicao/competencia";
import { palavras } from "../memoriaInteligente";

/**
 * Aprendizado contínuo (traces). Cada resposta do chat e cada execução do agente deixa um TRACE: quem respondeu (modelos reais),
 * em que tipo de tarefa, quais ferramentas foram usadas, quanto demorou, quem caiu (fallback) e se deu certo.
 * O Trace Analyzer lê os traces e responde: que modelo vai melhor em que tarefa, que ferramenta falha, que pedido se repete (candidato a skill).
 * O resultado volta para o roteamento: `registroDeTraces` vira o `Registro` de competência que o servidor soma ao medido em bateria.
 * Fica neste aparelho (localStorage). Inspirado no ciclo de traces do OpenJarvis (Apache-2.0); reescrito, sem copiar código.
 *
 * Limite honesto: "deu certo" vem de (a) feedback do dono, que manda, ou (b) uma avaliação automática por sinais simples
 * (resposta vazia, "não consegui", limite de passos, ferramentas falhando). A automática NÃO mede qualidade de verdade.
 */
export const Trace = z
  .object({
    id: z.string().max(40),
    quando: z.number().int().min(0),
    origem: z.enum(["chat", "agente"]),
    agente: z.string().max(20).optional(),
    tarefa: z.enum(["codigo", "matematica", "criativo", "rapido", "longo", "geral"]),
    pedido: z.string().max(160),
    /** modelos que responderam, no formato "provedor · modelo" */
    modelos: z.array(z.string().max(100)).max(12),
    /** modelos que falharam e foram substituídos */
    caiu: z.array(z.string().max(100)).max(8),
    ferramentas: z.array(z.object({ nome: z.string().max(40), ok: z.boolean() }).strict()).max(20),
    ms: z.number().int().min(0).max(3_600_000),
    auto: z.object({ ok: z.boolean(), motivo: z.string().max(120) }).strict(),
    feedback: z.enum(["bom", "ruim"]).optional(),
    /** ids das skills que estavam ativas nesta execução */
    skills: z.array(z.string().max(60)).max(4).optional(),
    /** tokens ESTIMADOS (caracteres ÷ 3,6); os provedores gratuitos nem sempre devolvem a contagem real */
    tok: z.object({ e: z.number().int().min(0).max(10_000_000), s: z.number().int().min(0).max(10_000_000) }).strict().optional(),
  })
  .strict();
export type Trace = z.infer<typeof Trace>;

export const CHAVE_TRACES = "maximus.traces.v1";
export const LIMITE_TRACES = 500;

type Leitura = Pick<Storage, "getItem">;
type Escrita = Pick<Storage, "setItem">;
const padrao = (): Storage | undefined => (typeof localStorage === "undefined" ? undefined : localStorage);

export function lerTraces(a: Leitura | undefined = padrao()): Trace[] {
  try {
    const b = a?.getItem(CHAVE_TRACES);
    if (!b) return [];
    return z.array(z.unknown()).parse(JSON.parse(b)).flatMap((x) => { const p = Trace.safeParse(x); return p.success ? [p.data] : []; });
  } catch {
    return [];
  }
}
export function gravarTraces(t: Trace[], a: Escrita | undefined = padrao()): boolean {
  try {
    a?.setItem(CHAVE_TRACES, JSON.stringify(t.slice(-LIMITE_TRACES)));
    return !!a;
  } catch {
    return false;
  }
}

const TAREFA_DO_ROTULO = Object.fromEntries(Object.entries(ROTULO_TAREFA).map(([k, v]) => [v, k])) as Record<string, Tarefa>;
export const tarefaDoRotulo = (r: string | undefined): Tarefa => (r && TAREFA_DO_ROTULO[r]) || "geral";
/** "openrouter · nvidia/nemotron…" → id do modelo (o que o roteador usa); "juiz: x · y" também. Local ou desconhecido → null. */
export const idDoModelo = (nome: string): string | null => {
  const m = /(?:^|\s·\s)([A-Za-z0-9@._:/-]{1,80})$/.exec(nome.replace(/^juiz:\s*/, "").trim());
  return m ? m[1] : null;
};

/** Sinais simples de que a execução falhou. Não mede qualidade; é só o piso. */
export function avaliarAutomatico(x: { pedido: string; resposta: string; erro?: boolean; parou?: "limite" | "repeticao"; ferramentas?: { ok: boolean }[]; semModelo?: boolean }): Trace["auto"] {
  if (x.erro) return { ok: false, motivo: "terminou com erro" };
  if (x.parou) return { ok: false, motivo: x.parou === "limite" ? "bateu no limite de passos" : "repetiu a mesma ferramenta" };
  const r = x.resposta.trim();
  if (!r || (r.length < 15 && x.pedido.length > 40)) return { ok: false, motivo: "resposta vazia ou curta demais" };
  if (/^(n[aã]o consegui|desculpe, n[aã]o|sem resposta|ocorreu um erro)/i.test(r)) return { ok: false, motivo: "a resposta admite que não conseguiu" };
  const f = x.ferramentas ?? [];
  if (f.length && f.filter((t) => !t.ok).length / f.length >= 0.5) return { ok: false, motivo: "metade ou mais das ferramentas falhou" };
  return { ok: true, motivo: "sem sinais de falha (não é garantia de qualidade)" };
}

export type Entrada = Omit<Trace, "id" | "quando" | "pedido" | "auto" | "feedback"> & { pedido: string; auto: Trace["auto"] };
export function adicionarTrace(lista: Trace[], e: Entrada, agora = Date.now()): Trace[] {
  const t = Trace.parse({ ...e, pedido: e.pedido.replace(/\s+/g, " ").trim().slice(0, 160), id: `${agora.toString(36)}-${lista.length.toString(36)}`.slice(0, 40), quando: agora });
  return [...lista, t].slice(-LIMITE_TRACES);
}
export const darFeedback = (lista: Trace[], id: string, f: "bom" | "ruim" | undefined): Trace[] => lista.map((t) => (t.id === id ? { ...t, feedback: f } : { ...t }));
const deu = (t: Trace) => (t.feedback ? t.feedback === "bom" : t.auto.ok);

/* ---------- Trace Analyzer ---------- */
export type LinhaModelo = { modelo: string; tarefa: Tarefa; n: number; ok: number; taxa: number; msMedio: number | null; quedas: number };
export type LinhaFerramenta = { nome: string; usos: number; falhas: number };
export type Candidata = { pedidoTipico: string; vezes: number; agente: string; ferramentas: string[]; ids: string[] };
export type Analise = { total: number; comFeedback: number; modelos: LinhaModelo[]; ferramentas: LinhaFerramenta[]; melhorPorTarefa: Partial<Record<Tarefa, string>>; candidatasASkill: Candidata[]; alertas: string[] };

/** Mínimo de traces de um modelo numa tarefa para ele valer como "melhor" no relatório. */
export const MIN_AMOSTRAS = 3;

export function analisar(traces: Trace[]): Analise {
  const mapa = new Map<string, LinhaModelo & { ms: number; msN: number }>();
  const linha = (modelo: string, tarefa: Tarefa) => {
    const k = `${modelo}|${tarefa}`;
    let l = mapa.get(k);
    if (!l) mapa.set(k, (l = { modelo, tarefa, n: 0, ok: 0, taxa: 0, msMedio: null, quedas: 0, ms: 0, msN: 0 }));
    return l;
  };
  const fer = new Map<string, LinhaFerramenta>();
  for (const t of traces) {
    const ok = deu(t);
    for (const m of new Set(t.modelos.map(idDoModelo).filter((x): x is string => !!x))) {
      const l = linha(m, t.tarefa);
      l.n++;
      if (ok) l.ok++;
      if (t.ms > 0) (l.ms += t.ms), l.msN++;
    }
    for (const c of new Set(t.caiu.map(idDoModelo).filter((x): x is string => !!x))) linha(c, t.tarefa).quedas++;
    for (const f of t.ferramentas) {
      const l = fer.get(f.nome) ?? { nome: f.nome, usos: 0, falhas: 0 };
      l.usos++;
      if (!f.ok) l.falhas++;
      fer.set(f.nome, l);
    }
  }
  const modelos = [...mapa.values()].map(({ ms, msN, ...l }) => ({ ...l, taxa: (l.ok + 1) / (l.n + 2), msMedio: msN ? Math.round(ms / msN) : null })).sort((a, b) => a.tarefa.localeCompare(b.tarefa) || b.taxa - a.taxa || b.n - a.n);
  const melhorPorTarefa: Partial<Record<Tarefa, string>> = {};
  for (const l of modelos) if (l.n >= MIN_AMOSTRAS && !melhorPorTarefa[l.tarefa]) melhorPorTarefa[l.tarefa] = l.modelo;
  const ferramentas = [...fer.values()].sort((a, b) => b.falhas / b.usos - a.falhas / a.usos || b.usos - a.usos);
  const alertas: string[] = [];
  for (const f of ferramentas) if (f.usos >= 3 && f.falhas / f.usos >= 0.5) alertas.push(`A ferramenta ${f.nome} falhou em ${f.falhas} de ${f.usos} usos.`);
  for (const l of modelos) if (l.quedas >= 2) alertas.push(`${l.modelo} caiu ${l.quedas} vezes em tarefas de ${ROTULO_TAREFA[l.tarefa]} e foi substituído.`);
  return { total: traces.length, comFeedback: traces.filter((t) => t.feedback).length, modelos, ferramentas, melhorPorTarefa, candidatasASkill: sugerirSkills(traces), alertas };
}

/** Pedidos parecidos (palavras em comum ≥ 50%) que deram certo pelo menos `minimo` vezes com o mesmo agente: candidatos a virar skill. */
export function sugerirSkills(traces: Trace[], minimo = 3): Candidata[] {
  const grupos: { agente: string; base: Set<string>; itens: Trace[] }[] = [];
  for (const t of traces.filter((x) => deu(x) && x.origem === "agente" || (deu(x) && x.ferramentas.length > 0))) {
    const w = new Set(palavras(t.pedido));
    if (w.size < 2) continue;
    const agente = t.agente ?? "max";
    const g = grupos.find((x) => {
      if (x.agente !== agente) return false;
      let c = 0;
      for (const p of w) if (x.base.has(p)) c++;
      return c / (w.size + x.base.size - c) >= 0.5;
    });
    if (g) g.itens.push(t);
    else grupos.push({ agente, base: w, itens: [t] });
  }
  return grupos
    .filter((g) => g.itens.length >= minimo)
    .map((g) => ({ pedidoTipico: g.itens[g.itens.length - 1].pedido, vezes: g.itens.length, agente: g.agente, ferramentas: [...new Set(g.itens.flatMap((t) => t.ferramentas.map((f) => f.nome)))].slice(0, 8), ids: g.itens.map((t) => t.id).slice(-20) }))
    .sort((a, b) => b.vezes - a.vezes);
}

/** Traces → registro de competência (o mesmo formato do medido em bateria). Só conta o que tem modelo identificado. Quem caiu conta como erro. */
export function registroDeTraces(traces: Trace[]): Registro {
  let reg: Registro = {};
  for (const t of traces) {
    const ok = deu(t);
    for (const m of new Set(t.modelos.map(idDoModelo).filter((x): x is string => !!x))) reg = somar(reg, m, t.tarefa, { ok, ...(t.ms > 0 ? { ms: t.ms } : {}) });
    for (const c of new Set(t.caiu.map(idDoModelo).filter((x): x is string => !!x))) reg = somar(reg, c, t.tarefa, { ok: false });
  }
  return reg;
}

/** Soma dois registros (medido em bateria + aprendido dos traces). */
export function somarRegistros(a: Registro, b: Registro): Registro {
  const out: Registro = JSON.parse(JSON.stringify(a));
  for (const [m, porTarefa] of Object.entries(b)) for (const [t, x] of Object.entries(porTarefa)) {
    if (!x) continue;
    const y = ((out[m] ??= {}) as Record<string, { ok: number; n: number; ms: number; msN: number }>)[t] ?? { ok: 0, n: 0, ms: 0, msN: 0 };
    (out[m] as Record<string, unknown>)[t] = { ok: y.ok + x.ok, n: y.n + x.n, ms: y.ms + x.ms, msN: y.msN + x.msN };
  }
  return out;
}

/** O que viaja ao servidor: no máximo 40 modelos, só números. O servidor revalida com `lerRegistro`. */
export function competenciaParaEnvio(traces: Trace[]): Registro | undefined {
  const r = lerRegistro(registroDeTraces(traces));
  const modelos = Object.keys(r).slice(0, 40);
  if (!modelos.length) return undefined;
  return Object.fromEntries(modelos.map((m) => [m, r[m]])) as Registro;
}
