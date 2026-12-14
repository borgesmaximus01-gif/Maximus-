import { avaliarRisco } from "./catalogo";

/**
 * Otimização reflexiva de instruções, no estilo GEPA (Genetic-Pareto): o modelo LÊ o que deu errado (a saída e os critérios que falharam),
 * REESCREVE a instrução, e as candidatas competem numa frente de Pareto (cada uma vale por vencer em algum caso, não só pela média).
 * Implementação própria em TypeScript do ALGORITMO descrito no artigo; NÃO usa as bibliotecas DSPy nem GEPA (são Python).
 *
 * Garantias: (1) a escolha final é feita num conjunto de VALIDAÇÃO que a reflexão nunca viu; (2) o relatório compara antes e depois
 * nesse mesmo conjunto; (3) só devolve proposta se melhorou de verdade; (4) a proposta NÃO é aplicada: vira uma nova versão pendente de aprovação;
 * (5) há teto de chamadas ao modelo (o custo é só a cota da IA do dono; nenhum serviço pago).
 * O avaliador é determinístico (critérios escritos pelo dono): não há "modelo juiz" que possa se enganar ou ser enganado.
 */
export type Msg = { role: "system" | "user" | "assistant"; content: string };
export type Criterio = { tipo: "contem" | "naoContem" | "regex"; valor: string };
export type Caso = { id: string; entrada: string; criterios: Criterio[] };
export type LLM = (m: Msg[]) => Promise<string>;

export function checar(saida: string, c: Criterio): boolean {
  const s = saida.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const v = c.valor.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (c.tipo === "contem") return s.includes(v);
  if (c.tipo === "naoContem") return !s.includes(v);
  try { return new RegExp(c.valor, "i").test(saida); } catch { return false; }
}
export const descrever = (c: Criterio) => (c.tipo === "contem" ? `deveria conter «${c.valor}»` : c.tipo === "naoContem" ? `não deveria conter «${c.valor}»` : `deveria casar com /${c.valor}/`);

export type Resultado = { nota: number; falhas: string[]; saida: string };
export class SemOrcamento extends Error { constructor() { super("orçamento de chamadas esgotado"); } }

class Orcamento {
  usadas = 0;
  constructor(public max: number) {}
  gastar() { if (this.usadas >= this.max) throw new SemOrcamento(); this.usadas++; }
}

async function rodarCaso(llm: LLM, instrucoes: string, caso: Caso, orc: Orcamento): Promise<Resultado> {
  orc.gastar();
  const saida = (await llm([{ role: "system", content: instrucoes }, { role: "user", content: caso.entrada }])).slice(0, 3000);
  const falhas = caso.criterios.filter((c) => !checar(saida, c)).map(descrever);
  return { nota: caso.criterios.length ? 1 - falhas.length / caso.criterios.length : 1, falhas, saida };
}
const media = (r: Resultado[]) => (r.length ? r.reduce((a, x) => a + x.nota, 0) / r.length : 0);

/** Nota média de uma instrução num conjunto de casos (sem otimizar nada). Usada também para o "antes/depois". */
export async function avaliar(llm: LLM, instrucoes: string, casos: Caso[], orc = new Orcamento(Infinity)): Promise<{ nota: number; porCaso: Resultado[] }> {
  const porCaso: Resultado[] = [];
  for (const c of casos) porCaso.push(await rodarCaso(llm, instrucoes, c, orc));
  return { nota: media(porCaso), porCaso };
}

function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }

type Cand = { instrucoes: string; pai: number | null; treino: number[] };
export type Relatorio = {
  melhorou: boolean;
  antes: { treino: number; validacao: number };
  depois: { treino: number; validacao: number };
  instrucoes: string;
  chamadas: number;
  geracoes: { n: number; pai: number; filho: number; notaPai: number; notaFilho: number; aceito: boolean }[];
  motivo: string;
};

