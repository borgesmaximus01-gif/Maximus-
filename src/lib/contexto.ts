import { classificarTarefa } from "./modelos";

/**
 * Contexto das conversas com modelos: quanto caber na janela de cada um e qual é a tarefa quando a última frase é só um complemento.
 * Tudo puro e sem rede. As contagens de tokens são ESTIMATIVAS (≈ 3,6 caracteres por token em português), nunca a contagem do provedor.
 */
export type Mensagem = { role: "system" | "user" | "assistant"; content: string };

export const estimarTokens = (t: string): number => Math.ceil(t.length / 3.6) + 4;

/** Orçamento de histórico (em tokens) por destino. O nó Kaggle serve modelos pequenos com janela de 8 mil tokens, resposta incluída. */
export const ORCAMENTO_PEQUENO = 3_500;
export const ORCAMENTO_PADRAO = 24_000;
export const orcamentoDe = (baseUrl: string): number => (/trycloudflare\.com/i.test(baseUrl) ? ORCAMENTO_PEQUENO : ORCAMENTO_PADRAO);

/**
 * Mantém a mensagem de sistema e as mensagens MAIS RECENTES que cabem no orçamento. A última mensagem do usuário sempre entra
 * (se sozinha passar do orçamento, é cortada no começo, não descartada). O que sai é dito em uma linha, sem inventar resumo.
 */
export function ajustarHistorico<T extends Mensagem>(msgs: T[], orcamentoTokens: number): T[] {
  const sistema = msgs.filter((m) => m.role === "system");
  const resto = msgs.filter((m) => m.role !== "system");
  const gastoSistema = sistema.reduce((n, m) => n + estimarTokens(m.content), 0);
  let livre = Math.max(0, orcamentoTokens - gastoSistema);
  const mantidas: T[] = [];
  let cortou = false;
  for (let i = resto.length - 1; i >= 0; i--) {
    const m = resto[i];
    const custo = estimarTokens(m.content);
    if (custo <= livre) {
      mantidas.unshift(m);
      livre -= custo;
    } else if (mantidas.length === 0) {
      const chars = Math.max(200, Math.floor(livre * 3.6));
      cortou = true;
      mantidas.unshift({ ...m, content: `[início cortado por limite de contexto]\n${m.content.slice(-chars)}` });
      livre = 0;
      break;
    } else break;
  }
  const omitidas = resto.length - mantidas.length;
  if (omitidas <= 0) return cortou ? [...sistema, ...mantidas] : msgs;
  const aviso = { role: "system", content: `Observação: ${omitidas} mensagem(ns) mais antiga(s) desta conversa ficaram de fora por limite de contexto; não presuma o que havia nelas.` } as T;
  return [...sistema, aviso, ...mantidas];
}

/**
 * Texto que decide a tarefa. Um complemento curto ("e com 7?", "agora em Python") não tem sinal próprio: herda o assunto da pergunta
 * anterior do usuário. Perguntas completas continuam sendo classificadas só por si.
 */
export function textoParaTarefa(msgs: { role: string; content: string }[]): string {
  const ultima = msgs[msgs.length - 1]?.content ?? "";
  const propria = classificarTarefa(ultima);
  if (ultima.trim().length >= 80 || (propria !== "rapido" && propria !== "geral")) return ultima;
  const anterior = [...msgs.slice(0, -1)].reverse().find((m) => m.role === "user");
  if (!anterior) return ultima;
  const t = classificarTarefa(anterior.content);
  return t === "rapido" || t === "geral" ? ultima : `${anterior.content.slice(0, 1500)}\n${ultima}`;
}

/** Orçamento que serve a todos os destinos de uma rodada: o do menor deles. */
export const orcamentoMinimo = (bases: string[]): number => (bases.length ? Math.min(...bases.map(orcamentoDe)) : ORCAMENTO_PADRAO);
