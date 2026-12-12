import type { Cfg } from "./llmstream";
import type { Tarefa } from "./modelos";
import medidos from "./perfis-medidos.json";

/**
 * Parâmetros de amostragem por tarefa. Dois níveis, e a origem de cada valor é sempre dita:
 *  - "padrão": ponto de partida conservador (contas e código pedem pouca aleatoriedade; texto criativo pede mais).
 *    NÃO é resultado de medição; é só uma hipótese razoável até alguém medir.
 *  - "medido": veio do varredor `npm run avaliar:parametros` com chaves reais, e só então entra em `perfis-medidos.json`.
 * Quem escreve a síntese final (o juiz) usa temperatura menor que as vozes: ele confere, não inventa.
 */
export type Amostragem = { temperature: number; top_p: number };
export type Perfil = { voz: Amostragem; juiz: Amostragem; /** de onde vêm os números */ fonte: "padrão" | "medido" };

export const PERFIS_PADRAO: Record<Tarefa, Perfil> = {
  matematica: { voz: { temperature: 0.2, top_p: 0.9 }, juiz: { temperature: 0.1, top_p: 0.9 }, fonte: "padrão" },
  codigo: { voz: { temperature: 0.2, top_p: 0.95 }, juiz: { temperature: 0.1, top_p: 0.95 }, fonte: "padrão" },
  geral: { voz: { temperature: 0.5, top_p: 0.95 }, juiz: { temperature: 0.3, top_p: 0.95 }, fonte: "padrão" },
  longo: { voz: { temperature: 0.5, top_p: 0.95 }, juiz: { temperature: 0.3, top_p: 0.95 }, fonte: "padrão" },
  rapido: { voz: { temperature: 0.6, top_p: 0.95 }, juiz: { temperature: 0.4, top_p: 0.95 }, fonte: "padrão" },
  criativo: { voz: { temperature: 0.9, top_p: 0.95 }, juiz: { temperature: 0.6, top_p: 0.95 }, fonte: "padrão" },
};

const faixa = (n: unknown, lo: number, hi: number): n is number => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi;
const amostragemValida = (a: unknown): a is Amostragem => !!a && typeof a === "object" && faixa((a as Amostragem).temperature, 0, 1.5) && faixa((a as Amostragem).top_p, 0.1, 1);

/** Perfis medidos que passam na validação substituem o padrão da tarefa; qualquer coisa fora da faixa é ignorada. */
export function perfilDe(tarefa: Tarefa, tabela: unknown = medidos): Perfil {
  const m = (tabela as Record<string, { voz?: unknown; juiz?: unknown }> | null)?.[tarefa];
  if (m && amostragemValida(m.voz) && amostragemValida(m.juiz)) return { voz: m.voz, juiz: m.juiz, fonte: "medido" };
  return PERFIS_PADRAO[tarefa];
}

/** Cópia da configuração do modelo com a amostragem escolhida. Não altera a original. */
export const comAmostragem = (cfg: Cfg, a: Amostragem): Cfg => ({ ...cfg, temperature: a.temperature, top_p: a.top_p });
