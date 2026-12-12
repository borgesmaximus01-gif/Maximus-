import { criarRng, embaralhar } from "./rng";
import type { Esparso } from "./texto";

export type Amostra = { x: Esparso; y: number };

/** Apaga cada entrada com probabilidade p e reescala as restantes (dropout na entrada). */
function apagar(x: Esparso, p: number, sorteio: () => number): Esparso {
  const idx: number[] = [];
  const val: number[] = [];
  for (let k = 0; k < x.idx.length; k++) {
    if (sorteio() >= p) {
      idx.push(x.idx[k]);
      val.push(x.val[k] / (1 - p));
    }
  }
  return idx.length ? { idx, val } : x;
}

/**
 * Rede neural densa feita do zero: entrada esparsa → camadas ocultas ReLU → softmax.
 * Aprende por retropropagação (gradiente da entropia cruzada calculado à mão) com o otimizador Adam.
 * Pesos de cada camada ficam em "entrada-maior": W[i * saída + j].
 */
export class RedeNeural {
  readonly camadas: number;
  W: Float64Array[] = [];
  b: Float64Array[] = [];
  private mW: Float64Array[] = [];
  private vW: Float64Array[] = [];
  private mb: Float64Array[] = [];
  private vb: Float64Array[] = [];
  private t = 0;

  constructor(
    readonly tam: number[],
    semente = 1,
  ) {
    const rng = criarRng(semente);
    this.camadas = tam.length - 1;
    for (let l = 0; l < this.camadas; l++) {
      const ent = tam[l];
      const sai = tam[l + 1];
      // Inicialização de He, boa para ReLU. A primeira camada é esparsa, então usa fan-in efetivo menor.
      const esc = Math.sqrt(2 / (l === 0 ? Math.min(ent, 64) : ent));
      const w = new Float64Array(ent * sai);
      for (let k = 0; k < w.length; k++) w[k] = rng.normal() * esc;
      this.W.push(w);
      this.b.push(new Float64Array(sai));
      this.mW.push(new Float64Array(w.length));
      this.vW.push(new Float64Array(w.length));
      this.mb.push(new Float64Array(sai));
      this.vb.push(new Float64Array(sai));
    }
  }

  /** Passo à frente. `ativ[l]` é a saída (após ReLU) da camada oculta l; `prob` é o softmax final. */
  frente(x: Esparso): { ativ: Float64Array[]; prob: Float64Array } {
    const ativ: Float64Array[] = [];
    let prob = new Float64Array(0);
    for (let l = 0; l < this.camadas; l++) {
      const sai = this.tam[l + 1];
      const z = Float64Array.from(this.b[l]);
      const W = this.W[l];
      if (l === 0) {
        for (let k = 0; k < x.idx.length; k++) {
          const base = x.idx[k] * sai;
          const v = x.val[k];
          for (let j = 0; j < sai; j++) z[j] += v * W[base + j];
        }
      } else {
        const a = ativ[l - 1];
        for (let i = 0; i < a.length; i++) {
          const ai = a[i];
          if (ai === 0) continue;
          const base = i * sai;
          for (let j = 0; j < sai; j++) z[j] += ai * W[base + j];
        }
      }
      if (l < this.camadas - 1) {
        for (let j = 0; j < sai; j++) if (z[j] < 0) z[j] = 0;
        ativ.push(z);
      } else {
        let m = -Infinity;
        for (let j = 0; j < sai; j++) if (z[j] > m) m = z[j];
        let s = 0;
        for (let j = 0; j < sai; j++) {
          z[j] = Math.exp(z[j] - m);
          s += z[j];
        }
        for (let j = 0; j < sai; j++) z[j] /= s;
        prob = z;
      }
    }
    return { ativ, prob };
  }

  prever(x: Esparso): Float64Array {
    return this.frente(x).prob;
  }

