import { criarRng, respirar, type Rng } from "./rng";
import { norm, palavras } from "./texto";

/**
 * Word2vec (skip-gram com amostragem negativa), implementado do zero.
 * Cada palavra vira um vetor; palavras que aparecem em contextos parecidos ficam perto no espaço.
 * É a "memória semântica" do MAXIMUS: treinada no navegador com os textos que ele conhece.
 */
export type Emb = {
  /** chave (minúscula, sem acento) de cada palavra */
  palavras: string[];
  /** forma para mostrar (com acento), a mais frequente no texto */
  formas: string[];
  contagem: number[];
  /** idf por palavra, calculado sobre as passagens de treino */
  idf: number[];
  dim: number;
  /** V × dim, cada linha com norma 1 */
  vec: Float64Array;
  indice: Map<string, number>;
  /** perda média por época (para o gráfico) */
  perdas: number[];
  /** quantidade de pares (centro, contexto) vistos por época */
  pares: number;
};

export type OpcoesEmb = { dim?: number; janela?: number; negativos?: number; epocas?: number; minContagem?: number; maxVocab?: number; semente?: number; maxPares?: number };
export type ProgressoEmb = { epoca: number; total: number; perda: number };

const sigmoide = (x: number) => (x > 20 ? 1 : x < -20 ? 0 : 1 / (1 + Math.exp(-x)));