export async function otimizar(o: { llm: LLM; instrucoes: string; treino: Caso[]; validacao: Caso[]; orcamento?: number; minilote?: number; semente?: number; sinal?: AbortSignal }): Promise<Relatorio> {
  if (o.treino.length < 2 || o.validacao.length < 1) throw new Error("Preciso de pelo menos 2 casos de treino e 1 de validação.");
  const orc = new Orcamento(Math.min(o.orcamento ?? 40, 200));
  const rnd = rng(o.semente ?? 7);
  const lote = Math.min(o.minilote ?? 2, o.treino.length);
  const pool: Cand[] = [];
  const geracoes: Relatorio["geracoes"] = [];
  const semente0 = await avaliar(o.llm, o.instrucoes, o.treino, orc);
  pool.push({ instrucoes: o.instrucoes, pai: null, treino: semente0.porCaso.map((r) => r.nota) });
  const antesVal = await avaliar(o.llm, o.instrucoes, o.validacao, orc);
  let motivo = "orçamento ou gerações esgotados";
  try {
    for (let g = 1; g <= 30; g++) {
      if (o.sinal?.aborted) { motivo = "cancelado"; break; }
      // frente de Pareto: quem é o melhor em pelo menos um caso de treino
      const venceu = pool.map(() => 0);
      for (let k = 0; k < o.treino.length; k++) {
        const topo = Math.max(...pool.map((p) => p.treino[k]));
        pool.forEach((p, i) => { if (p.treino[k] === topo) venceu[i]++; });
      }
      if (pool.every((p) => p.treino.every((x) => x === 1))) { motivo = "a instrução já acerta todos os casos de treino"; break; }
      let sorteio = rnd() * venceu.reduce((a, b) => a + b, 0);
      let pai = 0;
      for (let i = 0; i < venceu.length; i++) { sorteio -= venceu[i]; if (sorteio < 0) { pai = i; break; } }
      const idx = o.treino.map((_, i) => i).sort(() => rnd() - 0.5).slice(0, lote);
      const rPai = [];
      for (const i of idx) rPai.push(await rodarCaso(o.llm, pool[pai].instrucoes, o.treino[i], orc));
      if (rPai.every((r) => r.nota === 1)) continue; // nada a aprender neste minilote
      orc.gastar();
      const relato = rPai.map((r, j) => `CASO: ${o.treino[idx[j]].entrada}\nSAÍDA: ${r.saida.slice(0, 500)}\nPROBLEMAS: ${r.falhas.length ? r.falhas.join("; ") : "nenhum"}`).join("\n---\n");
      const novo = (await o.llm([
        { role: "system", content: "Você melhora instruções de método dadas a um assistente. Leia a instrução atual e o que deu errado, e escreva uma instrução melhor que corrija os problemas sem piorar o resto. Responda APENAS com o texto da nova instrução (máx. 1500 caracteres), sem comentários." },
        { role: "user", content: `INSTRUÇÃO ATUAL:\n${pool[pai].instrucoes}\n\nEXECUÇÕES:\n${relato}` },
      ])).trim().replace(/^```\w*\n?|```$/g, "").slice(0, 1500);
      if (novo.length < 10 || novo === pool[pai].instrucoes || avaliarRisco(novo).bloqueios.length) { geracoes.push({ n: g, pai, filho: -1, notaPai: media(rPai), notaFilho: 0, aceito: false }); continue; }
      const rFilho = [];
      for (const i of idx) rFilho.push(await rodarCaso(o.llm, novo, o.treino[i], orc));
      const aceito = media(rFilho) > media(rPai);
      let filhoIdx = -1;
      if (aceito) {
        const todos = await avaliar(o.llm, novo, o.treino, orc);
        pool.push({ instrucoes: novo, pai, treino: todos.porCaso.map((r) => r.nota) });
        filhoIdx = pool.length - 1;
      }
      geracoes.push({ n: g, pai, filho: filhoIdx, notaPai: media(rPai), notaFilho: media(rFilho), aceito });
    }
  } catch (e) {
    if (!(e instanceof SemOrcamento)) throw e;
    motivo = "orçamento de chamadas esgotado";
  }
  // escolha final no conjunto de validação (que a reflexão nunca viu). Orçamento extra só para isso, para a escolha não ficar à mercê do teto.
  const finalistas = pool.map((p, i) => ({ p, i, m: media(p.treino.map((nota) => ({ nota, falhas: [], saida: "" }))) })).sort((a, b) => b.m - a.m).slice(0, 3);
  const livre = new Orcamento(Infinity);
  let melhor = { instrucoes: o.instrucoes, treino: pool[0].treino.reduce((a, b) => a + b, 0) / pool[0].treino.length, validacao: antesVal.nota };
  for (const f of finalistas) {
    if (f.i === 0) continue;
    const v = await avaliar(o.llm, f.p.instrucoes, o.validacao, livre);
    if (v.nota > melhor.validacao || (v.nota === melhor.validacao && v.nota > antesVal.nota && f.p.instrucoes.length < melhor.instrucoes.length)) melhor = { instrucoes: f.p.instrucoes, treino: f.m, validacao: v.nota };
  }
  const melhorou = melhor.instrucoes !== o.instrucoes && melhor.validacao > antesVal.nota;
  return {
    melhorou,
    antes: { treino: semente0.nota, validacao: antesVal.nota },
    depois: melhorou ? { treino: melhor.treino, validacao: melhor.validacao } : { treino: semente0.nota, validacao: antesVal.nota },
    instrucoes: melhorou ? melhor.instrucoes : o.instrucoes,
    chamadas: orc.usadas + livre.usadas,
    geracoes,
    motivo: melhorou ? motivo : `${motivo}; nenhuma candidata superou a original na validação`,
  };
}
