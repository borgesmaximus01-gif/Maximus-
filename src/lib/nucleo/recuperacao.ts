import { caracteristicas, palavras, type Esparso } from "../neural/texto";

/**
 * Recuperação híbrida compartilhada pela memória e pela Biblioteca Império:
 * palavras exatas (BM25) + semelhança de caracteres/pares de palavras (vetor esparso por hashing, tolera erro de digitação
 * e flexão) + um peso por documento (recência, confiança...) que quem chama calcula.
 * Tudo puro e determinístico: roda no navegador, no servidor e nos testes, sem rede e sem modelo.
 */
export type Doc = { id: string; texto: string; /** peso multiplicativo 0..2 (padrão 1) */ peso?: number };
export type Achado = { id: string; score: number; lexical: number; vetorial: number };

const BALDES = 2048;

function cosseno(a: Esparso, b: Esparso): number {
  const m = new Map<number, number>();
  a.idx.forEach((i, k) => m.set(i, a.val[k]));
  let s = 0;
  b.idx.forEach((i, k) => {
    const v = m.get(i);
    if (v !== undefined) s += v * b.val[k];
  });
  return s;
}

export class Indice {
  private tf: Map<string, number>[] = [];
  private comp: number[] = [];
  private vec: Esparso[] = [];
  private df = new Map<string, number>();
  private compMedio = 1;
  constructor(readonly docs: Doc[]) {
    for (const d of docs) {
      const ws = palavras(d.texto, true);
      const m = new Map<string, number>();
      for (const w of ws) m.set(w, (m.get(w) ?? 0) + 1);
      for (const w of m.keys()) this.df.set(w, (this.df.get(w) ?? 0) + 1);
      this.tf.push(m);
      this.comp.push(ws.length);
      this.vec.push(caracteristicas(d.texto, BALDES));
    }
    this.compMedio = this.comp.reduce((a, b) => a + b, 0) / Math.max(1, this.comp.length) || 1;
  }

  get tamanho() {
    return this.docs.length;
  }

  private bm25(termos: string[], n: number): number {
    const N = this.docs.length;
    let s = 0;
    for (const t of termos) {
      const f = this.tf[n].get(t) ?? 0;
      if (!f) continue;
      const d = this.df.get(t) ?? 0;
      const idf = Math.log(1 + (N - d + 0.5) / (d + 0.5));
      s += (idf * (f * 2.2)) / (f + 1.2 * (0.25 + 0.75 * (this.comp[n] / this.compMedio)));
    }
    return s;
  }

  /** Busca híbrida. `filtro` recebe o índice do documento; devolve só os que passam e têm alguma evidência. */
  buscar(consulta: string, k = 5, filtro?: (i: number) => boolean, minimo = 0.12): Achado[] {
    const termos = [...new Set(palavras(consulta, true))];
    if (!termos.length) return [];
    const q = caracteristicas(consulta, BALDES);
    const brutos: { n: number; lex: number; vet: number }[] = [];
    for (let n = 0; n < this.docs.length; n++) {
      if (filtro && !filtro(n)) continue;
      brutos.push({ n, lex: this.bm25(termos, n), vet: Math.max(0, cosseno(q, this.vec[n])) });
    }
    const maxL = Math.max(1e-9, ...brutos.map((b) => b.lex));
    const maxV = Math.max(1e-9, ...brutos.map((b) => b.vet));
    return brutos
      .map((b) => {
        const lexical = b.lex / maxL;
        const vetorial = b.vet / maxV;
        // sem nenhuma palavra em comum e com vetor fraco não é evidência: evita "o menos ruim" como resposta
        const evidencia = b.lex > 0 ? 1 : b.vet >= 0.2 ? 0.6 : 0;
        const base = (0.6 * lexical + 0.4 * vetorial) * evidencia;
        return { id: this.docs[b.n].id, lexical, vetorial, score: base * (this.docs[b.n].peso ?? 1) };
      })
      .filter((a) => a.score > minimo)
      .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1))
      .slice(0, k);
  }
}

/** Semelhança 0..1 entre dois textos (para detectar duplicatas e correções do mesmo fato). */
export function semelhanca(a: string, b: string): number {
  return Math.max(0, cosseno(caracteristicas(a, BALDES), caracteristicas(b, BALDES)));
}
