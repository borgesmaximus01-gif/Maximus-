import { z } from "./zod";
import { atrasadas, doDia } from "./agenda";
import type { State } from "./store";
import { POR_ID } from "./nucleo/agentes";

/**
 * Rotinas dos agentes, executadas localmente ENQUANTO o MAXIMUS está aberto (não há servidor de fila: fechado, não roda; ao abrir,
 * rotinas atrasadas de HOJE rodam uma vez). Só ações internas e sem efeito externo: relatório do dia (lido da sua agenda) e lembrete.
 * Nada é enviado, publicado ou comprado. Cada rotina tem frequência, limite por dia, deduplicação (mesma rotina+dia+hora roda uma vez),
 * pausa, exclusão e log. Esta camada não chama modelo.
 */
const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const Rotina = z.object({
  id: z.string().regex(/^[a-z0-9]{6,16}$/), nome: z.string().min(1).max(60),
  agente: z.string().refine((a) => !!POR_ID[a], "agente desconhecido"),
  tipo: z.enum(["relatorio_dia", "lembrete"]), texto: z.string().max(200).optional(),
  hora: Hora, dias: z.array(z.number().int().min(0).max(6)).max(7), // 0 = domingo; vazio = todos os dias
  limiteDia: z.number().int().min(1).max(5), ativa: z.boolean(), criada: z.number().int().nonnegative(),
}).strict();
export type Rotina = z.infer<typeof Rotina>;
const Log = z.object({ em: z.number().int().nonnegative(), rotina: z.string(), nome: z.string().max(60), resultado: z.string().max(600), chave: z.string().max(80) }).strict();
export type EntradaLog = z.infer<typeof Log>;
export type Armazem = Pick<Storage, "getItem" | "setItem">;
const K_ROT = "maximus.rotinas.v1", K_LOG = "maximus.rotinas.log.v1";
const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("");

const lerLista = <T,>(a: Armazem, k: string, s: z.ZodType<T>, max: number): T[] => {
  try {
    const p = z.array(s).max(max).safeParse(JSON.parse(a.getItem(k) ?? "[]"));
    return p.success ? p.data : [];
  } catch {
    return [];
  }
};
export const rotinas = (a: Armazem) => lerLista(a, K_ROT, Rotina, 30);
export const logDe = (a: Armazem) => lerLista(a, K_LOG, Log, 200);
const gravarRot = (a: Armazem, l: Rotina[]) => a.setItem(K_ROT, JSON.stringify(l));

export function criar(a: Armazem, r: { nome: string; agente: string; tipo: Rotina["tipo"]; texto?: string; hora: string; dias?: number[]; limiteDia?: number }, agora = Date.now()): Rotina | string {
  const nova = Rotina.safeParse({ id: novoId(), nome: r.nome.trim(), agente: r.agente, tipo: r.tipo, ...(r.texto?.trim() ? { texto: r.texto.trim().slice(0, 200) } : {}), hora: r.hora, dias: [...new Set(r.dias ?? [])].sort(), limiteDia: r.limiteDia ?? 1, ativa: true, criada: agora });
  if (!nova.success) return "Rotina inválida: confira nome, agente e hora (HH:MM).";
  const l = rotinas(a);
  if (l.length >= 30) return "Limite de 30 rotinas.";
  gravarRot(a, [...l, nova.data]);
  return nova.data;
}
export const pausar = (a: Armazem, id: string, ativa: boolean) => gravarRot(a, rotinas(a).map((r) => (r.id === id ? { ...r, ativa } : r)));
export const excluir = (a: Armazem, id: string) => gravarRot(a, rotinas(a).filter((r) => r.id !== id));

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const chaveDe = (r: Rotina, d: Date) => `${r.id}|${iso(d)}|${r.hora}`;

/** Rotinas que devem rodar agora: ativas, no dia certo, hora já passou HOJE, ainda não rodaram hoje e abaixo do limite diário. */
export function devidas(rs: Rotina[], log: EntradaLog[], agora: Date): Rotina[] {
  const hoje = iso(agora), min = agora.getHours() * 60 + agora.getMinutes();
  return rs.filter((r) => {
    if (!r.ativa || (r.dias.length && !r.dias.includes(agora.getDay()))) return false;
    const [h, m] = r.hora.split(":").map(Number);
    if (h * 60 + m > min) return false;
    const feitasHoje = log.filter((l) => l.rotina === r.id && l.chave.split("|")[1] === hoje);
    return feitasHoje.length < r.limiteDia && !log.some((l) => l.chave === chaveDe(r, agora));
  });
}

export function executar(r: Rotina, s: State, agora: Date): string {
  if (r.tipo === "lembrete") return `Lembrete de ${POR_ID[r.agente].nome}: ${r.texto ?? r.nome}`;
  const dia = iso(agora), pend = doDia(s, dia).filter((t) => !t.feito), atr = atrasadas(s, dia).length;
  const lista = pend.slice(0, 5).map((t) => `${t.hora ? `${t.hora} ` : ""}${t.texto}`).join("; ");
  return `Relatório de ${POR_ID[r.agente].nome}: ${pend.length} pendente(s) hoje${atr ? `, ${atr} atrasada(s)` : ""}${lista ? `: ${lista}` : ""}.`;
}

/** Um ciclo do agendador: roda o que é devido, grava o log (a deduplicação vem do log) e devolve as mensagens novas. */
export function ciclo(a: Armazem, s: State, agora = new Date()): EntradaLog[] {
  const novas: EntradaLog[] = [];
  const log = logDe(a);
  for (const r of devidas(rotinas(a), log, agora)) {
    const e: EntradaLog = { em: agora.getTime(), rotina: r.id, nome: r.nome, resultado: executar(r, s, agora).slice(0, 600), chave: chaveDe(r, agora) };
    log.push(e);
    novas.push(e);
  }
  if (novas.length) a.setItem(K_LOG, JSON.stringify(log.slice(-200)));
  return novas;
}
