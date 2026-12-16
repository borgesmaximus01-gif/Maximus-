import { z } from "../zod";
import { MODE_IDS } from "../security";

/** Tipos do plano e da execução. Tudo serializável: um trabalho interrompido é retomado a partir do JSON salvo. */
export const STATUS_TAREFA = ["pendente", "executando", "concluida", "falhou", "ignorada", "aguardando_aprovacao"] as const;
export type StatusTarefa = (typeof STATUS_TAREFA)[number];

const FonteSchema = z
  .object({
    n: z.number().int().min(1).max(50),
    id: z.string().max(40),
    titulo: z.string().max(200),
    origem: z.enum(["biblioteca", "app", "obsidian"]),
    tipo: z.string().max(40).optional(),
    autor: z.string().max(120).optional(),
    ano: z.string().max(20).optional(),
    trecho: z.string().max(600),
    score: z.number(),
  })
  .strict();

export const TarefaSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_]{0,23}$/),
    titulo: z.string().min(1).max(160),
    tipo: z.enum(["ferramenta", "agente", "sintese"]),
    agente: z.string().max(24).optional(),
    ferramenta: z.string().max(60).optional(),
    args: z.record(z.string().max(40), z.unknown()).optional(),
    depende: z.array(z.string().max(24)).max(8).default([]),
    status: z.enum(STATUS_TAREFA).default("pendente"),
    tentativas: z.number().int().min(0).max(10).default(0),
    /** a síntese segue mesmo que algumas dependências tenham falhado */
    tolerante: z.boolean().optional(),
    verificar: z.boolean().optional(),
    resultado: z.string().max(8000).optional(),
    erro: z.string().max(300).optional(),
    fontes: z.array(FonteSchema).max(10).optional(),
    modelo: z.string().max(120).optional(),
    origemResultado: z.enum(["ia", "local", "ferramenta"]).optional(),
    ms: z.number().int().min(0).optional(),
    motivoAprovacao: z.string().max(200).optional(),
    verificacao: z.object({ ok: z.boolean(), notas: z.array(z.string().max(200)).max(6) }).strict().optional(),
  })
  .strict();
export type Tarefa = z.infer<typeof TarefaSchema>;

const AnaliseSchema = z
  .object({
    texto: z.string().max(2000),
    intencao: z.enum(["conversa", "pergunta", "pesquisa", "planejamento", "codigo", "agenda", "decisao", "acao_sensivel"]),
    objetivos: z.array(z.string().max(200)).max(6),
    restricoes: z.array(z.object({ tipo: z.enum(["prazo", "orcamento", "formato", "idioma", "proibicao", "escopo"]), texto: z.string().max(80) }).strict()).max(12),
    complexidade: z.number().min(0).max(1),
    sinais: z.array(z.string().max(80)).max(12),
    ferramentas: z.array(z.string().max(60)).max(8),
    precisaFontes: z.boolean(),
    sensivel: z.array(z.string().max(80)).max(8),
    multiEtapas: z.boolean(),
    precisaPlano: z.boolean(),
    modo: z.enum(MODE_IDS),
    urls: z.array(z.string().max(2000)).max(3),
  })
  .strict();

const EventoSchema = z.object({ t: z.number().int().min(0), tipo: z.string().max(24), texto: z.string().max(240), tarefa: z.string().max(24).optional() }).strict();

export const ESTADOS_RUN = ["executando", "aguardando_aprovacao", "concluido", "parcial", "falhou"] as const;
export const RunSchema = z
  .object({
    versao: z.literal(1),
    id: z.string().regex(/^[A-Za-z0-9_-]{6,40}$/),
    pedido: z.string().max(2000),
    analise: AnaliseSchema,
    tarefas: z.array(TarefaSchema).min(1).max(10),
    estado: z.enum(ESTADOS_RUN),
    criado: z.number().int().min(0),
    atualizado: z.number().int().min(0),
    /** ids de tarefas que o usuário aprovou */
    aprovadas: z.array(z.string().max(24)).max(10).default([]),
    chamadasLlm: z.number().int().min(0).max(100).default(0),
    resultado: z.string().max(8000).optional(),
    fontes: z.array(FonteSchema).max(10).default([]),
    eventos: z.array(EventoSchema).max(80).default([]),
    plano: z.enum(["ia", "local"]).default("local"),
  })
  .strict();
export type Run = z.infer<typeof RunSchema>;
export type FonteRun = z.infer<typeof FonteSchema>;

export type Pendencia = { tarefa: string; ferramenta?: string; agente?: string; args?: Record<string, unknown>; motivo: string };
