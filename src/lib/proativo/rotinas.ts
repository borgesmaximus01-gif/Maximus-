import { z } from "../zod";
import { lerCron, proximaExecucao } from "./cron";

/**
 * Rotinas proativas: tarefas recorrentes (cron) que rodam sozinhas, guardam estado entre execuções e reinicializações e geram alertas.
 * O relógio é o do app aberto: a cada 30 s ele vê o que venceu; ao abrir depois de fechado, as execuções perdidas viram UMA execução de
 * recuperação (com a contagem do que foi perdido), não uma enxurrada. Para trabalho com o app fechado, o ciclo dos agentes no GitHub Actions
 * (docs/CICLO.md) é o mecanismo; o navegador não consegue acordar sozinho (limite honesto, ver docs/JARVIS.md).
 */
export const ACOES = ["atrasadas", "digest", "agente", "projeto"] as const;
export type Acao = (typeof ACOES)[number];

export const Execucao = z.object({ quando: z.number().int(), ok: z.boolean(), resumo: z.string().max(600), perdidas: z.number().int().min(0).default(0) }).strict();
export type Execucao = z.infer<typeof Execucao>;

export const Rotina = z
  .object({
    id: z.string().max(40),
    nome: z.string().min(1).max(60),
    cron: z.string().max(60),
    acao: z.enum(ACOES),
    /** para "agente": o pedido; para "projeto": o que acompanhar */
    pedido: z.string().max(600).optional(),
    agente: z.string().max(20).optional(),
    ativa: z.boolean(),
    criada: z.number().int(),
    proxima: z.number().int().nullable(),
    ultima: Execucao.optional(),
    /** estado que a rotina quer lembrar na próxima vez (ex.: ids de alertas já dados) */
    estado: z.record(z.string().max(40), z.string().max(400)).default({}),
    historico: z.array(Execucao).max(20).default([]),
  })
  .strict();
export type Rotina = z.infer<typeof Rotina>;

export const Alerta = z.object({ id: z.string().max(40), quando: z.number().int(), rotina: z.string().max(60), titulo: z.string().max(120), detalhe: z.string().max(600), lido: z.boolean() }).strict();
export type Alerta = z.infer<typeof Alerta>;

export const CHAVE_ROTINAS = "maximus.rotinas.v1";
export const CHAVE_ALERTAS = "maximus.alertas.v1";
export const MAX_ROTINAS = 30;
export const MAX_ALERTAS = 100;

type R = Pick<Storage, "getItem">;
type W = Pick<Storage, "setItem">;
const padrao = (): Storage | undefined => (typeof localStorage === "undefined" ? undefined : localStorage);
function ler<T>(chave: string, esquema: z.ZodType<T>, a: R | undefined): T[] {
  try {
    const b = a?.getItem(chave);
    if (!b) return [];
    return z.array(z.unknown()).parse(JSON.parse(b)).flatMap((x) => { const p = esquema.safeParse(x); return p.success ? [p.data] : []; });
  } catch {
    return [];
  }
}
export const lerRotinas = (a: R | undefined = padrao()) => ler(CHAVE_ROTINAS, Rotina, a);
export const lerAlertas = (a: R | undefined = padrao()) => ler(CHAVE_ALERTAS, Alerta, a);
export function gravarRotinas(r: Rotina[], a: W | undefined = padrao()): boolean { try { a?.setItem(CHAVE_ROTINAS, JSON.stringify(r.slice(0, MAX_ROTINAS))); return !!a; } catch { return false; } }
export function gravarAlertas(r: Alerta[], a: W | undefined = padrao()): boolean { try { a?.setItem(CHAVE_ALERTAS, JSON.stringify(r.slice(0, MAX_ALERTAS))); return !!a; } catch { return false; } }

export type NovaRotina = { nome: string; cron: string; acao: Acao; pedido?: string; agente?: string };
export function criarRotina(lista: Rotina[], n: NovaRotina, agora = Date.now()): Rotina[] {
  if (lista.length >= MAX_ROTINAS) throw new Error("Limite de rotinas atingido.");
  lerCron(n.cron);
  if ((n.acao === "agente" || n.acao === "projeto") && !n.pedido?.trim()) throw new Error("Esta ação precisa de um pedido.");
  const r = Rotina.parse({ id: `${agora.toString(36)}${lista.length.toString(36)}`.slice(0, 40), nome: n.nome.trim().slice(0, 60), cron: n.cron.trim(), acao: n.acao, ...(n.pedido ? { pedido: n.pedido.trim().slice(0, 600) } : {}), ...(n.agente ? { agente: n.agente } : {}), ativa: true, criada: agora, proxima: proximaExecucao(n.cron, agora), estado: {}, historico: [] });
  return [...lista, r];
}
export const removerRotina = (l: Rotina[], id: string) => l.filter((r) => r.id !== id);
export const alternarRotina = (l: Rotina[], id: string, agora = Date.now()) => l.map((r) => (r.id === id ? { ...r, ativa: !r.ativa, proxima: r.ativa ? r.proxima : proximaExecucao(r.cron, agora) } : r));

/** O que venceu: ativa e com `proxima` no passado. `perdidas` = quantas execuções caíram entre a prevista e agora (além da que vai rodar). */
export function devidas(lista: Rotina[], agora = Date.now()): { rotina: Rotina; perdidas: number }[] {
  return lista.filter((r) => r.ativa && r.proxima !== null && r.proxima <= agora).map((rotina) => {
    let perdidas = 0;
    let t = proximaExecucao(rotina.cron, rotina.proxima!);
    while (t !== null && t <= agora && perdidas < 1000) { perdidas++; t = proximaExecucao(rotina.cron, t); }
    return { rotina, perdidas };
  });
}

export type Resultado = { ok: boolean; resumo: string; estado?: Record<string, string>; alertas?: { titulo: string; detalhe: string }[] };

/** Registra a execução: guarda o resultado e o estado, agenda a próxima a partir de AGORA (execuções perdidas não se acumulam) e devolve os alertas novos. */
export function registrarExecucao(lista: Rotina[], alertas: Alerta[], id: string, res: Resultado, perdidas: number, agora = Date.now()): { rotinas: Rotina[]; alertas: Alerta[] } {
  const rotinas = lista.map((r) => {
    if (r.id !== id) return r;
    const ex: Execucao = { quando: agora, ok: res.ok, resumo: res.resumo.slice(0, 600), perdidas };
    return { ...r, ultima: ex, historico: [...r.historico, ex].slice(-20), estado: { ...r.estado, ...(res.estado ?? {}) }, proxima: proximaExecucao(r.cron, agora) };
  });
  const nome = lista.find((r) => r.id === id)?.nome ?? "rotina";
  const novos = (res.alertas ?? []).map((a, i): Alerta => ({ id: `${agora.toString(36)}-${i}`.slice(0, 40), quando: agora, rotina: nome.slice(0, 60), titulo: a.titulo.slice(0, 120), detalhe: a.detalhe.slice(0, 600), lido: false }));
  return { rotinas, alertas: [...novos, ...alertas].slice(0, MAX_ALERTAS) };
}
