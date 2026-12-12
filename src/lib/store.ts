import { z } from "./zod";
import { OrdemSchema } from "./ordemTipos";
import { CenaSchema } from "./studio";
import { MODE_IDS, ProfileSchema, clean, type ModeId, type Profile } from "./security";

/** Estado do usuário guardado SOMENTE no navegador (localStorage). Nada disso vai para um banco. */
const KEY = "maximus.v1";

const MissionSchema = z.object({ id: z.string().max(40), texto: z.string().max(90), area: z.string().max(20) }).strict();
export type Mission = z.infer<typeof MissionSchema>;

const StoredGoalSchema = z
  .object({ id: z.string().max(40), area: z.string().max(20), texto: z.string().min(1).max(90), feito: z.boolean() })
  .strict();
export type StoredGoal = z.infer<typeof StoredGoalSchema>;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TaskSchema = z
  .object({
    id: z.string().max(40),
    texto: z.string().min(1).max(90),
    data: z.string().regex(DATE),
    hora: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    dur: z.number().int().min(5).max(720).optional(),
    prio: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    feito: z.boolean(),
  })
  .strict();
export type Task = z.infer<typeof TaskSchema>;

export const RODA_AREAS = ["Corpo", "Mente", "Sono", "Dinheiro", "Carreira", "Estudos", "Relações", "Lazer"] as const;
export const GOAL_AREAS = ["Saúde", "Mente", "Dinheiro", "Carreira", "Estudos", "Outra"] as const;

export const ChatMsgSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().max(4000),
    intro: z.boolean().optional(),
    tag: z.enum(["llm", "local", "alerta"]).optional(),
    /** Raciocínio mostrado em "Como o MAXIMUS pensou" (só respostas do modelo, e só o que o servidor enviou). */
    pensamento: z.string().max(4000).optional(),
  })
  .strict();
export type ChatMsg = z.infer<typeof ChatMsgSchema>;
const ChatsSchema = z.partialRecord(z.enum(MODE_IDS), z.array(ChatMsgSchema).max(40));
export type Chats = Partial<Record<ModeId, ChatMsg[]>>;
const CHATS_KEY = "maximus.chats.v1";
export const CHAT_KEEP = 30;

