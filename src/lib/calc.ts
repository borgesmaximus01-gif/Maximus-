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

/* ------------------------------------------------------------------ laboratório */

const MIN_CICLO = 90;
const MIN_ADORMECER = 15;

const toMin = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h > 23 || mi > 59 ? null : h * 60 + mi;
};
const fromMin = (t: number) => {
  const x = ((t % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
};

export type OpcaoSono = { ciclos: number; horas: number; hora: string };

/** Ciclos de ~90 min + 15 min para adormecer. Estimativa: o tempo de cada ciclo varia de pessoa para pessoa. */
export function sonoParaAcordar(acordar: string): OpcaoSono[] | null {
  const t = toMin(acordar);
  if (t === null) return null;
  return [6, 5, 4].map((c) => ({ ciclos: c, horas: round((c * MIN_CICLO) / 60, 1), hora: fromMin(t - c * MIN_CICLO - MIN_ADORMECER) }));
}
export function sonoParaDormir(dormir: string): OpcaoSono[] | null {
  const t = toMin(dormir);
  if (t === null) return null;
  return [4, 5, 6].map((c) => ({ ciclos: c, horas: round((c * MIN_CICLO) / 60, 1), hora: fromMin(t + MIN_ADORMECER + c * MIN_CICLO) }));
}

/** Percentuais de 1RM com carga e repetições estimadas (inverso de Epley). */
export function tabelaRM(rm: number) {
  return [100, 95, 90, 85, 80, 75, 70, 65, 60].map((pct) => {
    const carga = round((rm * pct) / 100, 1);
    const reps = pct === 100 ? 1 : Math.max(1, Math.round(30 * (rm / carga - 1)));
    return { pct, carga, reps };
  });
}

/** Saldo mês a mês guardando `mensal` com rendimento mensal `taxa` (0.008 = 0,8%). */
export function serieJuros(inicial: number, mensal: number, taxa: number, meses: number) {
  const out: { x: number; y: number }[] = [{ x: 0, y: round(inicial, 2) }];
  let saldo = inicial;
  for (let i = 1; i <= meses; i++) {
    saldo = saldo * (1 + taxa) + mensal;
    out.push({ x: i, y: round(saldo, 2) });
  }
  return out;
}

export const INTERVALOS_REVISAO = [1, 3, 7, 14, 30, 60] as const;

const pad = (n: number) => String(n).padStart(2, "0");
/** Soma dias a uma data AAAA-MM-DD sem depender de fuso horário. */
export function somaDias(iso: string, dias: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + dias);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}
export const revisoes = (inicio: string) => INTERVALOS_REVISAO.map((d) => ({ dias: d, data: somaDias(inicio, d) }));

/**
 * Curva de esquecimento ILUSTRATIVA (decaimento exponencial). Cada revisão multiplica a "estabilidade" da memória.
 * Não é medição: mostra a forma do efeito, não valores reais de uma pessoa.
 */
export function curvaRetencao(dias = 60, comRevisao = true) {
  const pontos: { x: number; y: number }[] = [];
  let s = 2; // estabilidade inicial em dias
  let ultimo = 0;
  const marcos: number[] = comRevisao ? [...INTERVALOS_REVISAO] : [];
  for (let t = 0; t <= dias; t += 0.5) {
    if (marcos.length && t >= marcos[0]) {
      marcos.shift();
      s *= 2.2;
      ultimo = t;
    }
    pontos.push({ x: t, y: round(Math.exp(-(t - ultimo) / s) * 100, 1) });
  }
  return pontos;
}
