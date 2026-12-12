/**
 * Competência por agente e por categoria de tarefa, e escolha de equipe. O coordenador escolhe por RESULTADO anterior, disponibilidade e
 * custo, e não por quem "parece" mais indicado. Sem histórico, a escolha vem só da especialidade declarada, e isso é dito (fonte "declarada").
 */
export type Amostra = { ok: number; n: number };
export type Historico = Record<string, Record<string, Amostra>>;
export type Candidato = { id: string; especialidades: string[]; disponivel: boolean; /** custo relativo de uma chamada (0 = grátis e rápido, 1 = o mais caro) */ custo: number };
export type Escolha = { id: string; nota: number; fonte: "medida" | "declarada"; amostras: number };

export function registrar(h: Historico, agente: string, categoria: string, ok: boolean): Historico {
  const a = h[agente]?.[categoria] ?? { ok: 0, n: 0 };
  return { ...h, [agente]: { ...h[agente], [categoria]: { ok: a.ok + (ok ? 1 : 0), n: a.n + 1 } } };
}

const K = 6;
const PESO_CUSTO = 0.15;

export function pontuar(c: Candidato, categoria: string, h: Historico): Escolha | null {
  if (!c.disponivel) return null;
  const a = h[c.id]?.[categoria];
  const priori = c.especialidades.includes(categoria) ? 0.6 : 0.3; // palpite declarado, nunca medido
  const n = a?.n ?? 0;
  const medida = a ? (a.ok + 1) / (a.n + 2) : priori;
  const w = n / (n + K);
  return { id: c.id, nota: (1 - w) * priori + w * medida - PESO_CUSTO * c.custo, fonte: n > 0 ? "medida" : "declarada", amostras: n };
}

export function ranquear(candidatos: Candidato[], categoria: string, h: Historico): Escolha[] {
  return candidatos.map((c) => pontuar(c, categoria, h)).filter((x): x is Escolha => x !== null).sort((a, b) => b.nota - a.nota || a.id.localeCompare(b.id));
}

export type Equipe = { planejador?: string; executor?: string; especialista?: string; avaliador?: string };

/**
 * Papéis separados para tarefa complexa: planejador, executor, especialista técnico e avaliador independente. Ninguém ocupa dois papéis,
 * de modo que o avaliador nunca é quem executou nem quem planejou. Faltando gente, o papel fica vazio (e isso aparece), sem improvisar.
 */
export function montarEquipe(candidatos: Candidato[], categoria: string, h: Historico, planejadores: string[] = []): Equipe {
  const ordem = ranquear(candidatos, categoria, h).map((e) => e.id);
  const usados = new Set<string>();
  const pegar = (preferidos?: string[]) => {
    const id = (preferidos ? ordem.find((x) => preferidos.includes(x) && !usados.has(x)) : undefined) ?? ordem.find((x) => !usados.has(x));
    if (id) usados.add(id);
    return id;
  };
  const executor = pegar();
  const especialista = pegar(candidatos.filter((c) => c.especialidades.includes(categoria)).map((c) => c.id));
  const planejador = pegar(planejadores);
  const avaliador = pegar(); // o que sobrar de melhor, diferente dos três
  return { planejador, executor, especialista, avaliador };
}

/** Pedidos iguais (ignorando caixa, acento e pontuação) não vão a dois agentes: o segundo reaproveita o primeiro. */
export function semRedundancia<T extends { pedido: string }>(tarefas: T[]): { unicas: T[]; reaproveita: Map<T, T> } {
  const chave = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const vistas = new Map<string, T>();
  const unicas: T[] = [];
  const reaproveita = new Map<T, T>();
  for (const t of tarefas) {
    const k = chave(t.pedido);
    const antes = vistas.get(k);
    if (antes) reaproveita.set(t, antes);
    else (vistas.set(k, t), unicas.push(t));
  }
  return { unicas, reaproveita };
}
