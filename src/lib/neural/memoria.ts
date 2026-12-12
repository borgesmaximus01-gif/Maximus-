import { cosseno, projetar3d, agrupar, treinarEmbeddings, vetorDe, vetorTexto, type Emb, type OpcoesEmb, type ProgressoEmb } from "./embeddings";
import { palavras } from "./texto";

export type Fonte = "app" | "doc" | "web" | "conversa";
export type Passagem = { id: string; fonte: Fonte; titulo: string; url?: string; texto: string };

/** Corta um texto longo em passagens de ~`tam` caracteres, em fim de frase quando possível. */
export function passagensDeTexto(base: Omit<Passagem, "id" | "texto">, texto: string, tam = 480, max = 120): Passagem[] {
  const out: Passagem[] = [];
  const limpo = texto.replace(/\s+/g, " ").trim();
  let i = 0;
  while (i < limpo.length && out.length < max) {
    let fim = Math.min(limpo.length, i + tam);
    if (fim < limpo.length) {
      const p = Math.max(limpo.lastIndexOf(". ", fim), limpo.lastIndexOf("; ", fim));
      if (p > i + tam * 0.5) fim = p + 1;
      else {
        const s = limpo.lastIndexOf(" ", fim);
        if (s > i + tam * 0.5) fim = s;
      }
    }
    const t = limpo.slice(i, fim).trim();
    if (t.length > 40) out.push({ ...base, id: `${base.fonte}:${base.titulo.slice(0, 24)}:${out.length}`, texto: t });
    i = fim;
  }
  return out;
}

export type Memoria = {
  passagens: Passagem[];
  emb: Emb;
  /** vetor (normalizado) de cada passagem, P × dim; nulo vira vetor zerado */
  pvec: Float64Array;
  /** termos por passagem para a busca por palavras (BM25 simplificado) */
  tf: Map<string, number>[];
  comp: number[];
  compMedio: number;
  df: Map<string, number>;
  /** conceitos exibidos no mapa */
  nos: No[];
  /** pesos de ligação entre conceitos (lista de adjacência) */
  adj: { j: number; w: number }[][];
  arestas: [number, number, number][];
};
export type No = { i: number; palavra: string; peso: number; grupo: number; p: [number, number, number] };

const NOS_MAX = 150;

export async function construirMemoria(passagens: Passagem[], op: OpcoesEmb = {}, aoProgredir?: (p: ProgressoEmb) => void, cancelado?: () => boolean): Promise<Memoria> {
  const emb = await treinarEmbeddings(
    passagens.map((p) => p.texto),
    op,
    aoProgredir,
    cancelado,
  );
  return montar(passagens, emb);
}

export function montar(passagens: Passagem[], emb: Emb): Memoria {
  const d = emb.dim;
  const pvec = new Float64Array(passagens.length * d);
  const tf: Map<string, number>[] = [];
  const comp: number[] = [];
  const df = new Map<string, number>();
  passagens.forEach((p, n) => {
    const v = vetorTexto(emb, p.texto);
    if (v) pvec.set(v, n * d);
    const m = new Map<string, number>();
    const ws = palavras(p.texto, true);
    for (const w of ws) m.set(w, (m.get(w) ?? 0) + 1);
    for (const w of m.keys()) df.set(w, (df.get(w) ?? 0) + 1);
    tf.push(m);
    comp.push(ws.length);
  });
  const compMedio = comp.reduce((a, b) => a + b, 0) / Math.max(1, comp.length);

  // nós do mapa: as palavras mais frequentes que o modelo conhece
  const ordem = emb.palavras.map((_, i) => i).sort((a, b) => emb.contagem[b] - emb.contagem[a]);
  const idxs = ordem.slice(0, NOS_MAX);
  const pos = projetar3d(emb, idxs);
  const grupos = agrupar(emb, idxs, 6);
  const maxC = Math.max(1, ...idxs.map((i) => emb.contagem[i]));
  const nos: No[] = idxs.map((i, k) => ({ i, palavra: emb.formas[i], peso: Math.sqrt(emb.contagem[i] / maxC), grupo: grupos[k], p: pos[k] }));

  // arestas: vizinhos mais próximos no espaço aprendido (cada nó liga aos 4 mais parecidos)
  const adj: { j: number; w: number }[][] = nos.map(() => []);
  const seen = new Set<string>();
  const arestas: [number, number, number][] = [];
  nos.forEach((a, ia) => {
    const sims = nos.map((b, ib) => ({ ib, s: ib === ia ? -2 : cosseno(vetorDe(emb, a.i), vetorDe(emb, b.i)) })).sort((x, y) => y.s - x.s).slice(0, 4);
    for (const { ib, s } of sims) {
      if (s <= 0.15) continue;
      adj[ia].push({ j: ib, w: s });
      const key = ia < ib ? `${ia}-${ib}` : `${ib}-${ia}`;
      if (!seen.has(key)) {
        seen.add(key);
        arestas.push([Math.min(ia, ib), Math.max(ia, ib), s]);
      }
      if (!adj[ib].some((e) => e.j === ia)) adj[ib].push({ j: ia, w: s });
    }
  });
  return { passagens, emb, pvec, tf, comp, compMedio, df, nos, adj, arestas };
}

