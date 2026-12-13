import type { ConselhoServidor } from "./conselho";

/**
 * Regimes de raciocínio. Cada um só muda como o conselho existente é usado; nenhum inventa modelo nem resposta.
 * - rapido: um modelo só (o juiz), sem reunir ninguém. Gasta o mínimo de cota.
 * - inteligente: o padrão; o conselho se reúne só quando a pergunta é difícil.
 * - conselho: reúne as vozes escolhidas para a tarefa em toda mensagem.
 * - fullpower: todas as vozes disponíveis, com debate (revisão cruzada) antes da síntese do juiz. Gasta mais cota (o orçamento do servidor continua valendo).
 */
export const REGIMES = ["rapido", "inteligente", "conselho", "fullpower"] as const;
export type Regime = (typeof REGIMES)[number];
export const H_REGIME = "x-maximus-regime";
export const CHAVE_REGIME = "maximus.regime.v1";

export const ROTULO_REGIME: Record<Regime, { nome: string; texto: string }> = {
  rapido: { nome: "Rápido", texto: "Um modelo só, resposta direta. Gasta o mínimo do limite grátis." },
  inteligente: { nome: "Inteligente", texto: "O conselho só se reúne quando a pergunta é difícil." },
  conselho: { nome: "Conselho", texto: "Vários modelos respondem juntos e o juiz sintetiza, em toda mensagem." },
  fullpower: { nome: "Full Power", texto: "Todos os modelos disponíveis, com revisão cruzada antes da síntese. Gasta mais cota." },
};

export const ehRegime = (x: unknown): x is Regime => typeof x === "string" && (REGIMES as readonly string[]).includes(x);

export function regimeDoCabecalho(h: Headers): Regime {
  const v = h.get(H_REGIME);
  return ehRegime(v) ? v : "inteligente";
}

export function aplicarRegime(c: ConselhoServidor, regime: Regime): ConselhoServidor {
  switch (regime) {
    case "rapido":
      return { ...c, vozes: [c.juiz], reservas: c.reservas, sempre: false, debate: false, rotear: false };
    case "inteligente":
      return c;
    case "conselho":
      return { ...c, sempre: true, debate: false, rotear: true };
    case "fullpower":
      // sem roteamento: nenhuma voz é cortada; as reservas continuam só para trocar quem falhar
      return { ...c, sempre: true, debate: true, rotear: false };
  }
}

export function lerRegime(): Regime {
  try {
    const v = typeof localStorage === "undefined" ? null : localStorage.getItem(CHAVE_REGIME);
    return ehRegime(v) ? v : "inteligente";
  } catch {
    return "inteligente";
  }
}
export function salvarRegime(r: Regime) {
  try {
    localStorage.setItem(CHAVE_REGIME, r);
  } catch {
    /* sem armazenamento: vale o padrão */
  }
}