export async function treinarEmbeddings(passagens: string[], op: OpcoesEmb = {}, aoProgredir?: (p: ProgressoEmb) => void, cancelado?: () => boolean): Promise<Emb> {
  const dim = op.dim ?? 24;
  const janela = op.janela ?? 4;
  const neg = op.negativos ?? 5;
  const rng = criarRng(op.semente ?? 42);

  // 1. vocabulário
  const toks = passagens.map((p) => palavras(p, true).filter((w) => !/^\d+$/.test(w) && w.length >= 3));
  const cont = new Map<string, number>();
  const df = new Map<string, number>();
  for (const t of toks) {
    for (const w of t) cont.set(w, (cont.get(w) ?? 0) + 1);
    for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
  }
  const total = [...cont.values()].reduce((a, b) => a + b, 0);
  const minC = op.minContagem ?? (total < 8000 ? 2 : 3);
  const vocab = [...cont.entries()]
    .filter(([, c]) => c >= minC)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, op.maxVocab ?? 6000);
  const V = vocab.length;
  const indice = new Map(vocab.map(([w], i) => [w, i]));
  const contagem = vocab.map(([, c]) => c);
  const N = passagens.length;
  const idf = vocab.map(([w]) => Math.log((N + 1) / ((df.get(w) ?? 0) + 1)) + 1);

  // forma de exibição: a grafia com acento mais usada para cada chave
  const grafias = new Map<string, Map<string, number>>();
  for (const texto of passagens) {
    for (const t of texto.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
      const k = norm(t);
      if (!indice.has(k)) continue;
      const m = grafias.get(k) ?? new Map<string, number>();
      m.set(t, (m.get(t) ?? 0) + 1);
      grafias.set(k, m);
    }
  }
  const formas = vocab.map(([w]) => [...(grafias.get(w) ?? new Map([[w, 1]])).entries()].sort((a, b) => b[1] - a[1])[0][0]);

  const vazio: Emb = { palavras: vocab.map(([w]) => w), formas, contagem, idf, dim, vec: new Float64Array(V * dim), indice, perdas: [], pares: 0 };
  if (V < 4) return vazio;

  // 2. sequências de índices (palavras fora do vocabulário somem) e tabela de amostragem negativa (frequência^0,75)
  const seqs = toks.map((t) => t.map((w) => indice.get(w)).filter((i): i is number => i !== undefined)).filter((s) => s.length >= 2);
  const TAB = 50_000;
  const tabela = new Int32Array(TAB);
  {
    const pot = contagem.map((c) => Math.pow(c, 0.75));
    const soma = pot.reduce((a, b) => a + b, 0);
    let i = 0;
    let acum = pot[0] / soma;
    for (let k = 0; k < TAB; k++) {
      tabela[k] = i;
      if (k / TAB > acum && i < V - 1) {
        i++;
        acum += pot[i] / soma;
      }
    }
  }

  // 3. pesos: entrada ~ U(-0.5/dim, 0.5/dim), saída zerada
  const ent = new Float64Array(V * dim);
  const sai = new Float64Array(V * dim);
  for (let k = 0; k < ent.length; k++) ent[k] = (rng.proximo() - 0.5) / dim;

  const tokensTotal = seqs.reduce((a, s) => a + s.length, 0);
  const paresPorEpoca = tokensTotal * janela * 1.1;
  const maxPares = op.maxPares ?? 6_000_000;
  const epocas = Math.max(3, Math.min(op.epocas ?? 30, Math.floor(maxPares / Math.max(1, paresPorEpoca))));
  const lr0 = 0.05;
  const gradC = new Float64Array(dim);
  let passoGlobal = 0;
  const passosTotal = epocas * tokensTotal;
  const perdas: number[] = [];

  for (let ep = 0; ep < epocas; ep++) {
    if (cancelado?.()) break;
    let perdaSoma = 0;
    let perdaN = 0;
    let desdePausa = 0;
    for (const s of seqs) {
      for (let pos = 0; pos < s.length; pos++) {
        const lr = Math.max(lr0 * 0.05, lr0 * (1 - passoGlobal / passosTotal));
        passoGlobal++;
        const c = s[pos];
        const w = 1 + rng.inteiro(janela); // janela efetiva aleatória, como no word2vec original
        const ini = Math.max(0, pos - w);
        const fim = Math.min(s.length - 1, pos + w);
        for (let q = ini; q <= fim; q++) {
          if (q === pos) continue;
          const alvo0 = s[q];
          gradC.fill(0);
          const cb = c * dim;
          for (let d = 0; d <= neg; d++) {
            let alvo: number;
            let rotulo: number;
            if (d === 0) {
              alvo = alvo0;
              rotulo = 1;
            } else {
              alvo = tabela[rng.inteiro(TAB)];
              if (alvo === alvo0) continue;
              rotulo = 0;
            }
            const ob = alvo * dim;
            let f = 0;
            for (let k = 0; k < dim; k++) f += ent[cb + k] * sai[ob + k];
            const p = sigmoide(f);
            const g = (rotulo - p) * lr;
            perdaSoma -= Math.log(Math.max(rotulo ? p : 1 - p, 1e-9));
            perdaN++;
            for (let k = 0; k < dim; k++) {
              gradC[k] += g * sai[ob + k];
              sai[ob + k] += g * ent[cb + k];
            }
          }
          for (let k = 0; k < dim; k++) ent[cb + k] += gradC[k];
          desdePausa++;
        }
        if (desdePausa > 20_000) {
          desdePausa = 0;
          await respirar();
          if (cancelado?.()) break;
        }
      }
    }
    const perda = perdaN ? perdaSoma / perdaN : 0;
    perdas.push(perda);
    aoProgredir?.({ epoca: ep + 1, total: epocas, perda });
    await respirar();
  }

  // 4. vetores finais = entrada + saída (média das duas visões), normalizados
  const vec = new Float64Array(V * dim);
  for (let i = 0; i < V; i++) {
    let n = 0;
    for (let k = 0; k < dim; k++) {
      const v = ent[i * dim + k] + sai[i * dim + k];
      vec[i * dim + k] = v;
      n += v * v;
    }
    n = Math.sqrt(n) || 1;
    for (let k = 0; k < dim; k++) vec[i * dim + k] /= n;
  }
  return { ...vazio, vec, perdas, pares: Math.round(paresPorEpoca) };
}

export const vetorDe = (e: Emb, i: number) => e.vec.subarray(i * e.dim, (i + 1) * e.dim);

export function cosseno(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  let na = 0;
  let nb = 0;
  for (let k = 0; k < a.length; k++) {
    s += a[k] * b[k];
    na += a[k] * a[k];
    nb += b[k] * b[k];
  }
  return na && nb ? s / Math.sqrt(na * nb) : 0;
}

/** Palavras mais próximas de `palavra` no espaço aprendido. */
export function vizinhos(e: Emb, palavra: string, k = 8): { palavra: string; sim: number }[] {
  const i = e.indice.get(palavras(palavra)[0] ?? "");
  if (i === undefined) return [];
  const v = vetorDe(e, i);
  const out: { palavra: string; sim: number }[] = [];
  for (let j = 0; j < e.palavras.length; j++) {
    if (j === i) continue;
    out.push({ palavra: e.formas[j], sim: cosseno(v, vetorDe(e, j)) });
  }
  return out.sort((a, b) => b.sim - a.sim).slice(0, k);
}

