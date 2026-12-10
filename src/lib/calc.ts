import type { Profile } from "./security";

export const FATOR_ATIVIDADE = { sedentario: 1.2, leve: 1.375, moderado: 1.55, intenso: 1.725 } as const;

export function imc(pesoKg: number, alturaCm: number) {
  const m = alturaCm / 100;
  const valor = pesoKg / (m * m);
  const faixa =
    valor < 18.5 ? "abaixo do peso" : valor < 25 ? "peso adequado" : valor < 30 ? "sobrepeso" : "obesidade";
  return { valor: round(valor, 1), faixa };
}

/** Mifflin-St Jeor. */
export function tmb(p: Required<Pick<Profile, "pesoKg" | "alturaCm" | "idade" | "sexo">>) {
  const base = 10 * p.pesoKg + 6.25 * p.alturaCm - 5 * p.idade;
  return Math.round(p.sexo === "m" ? base + 5 : base - 161);
}

export function gastoTotal(tmbKcal: number, atividade: keyof typeof FATOR_ATIVIDADE = "leve") {
  return Math.round(tmbKcal * FATOR_ATIVIDADE[atividade]);
}

export type Objetivo = "perder" | "manter" | "ganhar";

export function macros(pesoKg: number, gasto: number, objetivo: Objetivo) {
  const kcal = Math.round(objetivo === "perder" ? gasto * 0.8 : objetivo === "ganhar" ? gasto * 1.1 : gasto);
  const proteina = Math.round(pesoKg * (objetivo === "perder" ? 2.0 : 1.8));
  const gordura = Math.round(pesoKg * 0.9);
  const carbo = Math.max(0, Math.round((kcal - proteina * 4 - gordura * 9) / 4));
  return { kcal, proteina, gordura, carbo };
}

export function aguaLitros(pesoKg: number) {
  return round((pesoKg * 35) / 1000, 1);
}

/** Epley. */
export function umRm(carga: number, reps: number) {
  if (reps <= 1) return round(carga, 1);
  return round(carga * (1 + reps / 30), 1);
}

export function reservaEmergencia(custoMensal: number, meses = 6) {
  return Math.round(custoMensal * meses);
}

export function orcamento503020(renda: number) {
  return { essenciais: Math.round(renda * 0.5), desejos: Math.round(renda * 0.3), futuro: Math.round(renda * 0.2) };
}

/** Meses para juntar `meta` guardando `mensal` com rendimento mensal `taxa` (ex.: 0.008). */
export function mesesParaMeta(meta: number, mensal: number, taxa = 0) {
  if (mensal <= 0) return Infinity;
  if (taxa === 0) return Math.ceil(meta / mensal);
  let saldo = 0;
  let n = 0;
  while (saldo < meta && n < 1200) {
    saldo = saldo * (1 + taxa) + mensal;
    n++;
  }
  return n;
}

export function round(n: number, d = 0) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

export const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
