import { z } from "./zod";

/** Esquemas das ordens do Império (arquivo só com zod, para o store importar sem ciclo). */
export const PropostaSchema = z.union([
  z.object({ kind: z.literal("nova"), texto: z.string().min(1).max(90), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hora: z.string().regex(/^\d{2}:\d{2}$/).optional(), dur: z.number().int().min(5).max(720).optional() }).strict(),
  z.object({ kind: z.literal("mover"), id: z.string().max(40), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hora: z.string().regex(/^\d{2}:\d{2}$/).optional() }).strict(),
]);

/** Fases reais de uma ordem. O status antigo (trabalhando/entregue/falhou) é só a projeção legada da fase. */
export const FASES = ["planejando", "executando", "aguardando", "revisando", "concluida", "bloqueada"] as const;
export type Fase = (typeof FASES)[number];

export const RevisaoSchema = z
  .object({
    por: z.string().max(20),
    veredito: z.enum(["aprovado", "ressalvas", "reprovado", "indefinido", "indisponivel"]),
    motivo: z.string().max(400),
    quando: z.number().int().min(0),
  })
  .strict();
export type Revisao = z.infer<typeof RevisaoSchema>;

export const OrdemSchema = z
  .object({
    id: z.string().max(40),
    agente: z.string().max(20),
    pedido: z.string().min(1).max(300),
    criada: z.number().int().min(0),
    status: z.enum(["trabalhando", "entregue", "falhou"]),
    entrega: z.string().max(4000).optional(),
    fonte: z.enum(["ia", "local"]).optional(),
    propostas: z.array(PropostaSchema).max(6).optional(),
    aplicada: z.boolean().optional(),
    /** fase real da ordem; ausente em ordens antigas */
    fase: z.enum(FASES).optional(),
    /** quem deu a ordem: "dono" ou o id do agente que delegou */
    de: z.string().max(20).optional(),
    /** ordem-mãe, quando esta é uma delegação */
    pai: z.string().max(40).optional(),
    /** ordens que precisam estar concluídas antes desta começar */
    dependeDe: z.array(z.string().max(40)).max(6).optional(),
    /** pede revisão independente (Honor) antes de concluir */
    critica: z.boolean().optional(),
    revisao: RevisaoSchema.optional(),
    retrabalhos: z.number().int().min(0).max(3).optional(),
    /** por que a ordem está em "aguardando": dependência de outra ordem, falta de recursos (cota/orçamento) ou autorização do dono */
    espera: z.enum(["dependencia", "recursos", "autorizacao"]).optional(),
    motivoBloqueio: z.string().max(300).optional(),
    historico: z.array(z.object({ fase: z.enum(FASES), quando: z.number().int().min(0) }).strict()).max(14).optional(),
    fim: z.number().int().min(0).optional(),
  })
  .strict();
export type Ordem = z.infer<typeof OrdemSchema>;