  /** Soma dos gradientes de um lote (sem atualizar) e perda total. Separado para poder ser conferido numericamente. */
  gradientes(lote: Amostra[]): { gW: Float64Array[]; gb: Float64Array[]; perda: number } {
    const gW = this.W.map((w) => new Float64Array(w.length));
    const gb = this.b.map((b) => new Float64Array(b.length));
    let perda = 0;
    for (const { x, y } of lote) {
      const { ativ, prob } = this.frente(x);
      perda -= Math.log(Math.max(prob[y], 1e-12));
      let dz = Float64Array.from(prob);
      dz[y] -= 1;
      for (let l = this.camadas - 1; l >= 0; l--) {
        const sai = this.tam[l + 1];
        const gwl = gW[l];
        const gbl = gb[l];
        for (let j = 0; j < sai; j++) gbl[j] += dz[j];
        if (l === 0) {
          for (let k = 0; k < x.idx.length; k++) {
            const base = x.idx[k] * sai;
            const v = x.val[k];
            for (let j = 0; j < sai; j++) gwl[base + j] += v * dz[j];
          }
        } else {
          const a = ativ[l - 1];
          const ent = a.length;
          const W = this.W[l];
          const dprev = new Float64Array(ent);
          for (let i = 0; i < ent; i++) {
            const base = i * sai;
            const ai = a[i];
            let acc = 0;
            for (let j = 0; j < sai; j++) {
              if (ai !== 0) gwl[base + j] += ai * dz[j];
              acc += W[base + j] * dz[j];
            }
            dprev[i] = ai > 0 ? acc : 0;
          }
          dz = dprev;
        }
      }
    }
    return { gW, gb, perda };
  }

  /** Um passo do Adam sobre um lote. Devolve a perda média do lote. */
  passo(lote: Amostra[], lr = 0.01, l2 = 1e-5): number {
    const { gW, gb, perda } = this.gradientes(lote);
    const n = lote.length || 1;
    const B1 = 0.9;
    const B2 = 0.999;
    this.t++;
    const c1 = 1 - Math.pow(B1, this.t);
    const c2 = 1 - Math.pow(B2, this.t);
    for (let l = 0; l < this.camadas; l++) {
      const W = this.W[l];
      const g = gW[l];
      const m = this.mW[l];
      const v = this.vW[l];
      for (let k = 0; k < W.length; k++) {
        const gk = g[k] / n + l2 * W[k];
        m[k] = B1 * m[k] + (1 - B1) * gk;
        v[k] = B2 * v[k] + (1 - B2) * gk * gk;
        W[k] -= (lr * (m[k] / c1)) / (Math.sqrt(v[k] / c2) + 1e-8);
      }
      const b = this.b[l];
      const gbl = gb[l];
      const mb = this.mb[l];
      const vb = this.vb[l];
      for (let k = 0; k < b.length; k++) {
        const gk = gbl[k] / n;
        mb[k] = B1 * mb[k] + (1 - B1) * gk;
        vb[k] = B2 * vb[k] + (1 - B2) * gk * gk;
        b[k] -= (lr * (mb[k] / c1)) / (Math.sqrt(vb[k] / c2) + 1e-8);
      }
    }
    return perda / n;
  }

  /**
   * Percorre `dados` em lotes embaralhados. Devolve a perda média da época.
   * `descarte` apaga ao acaso essa fração das entradas de cada amostra (regularização): a rede não pode
   * depender de uma única palavra e generaliza melhor para frases novas.
   */
  epoca(dados: Amostra[], lote = 16, lr = 0.01, semente = 0, descarte = 0, l2 = 1e-5): number {
    const rng = criarRng(semente + this.t + 7);
    const ord = embaralhar(dados, rng).map((a) => (descarte > 0 ? { y: a.y, x: apagar(a.x, descarte, rng.proximo) } : a));
    let soma = 0;
    let n = 0;
    for (let i = 0; i < ord.length; i += lote) {
      const parte = ord.slice(i, i + lote);
      soma += this.passo(parte, lr, l2) * parte.length;
      n += parte.length;
    }
    return n ? soma / n : 0;
  }

  acuracia(dados: Amostra[]): number {
    if (!dados.length) return 0;
    let ok = 0;
    for (const { x, y } of dados) {
      const p = this.prever(x);
      let m = 0;
      for (let j = 1; j < p.length; j++) if (p[j] > p[m]) m = j;
      if (m === y) ok++;
    }
    return ok / dados.length;
  }
}