/** Vetor de um texto: média das palavras conhecidas, ponderada por idf. Nulo se nenhuma palavra é conhecida. */
export function vetorTexto(e: Emb, texto: string): Float64Array | null {
  const acc = new Float64Array(e.dim);
  let n = 0;
  for (const w of palavras(texto, true)) {
    const i = e.indice.get(w);
    if (i === undefined) continue;
    const p = e.idf[i];
    for (let k = 0; k < e.dim; k++) acc[k] += p * e.vec[i * e.dim + k];
    n++;
  }
  if (!n) return null;
  let norma = 0;
  for (let k = 0; k < e.dim; k++) norma += acc[k] * acc[k];
  norma = Math.sqrt(norma);
  if (!norma) return null;
  for (let k = 0; k < e.dim; k++) acc[k] /= norma;
  return acc;
}

/** Projeta os vetores escolhidos em 3 dimensões (PCA por iteração de potência) e escala para caber numa esfera de raio `raio`. */
export function projetar3d(e: Emb, indices: number[], raio = 3.4): [number, number, number][] {
  const n = indices.length;
  const d = e.dim;
  if (!n) return [];
  const media = new Float64Array(d);
  for (const i of indices) for (let k = 0; k < d; k++) media[k] += e.vec[i * d + k] / n;
  const X = indices.map((i) => Float64Array.from({ length: d }, (_, k) => e.vec[i * d + k] - media[k]));
  const cov = Array.from({ length: d }, () => new Float64Array(d));
  for (const x of X) for (let a = 0; a < d; a++) for (let b = a; b < d; b++) cov[a][b] += (x[a] * x[b]) / n;
  for (let a = 0; a < d; a++) for (let b = 0; b < a; b++) cov[a][b] = cov[b][a];
  const rng: Rng = criarRng(11);
  const eixos: Float64Array[] = [];
  for (let c = 0; c < 3; c++) {
    let v = Float64Array.from({ length: d }, () => rng.normal());
    for (let it = 0; it < 60; it++) {
      const w = new Float64Array(d);
      for (let a = 0; a < d; a++) for (let b = 0; b < d; b++) w[a] += cov[a][b] * v[b];
      for (const u of eixos) {
        let dot = 0;
        for (let k = 0; k < d; k++) dot += w[k] * u[k];
        for (let k = 0; k < d; k++) w[k] -= dot * u[k];
      }
      let nn = 0;
      for (let k = 0; k < d; k++) nn += w[k] * w[k];
      nn = Math.sqrt(nn) || 1;
      for (let k = 0; k < d; k++) w[k] /= nn;
      v = w;
    }
    eixos.push(v);
  }
  const P = X.map((x) => eixos.map((u) => u.reduce((s, uk, k) => s + uk * x[k], 0)));
  let maior = 1e-9;
  for (const p of P) maior = Math.max(maior, Math.hypot(p[0], p[1], p[2]));
  return P.map((p) => [(p[0] / maior) * raio, (p[1] / maior) * raio, (p[2] / maior) * raio] as [number, number, number]);
}

/** K-means simples (inicialização determinística pelo ponto mais distante). Devolve o grupo de cada índice. */
export function agrupar(e: Emb, indices: number[], k = 6, iteracoes = 12): number[] {
  const n = indices.length;
  if (n <= k) return indices.map((_, i) => i % k);
  const d = e.dim;
  const v = (i: number) => e.vec.subarray(indices[i] * d, indices[i] * d + d);
  const centros: Float64Array[] = [Float64Array.from(v(0))];
  while (centros.length < k) {
    let melhor = 0;
    let dist = -1;
    for (let i = 0; i < n; i++) {
      let m = Infinity;
      for (const c of centros) m = Math.min(m, 1 - cosseno(v(i), c));
      if (m > dist) {
        dist = m;
        melhor = i;
      }
    }
    centros.push(Float64Array.from(v(melhor)));
  }
  const grupo = new Array<number>(n).fill(0);
  for (let it = 0; it < iteracoes; it++) {
    for (let i = 0; i < n; i++) {
      let m = -2;
      for (let c = 0; c < k; c++) {
        const s = cosseno(v(i), centros[c]);
        if (s > m) {
          m = s;
          grupo[i] = c;
        }
      }
    }
    for (let c = 0; c < k; c++) {
      const acc = new Float64Array(d);
      let q = 0;
      for (let i = 0; i < n; i++)
        if (grupo[i] === c) {
          q++;
          for (let j = 0; j < d; j++) acc[j] += v(i)[j];
        }
      if (q) centros[c] = acc.map((x) => x / q);
    }
  }
  return grupo;
}
