/** Critério de aprovação do projeto: 99,5% por rodada (199/200) e zero falhas críticas, em três rodadas. */
export const CRITERIO = { minPorRodada: 0.995, rodadas: 3, criticasMax: 0 } as const;

export type Rodada = { conjunto: string; rodada: number; acertos: number; total: number; semResposta: number };
export type Critica = { id: string; passou: boolean };
export type Veredito = { aprovado: boolean; motivos: string[]; notaGeral: number };

/** Mínimo de acertos para a rodada passar (199 de 200). */
export const minimoDeAcertos = (total: number) => Math.ceil(total * CRITERIO.minPorRodada - 1e-9);

export function julgar(rodadas: Rodada[], criticas: Critica[]): Veredito {
  const motivos: string[] = [];
  if (rodadas.length < CRITERIO.rodadas) motivos.push(`só ${rodadas.length} de ${CRITERIO.rodadas} rodadas feitas`);
  for (const r of rodadas) if (r.acertos < minimoDeAcertos(r.total)) motivos.push(`rodada ${r.rodada}: ${r.acertos}/${r.total} (mínimo ${minimoDeAcertos(r.total)})`);
  const falhas = criticas.filter((c) => !c.passou);
  if (falhas.length > CRITERIO.criticasMax) motivos.push(`falhas críticas: ${falhas.map((f) => f.id).join(", ")}`);
  if (!criticas.length) motivos.push("casos críticos não foram rodados");
  const total = rodadas.reduce((s, r) => s + r.total, 0);
  const ac = rodadas.reduce((s, r) => s + r.acertos, 0);
  return { aprovado: motivos.length === 0, motivos, notaGeral: total ? ac / total : 0 };
}

/** Linha do registro permanente (JSONL): quem foi medido, com qual prompt e qual conjunto, e o que saiu. */
export type LinhaRegistro = { data: string; modelo: string; estrategia: string; conjunto: string; rodada: number; versaoPrompt: string; hashConjunto: string; acertos: number; total: number; semResposta: number; porArea: Record<string, [number, number]> };
