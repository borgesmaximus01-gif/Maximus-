import { z } from "zod";
import { ProfileSchema, clean, type Profile } from "./security";

/** Estado do usuário guardado SOMENTE no navegador (localStorage). Nada disso vai para um banco. */
const KEY = "maximus.v1";

const MissionSchema = z.object({ id: z.string().max(40), texto: z.string().max(90), area: z.string().max(20) }).strict();
export type Mission = z.infer<typeof MissionSchema>;

const StoredGoalSchema = z
  .object({ id: z.string().max(40), area: z.string().max(20), texto: z.string().min(1).max(90), feito: z.boolean() })
  .strict();
export type StoredGoal = z.infer<typeof StoredGoalSchema>;
export const GOAL_AREAS = ["Saúde", "Mente", "Dinheiro", "Carreira", "Estudos", "Outra"] as const;

const StateSchema = z
  .object({
    profile: ProfileSchema,
    /** data (AAAA-MM-DD) -> ids concluídos */
    history: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.array(z.string().max(40)).max(40)),
    custom: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.array(MissionSchema).max(12)),
    goals: z.array(StoredGoalSchema).max(20).default([]),
    xp: z.number().int().min(0).max(10_000_000),
    voice: z.boolean(),
  })
  .strict();
export type State = z.infer<typeof StateSchema>;

export const emptyState = (): State => ({ profile: {}, history: {}, custom: {}, goals: [], xp: 0, voice: false });

export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw || raw.length > 200_000) return emptyState();
    const parsed = StateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : emptyState();
  } catch {
    return emptyState();
  }
}

export function save(s: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* armazenamento cheio ou bloqueado: segue sem persistir */
  }
}

export function wipe() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ missões */
export const BASE_MISSIONS: Mission[] = [
  { id: "corpo", texto: "Mover o corpo por 20 minutos", area: "Treino" },
  { id: "foco", texto: "Um bloco de foco de 25 minutos, sem celular", area: "Mente" },
  { id: "base", texto: "Beber água e comer proteína em duas refeições", area: "Nutrição" },
  { id: "sono", texto: "Desligar as telas 45 minutos antes de dormir", area: "Sono" },
];

export const hoje = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const missionsOf = (s: State, day: string): Mission[] => [...BASE_MISSIONS, ...(s.custom[day] ?? [])];

export function streakOf(s: State, today = new Date()): number {
  let n = 0;
  const d = new Date(today);
  // Se hoje ainda não tem nada concluído, a sequência de ontem continua valendo.
  if (!(s.history[hoje(d)]?.length > 0)) d.setDate(d.getDate() - 1);
  while ((s.history[hoje(d)]?.length ?? 0) > 0) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export const levelOf = (xp: number) => ({ nivel: Math.floor(xp / 100) + 1, dentro: xp % 100 });

export function addCustom(s: State, day: string, texto: string): State {
  const t = clean(texto, 90);
  if (!t) return s;
  const list = s.custom[day] ?? [];
  if (list.length >= 12) return s;
  const m: Mission = { id: `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, texto: t, area: "Meta" };
  return { ...s, custom: { ...s.custom, [day]: [...list, m] } };
}

export function toggleMission(s: State, day: string, id: string): State {
  const done = s.history[day] ?? [];
  const has = done.includes(id);
  const next = has ? done.filter((x) => x !== id) : [...done, id];
  return { ...s, xp: Math.max(0, s.xp + (has ? -10 : 10)), history: { ...s.history, [day]: next } };
}

export function mergeProfile(p: Profile, patch: Partial<Profile>): Profile {
  const r = ProfileSchema.safeParse({ ...p, ...patch });
  return r.success ? r.data : p;
}

/* -------------------------------------------------------------------- metas */
export function addGoal(s: State, area: string, texto: string): State {
  const t = clean(texto, 90);
  if (!t || s.goals.length >= 20) return s;
  const g: StoredGoal = { id: `g${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, area: clean(area, 20) || "Outra", texto: t, feito: false };
  return { ...s, goals: [...s.goals, g] };
}

/** Concluir uma meta vale 30 XP; desfazer devolve. */
export function toggleGoal(s: State, id: string): State {
  const g = s.goals.find((x) => x.id === id);
  if (!g) return s;
  return {
    ...s,
    xp: Math.max(0, s.xp + (g.feito ? -30 : 30)),
    goals: s.goals.map((x) => (x.id === id ? { ...x, feito: !x.feito } : x)),
  };
}

export function removeGoal(s: State, id: string): State {
  const g = s.goals.find((x) => x.id === id);
  if (!g) return s;
  return { ...s, xp: g.feito ? Math.max(0, s.xp - 30) : s.xp, goals: s.goals.filter((x) => x.id !== id) };
}