const StateSchema = z
  .object({
    profile: ProfileSchema,
    /** data (AAAA-MM-DD) -> ids concluídos */
    history: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.array(z.string().max(40)).max(40)),
    custom: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.array(MissionSchema).max(12)),
    goals: z.array(StoredGoalSchema).max(20).default([]),
    /** compromissos e tarefas com data (e hora opcional) */
    tarefas: z.array(TaskSchema).max(300).default([]),
    /** aulas concluídas: id do curso -> nota (0 a 100) */
    aulas: z.record(z.string().max(30), z.number().int().min(0).max(100)).refine((o) => Object.keys(o).length <= 40).default({}),
    /** cena do Estúdio 3D */
    estudio: CenaSchema.default([]),
    /** especialista escolhido para a conversa */
    agente: z.string().max(20).default("max"),
    /** ids de itens da Biblioteca marcados como favoritos */
    favoritos: z.array(z.string().max(40)).max(200).default([]),
    /** Roda da Vida: nota de 0 a 10 por área */
    roda: z
      .record(z.string().max(20), z.number().int().min(0).max(10))
      .refine((o) => Object.keys(o).length <= 12)
      .default({}),
    xp: z.number().int().min(0).max(10_000_000),
    voice: z.boolean(),
    /** agentes: quanto podem agir sozinhos, o que você dispensou e o registro do que fizeram */
    operacao: z
      .object({
        autonomia: z.enum(["sugerir", "agir"]),
        dispensados: z.array(z.string().max(120)).max(200),
        log: z.array(z.object({ quando: z.number().int().min(0), texto: z.string().max(200) }).strict()).max(40),
        /** ordens dadas aos agentes e as entregas deles */
        ordens: z.array(OrdemSchema).max(20).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type State = z.infer<typeof StateSchema>;

export const emptyState = (): State => ({ profile: {}, history: {}, custom: {}, goals: [], tarefas: [], aulas: {}, estudio: [], agente: "max", favoritos: [], roda: {}, xp: 0, voice: false });

/** Valida um objeto qualquer como estado salvo (usado ao carregar e ao importar). */
export function parseState(raw: unknown): State | null {
  const r = StateSchema.safeParse(raw);
  return r.success ? r.data : null;
}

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

export function loadChats(): Chats {
  try {
    const raw = localStorage.getItem(CHATS_KEY);
    if (!raw || raw.length > 1_000_000) return {};
    const parsed = ChatsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? (parsed.data as Chats) : {};
  } catch {
    return {};
  }
}

/** Guarda só as últimas mensagens de cada modo (sem a abertura fixa). */
export function saveChats(chats: Chats) {
  const out: Chats = {};
  for (const id of MODE_IDS) {
    const msgs = (chats[id] ?? []).filter((m) => !m.intro).slice(-CHAT_KEEP);
    if (msgs.length) out[id] = msgs;
  }
  try {
    localStorage.setItem(CHATS_KEY, JSON.stringify(out));
  } catch {
    /* sem espaço: segue sem persistir */
  }
}

/* --------------------------------------------------------- exportar/importar */
const BackupSchema = z.object({ app: z.literal("maximus"), versao: z.literal(1), state: StateSchema, chats: ChatsSchema }).strict();

export function exportBackup(state: State, chats: Chats): string {
  const limpo: Chats = {};
  for (const id of MODE_IDS) {
    const msgs = (chats[id] ?? []).filter((m) => !m.intro).slice(-CHAT_KEEP);
    if (msgs.length) limpo[id] = msgs;
  }
  return JSON.stringify({ app: "maximus", versao: 1, state, chats: limpo }, null, 2);
}

/** Importa com validação estrita: arquivo malformado, grande demais ou com campos extras é recusado. */
export function parseBackup(text: string): { state: State; chats: Chats } | null {
  if (text.length > 2_000_000) return null;
  try {
    const r = BackupSchema.safeParse(JSON.parse(text));
    return r.success ? { state: r.data.state, chats: r.data.chats as Chats } : null;
  } catch {
    return null;
  }
}

export function wipe() {
  try {
    localStorage.removeItem(CHATS_KEY);
    localStorage.removeItem(KEY);
    localStorage.removeItem("maximus.cerebro.v1");
    localStorage.removeItem("maximus.conselho.v1");
    localStorage.removeItem("maximus.voz.v1");
    localStorage.removeItem("maximus.fabrica.v1");
    localStorage.removeItem("maximus.cerebrolocal.v1");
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

export function toggleFavorito(s: State, id: string): State {
  if (id.length === 0 || id.length > 40) return s;
  const has = s.favoritos.includes(id);
  if (!has && s.favoritos.length >= 200) return s;
  return { ...s, favoritos: has ? s.favoritos.filter((x) => x !== id) : [...s.favoritos, id] };
}

export function setRoda(s: State, area: string, nota: number): State {
  if (!(RODA_AREAS as readonly string[]).includes(area)) return s;
  const v = Math.max(0, Math.min(10, Math.round(nota)));
  return { ...s, roda: { ...s.roda, [area]: v } };
}

/** Registra a nota de uma aula. XP só na primeira conclusão do curso (20 XP) ou ao melhorar a nota (5 XP). */
export function concluirAula(s: State, cursoId: string, nota: number): State {
  if (!/^[a-z0-9-]{1,30}$/.test(cursoId)) return s;
  const n = Math.max(0, Math.min(100, Math.round(nota)));
  const antes = s.aulas[cursoId];
  if (antes !== undefined && antes >= n) return s;
  if (antes === undefined && Object.keys(s.aulas).length >= 40) return s;
  return { ...s, aulas: { ...s.aulas, [cursoId]: n }, xp: s.xp + (antes === undefined ? 20 : 5) };
}
