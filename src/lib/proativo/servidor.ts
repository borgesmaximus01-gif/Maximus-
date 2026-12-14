import { z } from "../zod";
import { parseState, type State } from "../store";
import { cadeiaDoAgente, existe } from "../ciclo/roster";
import type { Inferir } from "../ciclo/inferencia";
import { devidasAgora } from "./ciclo";
import { Alerta, MAX_ALERTAS, Rotina } from "./rotinas";
import { proximaExecucao } from "./cron";
import type { Contexto } from "./executar";

/**
 * Rotinas com o app FECHADO. O navegador não acorda sozinho; o único relógio gratuito e persistente que o Maximus tem é o do GitHub Actions
 * (fluxo "Ciclo dos agentes", a cada 20 min). O dono exporta um pacote (rotinas + agenda) pelo painel, cola no segredo MAXIMUS_ROTINAS do
 * repositório, e o fluxo executa o que venceu com o MESMO código do app, guardando o estado selado na branch `ciclo-dados`.
 * Limites honestos: o servidor não tem login do Google (Calendar e Gmail só entram no briefing gerado no app); atraso de alguns minutos é normal.
 */
export const Pacote = z
  .object({
    v: z.literal(1),
    gerado: z.number().int(),
    rotinas: z.array(Rotina).max(30),
    alertas: z.array(Alerta).max(MAX_ALERTAS).default([]),
    /** estado do app (agenda, tarefas, metas) lido pelas rotinas "atrasadas" e "digest" */
    state: z.unknown(),
  })
  .strict();
export type Pacote = Omit<z.infer<typeof Pacote>, "state"> & { state: State };

export function exportarPacote(rotinas: Rotina[], alertas: Alerta[], state: State, agora = Date.now()): string {
  return JSON.stringify({ v: 1, gerado: agora, rotinas, alertas, state }, null, 1);
}

export function lerPacote(texto: string): Pacote {
  const p = Pacote.parse(JSON.parse(texto));
  const state = parseState(p.state);
  if (!state) throw new Error("O estado do pacote é inválido.");
  return { ...p, state };
}

/** A definição das rotinas vem sempre da semente do dono; o andamento (próxima, histórico, estado) vem do que o servidor já guardou. */
export function mesclar(semente: Pacote, atual?: Pacote): Pacote {
  if (!atual) return semente;
  const antes = new Map(atual.rotinas.map((r) => [r.id, r]));
  const rotinas = semente.rotinas.map((r) => {
    const a = antes.get(r.id);
    return a && a.cron === r.cron && a.acao === r.acao ? { ...r, proxima: a.proxima, ultima: a.ultima, historico: a.historico, estado: a.estado } : r;
  });
  const vistos = new Set(semente.alertas.map((a) => a.id));
  const alertas = [...atual.alertas.filter((a) => !vistos.has(a.id)), ...semente.alertas].sort((x, y) => y.quando - x.quando).slice(0, MAX_ALERTAS);
  return { ...semente, rotinas, alertas };
}

/** Armazenamento em memória no formato que `devidasAgora` espera (no app é o localStorage). */
function disco(p: Pacote) {
  const m = new Map<string, string>([["maximus.rotinas.v1", JSON.stringify(p.rotinas)], ["maximus.alertas.v1", JSON.stringify(p.alertas)]]);
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

/** Agente do servidor: inferência real pela cadeia gratuita do agente. Sem chave de provedor, falha com o motivo (nunca inventa resposta). */
export function agenteDoServidor(inferir: Inferir): NonNullable<Contexto["agente"]> {
  return async (pedido, agente = "max") => {
    const id = existe(agente) ? agente : "max";
    const r = await inferir({ cadeia: cadeiaDoAgente(id), maxTokens: 700, messages: [{ role: "system", content: "Você é um agente do Maximus executando uma rotina agendada do dono. Responda em português, direto, sem inventar dados que não recebeu." }, { role: "user", content: pedido }] });
    if (!r.ok || !r.texto) throw new Error(r.motivo ?? "Nenhum modelo respondeu.");
    return r.texto;
  };
}

export async function rodarNoServidor(p: Pacote, o: { agora: Date; inferir?: Inferir }): Promise<{ pacote: Pacote; executadas: string[]; novosAlertas: number }> {
  const d = disco(p);
  // rotina nova ou reativada sem horário: o app faz o mesmo ao abrir
  const ctx: Contexto = { agora: o.agora, state: p.state, agente: o.inferir ? agenteDoServidor(o.inferir) : undefined };
  const r = await devidasAgora(ctx, d);
  const rotinas = z.array(Rotina).parse(JSON.parse(d.getItem("maximus.rotinas.v1") ?? "[]"));
  const alertas = z.array(Alerta).parse(JSON.parse(d.getItem("maximus.alertas.v1") ?? "[]"));
  return { pacote: { ...p, rotinas, alertas }, executadas: r.executadas, novosAlertas: r.novosAlertas.length };
}

/** Para o painel: junta o resultado do servidor às rotinas locais (o servidor manda no andamento das que ele executou). */
export function aplicarResultado(local: { rotinas: Rotina[]; alertas: Alerta[] }, srv: Pacote): { rotinas: Rotina[]; alertas: Alerta[] } {
  const porId = new Map(srv.rotinas.map((r) => [r.id, r]));
  const rotinas = local.rotinas.map((r) => {
    const s = porId.get(r.id);
    return s && (s.ultima?.quando ?? 0) > (r.ultima?.quando ?? 0) ? { ...r, ultima: s.ultima, historico: s.historico, estado: s.estado, proxima: r.ativa ? proximaExecucao(r.cron, Date.now()) : r.proxima } : r;
  });
  const tenho = new Set(local.alertas.map((a) => a.id));
  const novos = srv.alertas.filter((a) => !tenho.has(a.id));
  return { rotinas, alertas: [...novos, ...local.alertas].sort((x, y) => y.quando - x.quando).slice(0, MAX_ALERTAS) };
}
