import { type State, type Task } from "./store";
import { somaDias } from "./calc";

export const PRIO_NOME = { 1: "alta", 2: "média", 3: "baixa" } as const;
const HORA_INICIO = 7 * 60;
const HORA_FIM = 22 * 60;

export const toMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const uid = () => Math.random().toString(36).slice(2, 10);

export type NovaTarefa = { texto: string; data: string; hora?: string; dur?: number; prio?: 1 | 2 | 3 };

export function addTask(s: State, t: NovaTarefa): State {
  const texto = t.texto.replace(/\s+/g, " ").trim().slice(0, 90);
  if (!texto || s.tarefas.length >= 300) return s;
  const task: Task = { id: uid(), texto, data: t.data, prio: t.prio ?? 2, feito: false };
  if (t.hora) task.hora = t.hora;
  if (t.dur) task.dur = Math.max(5, Math.min(720, Math.round(t.dur)));
  return { ...s, tarefas: [...s.tarefas, task] };
}

/** Concluir vale 15 XP; reabrir desfaz. */
export function toggleTask(s: State, id: string): State {
  const t = s.tarefas.find((x) => x.id === id);
  if (!t) return s;
  const feito = !t.feito;
  return { ...s, xp: Math.max(0, s.xp + (feito ? 15 : -15)), tarefas: s.tarefas.map((x) => (x.id === id ? { ...x, feito } : x)) };
}

export function removeTask(s: State, id: string): State {
  const t = s.tarefas.find((x) => x.id === id);
  if (!t) return s;
  return { ...s, xp: t.feito ? Math.max(0, s.xp - 15) : s.xp, tarefas: s.tarefas.filter((x) => x.id !== id) };
}

export function moveTask(s: State, id: string, data: string): State {
  return { ...s, tarefas: s.tarefas.map((x) => (x.id === id ? { ...x, data } : x)) };
}

/** Tarefas de um dia: com hora primeiro (por horário), depois sem hora (por prioridade). */
export function doDia(s: State, data: string): Task[] {
  return s.tarefas
    .filter((t) => t.data === data)
    .sort((a, b) => {
      if (a.hora && b.hora) return a.hora.localeCompare(b.hora);
      if (a.hora) return -1;
      if (b.hora) return 1;
      return a.prio - b.prio;
    });
}

/** Pares de tarefas com hora que se sobrepõem no mesmo dia (não concluídas). */
export function conflitos(s: State, data: string): [Task, Task][] {
  const l = doDia(s, data).filter((t) => t.hora && !t.feito);
  const out: [Task, Task][] = [];
  for (let i = 0; i < l.length; i++) {
    for (let j = i + 1; j < l.length; j++) {
      const a0 = toMin(l[i].hora!), a1 = a0 + (l[i].dur ?? 30);
      const b0 = toMin(l[j].hora!), b1 = b0 + (l[j].dur ?? 30);
      if (a0 < b1 && b0 < a1) out.push([l[i], l[j]]);
    }
  }
  return out;
}

/** Primeiro intervalo livre (>= dur min) entre 7h e 22h, a partir de `apos` (minutos). */
export function horarioLivre(s: State, data: string, dur = 30, apos = HORA_INICIO): string | null {
  const ocupados = doDia(s, data)
    .filter((t) => t.hora && !t.feito)
    .map((t) => [toMin(t.hora!), toMin(t.hora!) + (t.dur ?? 30)] as const)
    .sort((a, b) => a[0] - b[0]);
  let cursor = Math.max(apos, HORA_INICIO);
  for (const [a, b] of ocupados) {
    if (a - cursor >= dur) break;
    cursor = Math.max(cursor, b);
  }
  return cursor + dur <= HORA_FIM ? fmtMin(cursor) : null;
}

export type DiaResumo = { data: string; total: number; feitas: number };
/** Resumo de 7 dias a partir de `inicio` (para a faixa semanal). */
export function semana(s: State, inicio: string): DiaResumo[] {
  return Array.from({ length: 7 }, (_, i) => {
    const data = somaDias(inicio, i);
    const l = s.tarefas.filter((t) => t.data === data);
    return { data, total: l.length, feitas: l.filter((t) => t.feito).length };
  });
}

export function atrasadas(s: State, hoje: string): Task[] {
  return s.tarefas.filter((t) => !t.feito && t.data < hoje).sort((a, b) => a.data.localeCompare(b.data));
}

/** Próxima tarefa com hora ainda por vir hoje. */
export function proxima(s: State, hoje: string, agoraMin: number): Task | undefined {
  return doDia(s, hoje).find((t) => !t.feito && t.hora && toMin(t.hora) + (t.dur ?? 30) > agoraMin);
}

export const dataBR = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");