export type Achado = { passagem: Passagem; score: number; neural: number; lexical: number };

/** BM25 simplificado: pontua uma passagem pelos termos da consulta. */
function bm25(m: Memoria, termos: string[], n: number): number {
  const N = m.passagens.length;
  let s = 0;
  for (const t of termos) {
    const f = m.tf[n].get(t) ?? 0;
    if (!f) continue;
    const d = m.df.get(t) ?? 0;
    const idf = Math.log(1 + (N - d + 0.5) / (d + 0.5));
    s += (idf * (f * 2.2)) / (f + 1.2 * (0.25 + 0.75 * (m.comp[n] / (m.compMedio || 1))));
  }
  return s;
}

/**
 * Busca híbrida: semelhança entre vetores (rede neural) + palavras exatas (BM25), cada uma normalizada.
 * A parte neural acha passagens que falam do mesmo assunto com outras palavras.
 */
export function buscar(m: Memoria, consulta: string, k = 5, fontes?: Fonte[]): Achado[] {
  const q = vetorTexto(m.emb, consulta);
  const termos = [...new Set(palavras(consulta, true))];
  const d = m.emb.dim;
  const brutos = m.passagens.map((p, n) => {
    const neural = q ? cosseno(q, m.pvec.subarray(n * d, (n + 1) * d)) : 0;
    const lexical = bm25(m, termos, n);
    return { n, p, neural, lexical };
  });
  const maxL = Math.max(1e-9, ...brutos.map((b) => b.lexical));
  return brutos
    .filter((b) => !fontes || fontes.includes(b.p.fonte))
    .map((b) => ({ passagem: b.p, neural: Math.max(0, b.neural), lexical: b.lexical / maxL, score: 0.55 * Math.max(0, b.neural) + 0.45 * (b.lexical / maxL) }))
    .filter((a) => a.score > 0.12)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

export type Pensamento = {
  /** ativação de cada nó do mapa em cada passo da propagação */
  passos: Float64Array[];
  /** conceitos ativados no fim, do mais ao menos forte */
  conceitos: { palavra: string; a: number; no: number }[];
  /** palavras da pergunta que a rede reconhece (e as que não conhece) */
  conhecidas: string[];
  desconhecidas: string[];
};

/**
 * "Pensar" = propagação de ativação numa rede associativa: a pergunta acende os conceitos que ela cita e,
 * a cada passo, a ativação escorre pelas ligações aprendidas (vizinhos no espaço de vetores) para conceitos
 * relacionados, com inibição lateral (só os mais fortes sobrevivem). O resultado são as associações da rede.
 */
export function pensar(m: Memoria, consulta: string, passosN = 5): Pensamento {
  const n = m.nos.length;
  const porIndice = new Map(m.nos.map((no, k) => [no.i, k]));
  const a0 = new Float64Array(n);
  const conhecidas: string[] = [];
  const desconhecidas: string[] = [];
  for (const w of new Set(palavras(consulta, true))) {
    const i = m.emb.indice.get(w);
    if (i === undefined) {
      desconhecidas.push(w);
      continue;
    }
    conhecidas.push(w);
    const k = porIndice.get(i);
    if (k !== undefined) a0[k] = Math.max(a0[k], 1);
    else {
      // palavra conhecida mas fora do mapa: acende os 3 conceitos do mapa mais parecidos com ela
      const v = vetorDe(m.emb, i);
      m.nos
        .map((no, kk) => ({ kk, s: cosseno(v, vetorDe(m.emb, no.i)) }))
        .sort((x, y) => y.s - x.s)
        .slice(0, 3)
        .forEach(({ kk, s }) => (a0[kk] = Math.max(a0[kk], Math.max(0, s))));
    }
  }
  const passos: Float64Array[] = [a0];
  let a = a0;
  for (let t = 0; t < passosN; t++) {
    const prox = new Float64Array(n);
    for (let j = 0; j < n; j++) {
      if (!a[j]) continue;
      for (const { j: v, w } of m.adj[j]) prox[v] += a[j] * w;
    }
    const nova = new Float64Array(n);
    for (let j = 0; j < n; j++) nova[j] = 0.55 * a[j] + 0.45 * prox[j];
    // inibição lateral: só os 14 mais ativos continuam
    const corte = [...nova].sort((x, y) => y - x)[Math.min(13, n - 1)] ?? 0;
    let maior = 1e-12;
    for (let j = 0; j < n; j++) {
      if (nova[j] < corte) nova[j] = 0;
      maior = Math.max(maior, nova[j]);
    }
    for (let j = 0; j < n; j++) nova[j] /= maior;
    passos.push(nova);
    a = nova;
  }
  const fim = passos[passos.length - 1];
  const conceitos = m.nos
    .map((no, k) => ({ palavra: no.palavra, a: fim[k], no: k }))
    .filter((c) => c.a > 0.05)
    .sort((x, y) => y.a - x.a)
    .slice(0, 12);
  return { passos, conceitos, conhecidas, desconhecidas };
}
