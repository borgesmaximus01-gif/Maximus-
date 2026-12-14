/**
 * Agendamento por cron (5 campos: minuto hora dia-do-mês mês dia-da-semana), no fuso do aparelho.
 * Aceita *, listas (1,15), faixas (1-5), passos (*\/10, 8-18/2). Dia do mês e dia da semana: se os dois forem restritos,
 * vale um OU o outro (regra do cron clássico). Também há atalhos de diário, semanal e mensal.
 */
export type Campo = { valores: Set<number>; curinga: boolean };
export type Cron = { min: Campo; hora: Campo; dia: Campo; mes: Campo; semana: Campo };

const LIM: [number, number][] = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];

function campo(txt: string, [lo, hi]: [number, number]): Campo {
  const valores = new Set<number>();
  let curinga = false;
  for (const parte of txt.split(",")) {
    const m = /^(\*|\d{1,2}(?:-\d{1,2})?)(?:\/(\d{1,2}))?$/.exec(parte);
    if (!m) throw new Error(`Campo de cron inválido: "${parte}"`);
    const passo = m[2] ? Number(m[2]) : 1;
    if (passo < 1) throw new Error("Passo de cron deve ser 1 ou mais.");
    let a = lo, b = hi;
    if (m[1] === "*") curinga = curinga || (!m[2] && parte === txt);
    else {
      const [x, y] = m[1].split("-").map(Number);
      a = x;
      b = y ?? (m[2] ? hi : x);
    }
    if (a < lo || b > hi || a > b) throw new Error(`Valor fora do intervalo (${lo}-${hi}): "${parte}"`);
    for (let v = a; v <= b; v += passo) valores.add(v);
  }
  return { valores, curinga };
}

export function lerCron(expr: string): Cron {
  const p = expr.trim().split(/\s+/);
  if (p.length !== 5) throw new Error("Cron precisa de 5 campos: minuto hora dia mês dia-da-semana.");
  const [min, hora, dia, mes, semana] = p.map((x, i) => campo(x, LIM[i]));
  if (semana.valores.has(7)) semana.valores.add(0);
  return { min, hora, dia, mes, semana };
}

const bate = (c: Cron, d: Date) => {
  if (!c.min.valores.has(d.getMinutes()) || !c.hora.valores.has(d.getHours()) || !c.mes.valores.has(d.getMonth() + 1)) return false;
  const okDia = c.dia.valores.has(d.getDate());
  const okSem = c.semana.valores.has(d.getDay());
  if (c.dia.curinga && c.semana.curinga) return true;
  if (c.dia.curinga) return okSem;
  if (c.semana.curinga) return okDia;
  return okDia || okSem;
};

/** Próximo instante (ms) estritamente depois de `apos` em que o cron dispara; null se nada nos próximos 5 anos. */
export function proximaExecucao(expr: string, apos: number): number | null {
  const c = lerCron(expr);
  const d = new Date(apos);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  const limite = apos + 5 * 366 * 864e5;
  while (d.getTime() < limite) {
    if (!c.mes.valores.has(d.getMonth() + 1)) { d.setMonth(d.getMonth() + 1, 1); d.setHours(0, 0, 0, 0); continue; }
    if (!bate({ ...c, min: { valores: new Set(Array.from({ length: 60 }, (_, i) => i)), curinga: true }, hora: { valores: new Set(Array.from({ length: 24 }, (_, i) => i)), curinga: true } }, d)) { d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); continue; }
    if (!c.hora.valores.has(d.getHours())) { d.setHours(d.getHours() + 1, 0, 0, 0); continue; }
    if (!c.min.valores.has(d.getMinutes())) { d.setMinutes(d.getMinutes() + 1, 0, 0); continue; }
    return d.getTime();
  }
  return null;
}

export type Frequencia = { tipo: "diaria"; hora: string } | { tipo: "semanal"; hora: string; diaSemana: number } | { tipo: "mensal"; hora: string; diaMes: number } | { tipo: "cron"; expr: string };
export function paraCron(f: Frequencia): string {
  if (f.tipo === "cron") { lerCron(f.expr); return f.expr.trim(); }
  const m = /^(\d{2}):(\d{2})$/.exec(f.hora);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error("Hora inválida (use HH:MM).");
  const hm = `${Number(m[2])} ${Number(m[1])}`;
  if (f.tipo === "diaria") return `${hm} * * *`;
  if (f.tipo === "semanal") { if (f.diaSemana < 0 || f.diaSemana > 6) throw new Error("Dia da semana de 0 (domingo) a 6."); return `${hm} * * ${f.diaSemana}`; }
  if (f.diaMes < 1 || f.diaMes > 31) throw new Error("Dia do mês de 1 a 31.");
  return `${hm} ${f.diaMes} * *`;
}
