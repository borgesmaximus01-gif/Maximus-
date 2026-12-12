import { z } from "../zod";

const id = z.string().regex(/^[a-z0-9:_-]{1,100}$/);

/** Limites e janela. Os padrões são conservadores: o gargalo real são as cotas grátis dos provedores, não o relógio. */
export const Config = z
  .object({
    fuso: z.string().default("America/Sao_Paulo"),
    descansoInicio: z.number().int().min(0).max(1439).default(180),
    descansoMin: z.number().int().min(30).max(240).default(120),
    /** passos de agente por execução do agendador (cada passo = 1 chamada de modelo, no máximo) */
    passosPorTick: z.number().int().min(1).max(30).default(6),
    chamadasDia: z.number().int().min(1).max(2000).default(240),
    chamadasPorAgenteDia: z.number().int().min(1).max(100).default(8),
    /** teto por provedor; conservadores. Confira os limites vigentes nos termos de cada provedor. */
    chamadasPorProvedorDia: z.record(z.string(), z.number().int().min(0)).default({ openrouter: 40, groq: 100, gemini: 100, nvidia: 60 }),
    profundidadeMax: z.number().int().min(0).max(4).default(2),
    filhosPorTarefa: z.number().int().min(0).max(6).default(3),
    passosPorTarefa: z.number().int().min(1).max(20).default(8),
    revisoesMax: z.number().int().min(0).max(4).default(2),
    suspensaoMin: z.number().int().min(10).max(1440).default(120),
    maxTokens: z.number().int().min(100).max(4000).default(900),
    timeoutMs: z.number().int().min(5000).max(120000).default(60000),
    /** uma rotina por agente nomeado por dia, só se a cota permitir */
    rotinasAtivas: z.boolean().default(true),
  })
  .strict();
export type Config = z.infer<typeof Config>;

export const Tarefa = z
  .object({
    id,
    agente: id,
    pedido: z.string().min(1).max(2000),
    criada: z.string(),
    origem: z.enum(["dono", "rotina", "delegacao"]),
    pai: id.optional(),
    profundidade: z.number().int().min(0).default(0),
    critica: z.boolean().default(false),
    status: z.enum(["pendente", "em_revisao", "revisar", "concluida", "reprovada", "abortada", "cancelada"]).default("pendente"),
    passos: z.number().int().min(0).default(0),
    revisoes: z.number().int().min(0).default(0),
    filhos: z.number().int().min(0).default(0),
    resultado: z.string().max(6000).optional(),
    feedback: z.string().max(2000).optional(),
    autorModelo: z.string().optional(),
  })
  .strict();
export type Tarefa = z.infer<typeof Tarefa>;

export const Controle = z.object({ pausado: z.boolean().default(false), cancelarTudo: z.boolean().default(false), cancelar: z.array(id).default([]), motivo: z.string().max(300).optional() }).strict();
export type Controle = z.infer<typeof Controle>;

export const Estado = z
  .object({
    seq: z.number().int().default(0),
    hash: z.string().default("0".repeat(64)),
    dia: z.string().default(""),
    chamadasHoje: z.number().int().default(0),
    porAgente: z.record(z.string(), z.number().int()).default({}),
    porProvedor: z.record(z.string(), z.number().int()).default({}),
    /** passos já feitos (idempotência) */
    feitos: z.array(z.string()).default([]),
    suspensos: z.record(z.string(), z.string()).default({}),
    ultimasSaidas: z.record(z.string(), z.array(z.string())).default({}),
    aprendeu: z.record(z.string(), z.string()).default({}),
    regressaoDia: z.string().default(""),
    /** último bloqueio já registrado por agente (evita encher o log a cada execução) */
    avisouBloqueio: z.record(z.string(), z.string()).default({}),
    /** posição já estudada de cada arquivo de material */
    leitura: z.record(z.string(), z.number().int()).default({}),
    ultimoControle: z.string().default(""),
    ultimoTick: z.string().default(""),
  })
  .strict();
export type Estado = z.infer<typeof Estado>;
