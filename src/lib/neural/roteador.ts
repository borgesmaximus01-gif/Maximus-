import { MODES } from "../modes";
import { MODE_IDS, type ModeId } from "../security";
import { EXEMPLOS } from "./dadosRoteador";
import { RedeNeural, type Amostra } from "./mlp";
import { criarRng, embaralhar, respirar } from "./rng";
import { caracteristicas, palavras, STOP } from "./texto";

export const BALDES = 2048;
export const OCULTOS = 48;

export type Exemplo = { texto: string; modo: ModeId };
export type Progresso = { epoca: number; total: number; perda: number; acTreino: number; acVal: number };
export type Roteamento = {
  modo: ModeId;
  /** probabilidade por modo, na ordem de MODE_IDS */
  p: number[];
  confianca: number;
  /** ativação dos neurônios da camada oculta (o que a rede "viu") */
  oculta: number[];
};

/** Todos os exemplos de treino embutidos: frases escritas à mão + atalhos de cada modo. */
export function exemplosBase(): Exemplo[] {
  const out: Exemplo[] = [];
  for (const id of MODE_IDS) {
    for (const t of EXEMPLOS[id]) out.push({ texto: t, modo: id });
    const m = MODES.find((x) => x.id === id);
    if (m) for (const t of m.atalhos) out.push({ texto: t, modo: id });
  }
  return out;
}

const paraAmostra = (e: Exemplo): Amostra => ({ x: caracteristicas(e.texto, BALDES), y: MODE_IDS.indexOf(e.modo) });

/**
 * Roteador neural: lê uma frase e diz de qual assunto (modo) ela trata.
 * É uma rede de verdade (2048 → 48 → 10) treinada aqui, no navegador, com retropropagação.
 * O usuário pode corrigi-la: a correção vira um exemplo novo e a rede é ajustada na hora.
 */
export class Roteador {
  rede = new RedeNeural([BALDES, OCULTOS, MODE_IDS.length], 20260);
  treino: Amostra[] = [];
  validacao: Amostra[] = [];
  extras: Exemplo[] = [];
  historico: { perda: number; acVal: number; acTreino: number }[] = [];
  epocas = 0;

  constructor(extras: Exemplo[] = [], semente = 7) {
    this.extras = extras.slice();
    const rng = criarRng(semente);
    const porModo = new Map<ModeId, Exemplo[]>();
    for (const e of exemplosBase()) porModo.set(e.modo, [...(porModo.get(e.modo) ?? []), e]);
    // Separa 15% de cada modo para medir a rede com frases que ela nunca viu.
    for (const lista of porModo.values()) {
      const emb = embaralhar(lista, rng);
      const nVal = Math.max(2, Math.round(emb.length * 0.15));
      this.validacao.push(...emb.slice(0, nVal).map(paraAmostra));
      this.treino.push(...emb.slice(nVal).map(paraAmostra));
    }
    for (const e of this.extras) this.treino.push(paraAmostra(e));
  }

  /** Treina por `epocas` épocas, cedendo o controle ao navegador entre elas. */
  async treinar(epocas = 40, aoProgredir?: (p: Progresso) => void, cancelado?: () => boolean): Promise<void> {
    for (let e = 0; e < epocas; e++) {
      if (cancelado?.()) return;
      const perda = this.rede.epoca(this.treino, 16, 0.01, this.epocas, 0.3, 1e-4);
      this.epocas++;
      const acTreino = this.rede.acuracia(this.treino);
      const acVal = this.rede.acuracia(this.validacao);
      this.historico.push({ perda, acVal, acTreino });
      aoProgredir?.({ epoca: e + 1, total: epocas, perda, acTreino, acVal });
      await respirar();
    }
  }

  rotear(texto: string): Roteamento {
    const x = caracteristicas(texto, BALDES);
    const { ativ, prob } = this.rede.frente(x);
    const p = Array.from(prob);
    let m = 0;
    for (let i = 1; i < p.length; i++) if (p[i] > p[m]) m = i;
    return { modo: MODE_IDS[m], p, confianca: p[m], oculta: Array.from(ativ[0] ?? []) };
  }

  /**
   * Quais palavras puxaram a decisão: tira cada palavra e mede quanto a confiança no modo escolhido cai
   * (oclusão). Valor positivo = a palavra empurrou para este modo.
   */
  explicar(texto: string): { palavra: string; peso: number }[] {
    const base = this.rotear(texto);
    const i = MODE_IDS.indexOf(base.modo);
    const ws = [...new Set(palavras(texto).filter((w) => !STOP.has(w)))].slice(0, 14);
    return ws
      .map((w) => {
        const resto = palavras(texto).filter((x) => x !== w).join(" ");
        const sem = this.rede.prever(caracteristicas(resto, BALDES));
        return { palavra: w, peso: base.p[i] - sem[i] };
      })
      .sort((a, b) => b.peso - a.peso);
  }

  /** Aprende com uma correção do usuário: guarda o exemplo e ajusta a rede (as frases novas pesam mais). */
  async aprender(texto: string, modo: ModeId, passos = 25): Promise<{ antes: Roteamento; depois: Roteamento }> {
    const antes = this.rotear(texto);
    const ex: Exemplo = { texto: texto.slice(0, 300), modo };
    this.extras.push(ex);
    const a = paraAmostra(ex);
    this.treino.push(a);
    for (let k = 0; k < passos; k++) {
      this.rede.passo([a, a, a, ...embaralhar(this.treino, criarRng(k + this.epocas)).slice(0, 13)], 0.01);
      if (k % 8 === 7) await respirar();
    }
    return { antes, depois: this.rotear(texto) };
  }
}

let unico: Promise<Roteador> | null = null;
/** Uma instância por sessão da página, treinada na primeira vez que alguém precisa dela. */
export function roteadorPronto(extras: Exemplo[] = [], aoProgredir?: (p: Progresso) => void): Promise<Roteador> {
  if (!unico) {
    unico = (async () => {
      const r = new Roteador(extras);
      await r.treinar(40, aoProgredir);
      return r;
    })();
  }
  return unico;
}
