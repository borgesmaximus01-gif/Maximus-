import { estimar, chaveMetrica, type Metricas, type Estimativa } from "./metricas";
import { PROVEDORES } from "../cerebroia";
import { perfilDe, type Especialidade, type Perfil } from "./modelos";
import type { Complexidade } from "./intencao";
import type { Membro } from "../conselho";

/**
 * Escolhe a COMBINAÇÃO de modelos para cada tarefa, sem usar todos em tudo:
 *   simples  -> 1 modelo (o melhor pela relação qualidade/velocidade)
 *   media    -> cascata: um modelo rápido faz o rascunho e um forte refina (2 chamadas)
 *   complexa -> paralelo: até 3 vozes + juiz
 *   critica  -> paralelo com debate, até 4 vozes, juiz e revisor independente
 * Usa as métricas MEDIDAS quando existem e o palpite do catálogo quando não. Modelos indisponíveis (3 falhas
 * seguidas) e pagos ficam fora; o motivo vai no resultado, para ser mostrado e auditado.
 */
export type Estrategia = "direto" | "cascata" | "paralelo" | "debate";
export type Candidato = { membro: Membro; perfil: Perfil; est: Estimativa; score: number; chave: string };
export type Escolha = { estrategia: Estrategia; vozes: Membro[]; juiz: Membro; revisor?: Membro; motivo: string; excluidos: string[]; candidatos: Candidato[] };

const PESOS: Record<string, { q: number; v: number; d: number }> = {
  rapido: { q: 0.25, v: 0.5, d: 0.25 },
  normal: { q: 0.45, v: 0.2, d: 0.35 },
  fundo: { q: 0.65, v: 0.05, d: 0.3 },
};

export function pontuar(est: Estimativa, perfil: Perfil, foco: Especialidade | null, peso: keyof typeof PESOS): number {
  const p = PESOS[peso];
  const vel = 1 - Math.min(1, est.lat / 60_000);
  let s = p.q * est.qual + p.v * vel + p.d * est.disp;
  if (foco && perfil.esp.includes(foco)) s += 0.08;
  if (est.estado === "instavel") s -= 0.15;
  return s;
}

export function escolher(membros: Membro[], complexidade: Complexidade, metricas: Metricas, opc: { foco?: Especialidade | null; permitirPago?: boolean; emUso?: Membro[] } = {}): Escolha | null {
  const excluidos: string[] = [];
  const peso: keyof typeof PESOS = complexidade === "simples" ? "rapido" : complexidade === "media" ? "normal" : "fundo";
  const vistos = new Set<string>();
  const cands: Candidato[] = [];
  for (const m of membros) {
    const perfil = perfilDe(m.p, m.m);
    const chave = chaveMetrica(PROVEDORES[m.p].base, m.m);
    const nome = `${perfil.rotulo} (${m.p})`;
    if (vistos.has(`${m.p}|${m.m.replace(/:free$/, "")}`)) continue;
    vistos.add(`${m.p}|${m.m.replace(/:free$/, "")}`);
    if (perfil.pago && !opc.permitirPago) {
      excluidos.push(`${nome}: modelo pago, fora da seleção automática`);
      continue;
    }
    const est = estimar(metricas[chave], perfil.prior);
    if (est.estado === "indisponivel") {
      excluidos.push(`${nome}: indisponível (falhas seguidas medidas)`);
      continue;
    }
    cands.push({ membro: m, perfil, est, chave, score: pontuar(est, perfil, opc.foco ?? null, peso) });
  }
  if (!cands.length) return null;
  const ord = [...cands].sort((a, b) => b.score - a.score);
  const forte = [...cands].sort((a, b) => b.est.qual + (b.est.disp - 0.5) * 0.2 - (a.est.qual + (a.est.disp - 0.5) * 0.2))[0];
  const rapido = [...cands].sort((a, b) => a.est.lat - b.est.lat)[0];
  const resumoNota = (c: Candidato) => `${c.perfil.rotulo} (${c.est.medido ? `medido, ${c.est.amostras} chamada(s)` : "palpite do catálogo"})`;

  let estrategia: Estrategia;
  let vozes: Membro[];
  let motivo: string;
  if (complexidade === "simples" || ord.length === 1) {
    estrategia = "direto";
    vozes = [ord[0].membro];
    motivo = `tarefa simples: só ${resumoNota(ord[0])}`;
  } else if (complexidade === "media") {
    if (rapido.chave !== forte.chave) {
      estrategia = "cascata";
      vozes = [rapido.membro, forte.membro];
      motivo = `cascata: rascunho com ${resumoNota(rapido)} e refinamento com ${resumoNota(forte)}`;
    } else {
      estrategia = "direto";
      vozes = [forte.membro];
      motivo = `um modelo basta: ${resumoNota(forte)} é o melhor e o mais rápido`;
    }
  } else {
    const n = complexidade === "complexa" ? 3 : 4;
    estrategia = complexidade === "critica" ? "debate" : "paralelo";
    vozes = ord.slice(0, n).map((c) => c.membro);
    motivo = `${estrategia}: ${ord.slice(0, n).map(resumoNota).join(", ")}`;
  }
  const juiz = forte.membro;
  let revisor: Membro | undefined;
  if (complexidade === "critica" || complexidade === "complexa") {
    // revisão independente: prefere um modelo diferente do juiz
    revisor = ord.find((c) => c.chave !== forte.chave)?.membro;
  }
  return { estrategia, vozes, juiz, revisor, motivo, excluidos, candidatos: ord };
}
