import { afinidade, type Tarefa } from "../modelos";

/**
 * Roteamento por competência MEDIDA. Hoje a ordem dos modelos vem de `afinidade()` (modelos.ts), que adivinha pelo NOME e pelo tamanho.
 * Aqui entra o que foi observado: cada resposta conferida por máquina (a bateria ampla, o conselho) vira um acerto ou erro do modelo
 * naquele tipo de tarefa. O registro nasce VAZIO; sem medição, a ordem é exatamente a de antes. Com medição, o peso cresce com o número
 * de amostras (n / (n + K)), então um modelo medido em poucas questões não derruba a heurística. Os valores de escala e K são escolhas de
 * projeto, não resultado de experimento.
 */
export type Amostra = { ok: number; n: number; /** soma das latências, só das chamadas em que foi medida */ ms: number; msN: number };
export type Registro = Record<string, Partial<Record<Tarefa, Amostra>>>;

export const K_PRIOR = 8;
/** pontos de afinidade que uma taxa de acerto de 100% (contra 50%) vale quando há amostras de sobra */
export const ESCALA_MEDIDA = 120;

const TAREFAS: Tarefa[] = ["codigo", "matematica", "criativo", "rapido", "longo", "geral"];
const natural = (x: unknown) => typeof x === "number" && Number.isInteger(x) && x >= 0 && x < 1e9;

/** Lê o registro de um arquivo ou do navegador; descarta o que não bate com o formato (dado de fora não é confiável). */
export function lerRegistro(json: unknown): Registro {
  const out: Registro = {};
  if (!json || typeof json !== "object" || Array.isArray(json)) return out;
  for (const [modelo, porTarefa] of Object.entries(json as Record<string, unknown>)) {
    if (!/^[A-Za-z0-9@._:/-]{1,80}$/.test(modelo) || !porTarefa || typeof porTarefa !== "object") continue;
    for (const t of TAREFAS) {
      const a = (porTarefa as Record<string, Partial<Amostra> | undefined>)[t];
      if (a && natural(a.ok) && natural(a.n) && a.ok! <= a.n! && a.n! > 0) (out[modelo] ??= {})[t] = { ok: a.ok!, n: a.n!, ms: natural(a.ms) ? a.ms! : 0, msN: natural(a.msN) ? a.msN! : 0 };
    }
  }
  return out;
}

/** Soma uma observação, sem alterar o registro original. */
export function registrar(reg: Registro, modelo: string, tarefa: Tarefa, obs: { ok: boolean; ms?: number }): Registro {
  const a = reg[modelo]?.[tarefa] ?? { ok: 0, n: 0, ms: 0, msN: 0 };
  const nova: Amostra = { ok: a.ok + (obs.ok ? 1 : 0), n: a.n + 1, ms: a.ms + (obs.ms ?? 0), msN: a.msN + (obs.ms === undefined ? 0 : 1) };
  return { ...reg, [modelo]: { ...reg[modelo], [tarefa]: nova } };
}

/** Taxa de acerto suavizada (Beta(1,1)): 0 de 1 não vira "0%", 1 de 1 não vira "100%". */
export const taxa = (a: Amostra) => (a.ok + 1) / (a.n + 2);

/** Mesma escala de `afinidade()`, corrigida pelo que foi medido. Sem amostras, é igual a `afinidade()`. */
export function afinidadeMedida(id: string, tarefa: Tarefa, reg: Registro): number {
  const base = afinidade(id, tarefa);
  const a = reg[id]?.[tarefa];
  if (base === -Infinity || !a) return base;
  const peso = a.n / (a.n + K_PRIOR);
  let ajuste = (taxa(a) - 0.5) * ESCALA_MEDIDA * peso;
  if (tarefa === "rapido" && a.msN > 0) ajuste -= Math.min(20, (a.ms / a.msN / 1000) * 2) * peso; // conversa rápida também cobra o tempo medido
  return base + ajuste;
}

/** Como `ordenarPorTarefa` (modelos.ts): estável, e sem registro dá a mesma ordem de antes. */
export function ordenarPorCompetencia<T extends { m: string }>(lista: T[], tarefa: Tarefa, reg: Registro): T[] {
  return lista
    .map((x, i) => ({ x, i, a: afinidadeMedida(x.m, tarefa, reg) }))
    .filter((y) => y.a !== -Infinity)
    .sort((a, b) => b.a - a.a || a.i - b.i)
    .map((y) => y.x);
}

/** Para o painel "Como pensei": de onde veio a ordem de um modelo, em palavras. */
export function porQueEsteModelo(id: string, tarefa: Tarefa, reg: Registro): string {
  const a = reg[id]?.[tarefa];
  if (!a) return "sem medição para esta tarefa: ordem estimada pelo nome e pelo tamanho do modelo";
  return `${a.ok} de ${a.n} acertos medidos nesta tarefa${a.n < K_PRIOR ? " (poucas amostras: a estimativa pelo nome ainda pesa mais)" : ""}`;
}

/** Áreas da bateria ampla (bateriaAmpla.ts) e a tarefa de roteamento a que cada uma pertence. */
export const AREA_TAREFA: Record<string, Tarefa> = {
  cálculo: "matematica",
  álgebra: "matematica",
  combinatória: "matematica",
  "teoria dos números": "matematica",
  geometria: "matematica",
  física: "matematica",
  química: "matematica",
  lógica: "matematica",
  computação: "codigo",
  humanidades: "geral",
};

/** Converte o placar de uma avaliação real em amostras do registro. Área desconhecida é ignorada. */
export function registrarPlacar(reg: Registro, modelo: string, porArea: Record<string, { acertos: number; total: number }>): Registro {
  let r = reg;
  for (const [area, v] of Object.entries(porArea)) {
    const t = AREA_TAREFA[area];
    if (!t) continue;
    for (let i = 0; i < v.total; i++) r = registrar(r, modelo, t, { ok: i < v.acertos });
  }
  return r;
}
