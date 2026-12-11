import { z } from "./zod";

/** Esquemas das ordens do Império (arquivo só com zod, para o store importar sem ciclo). */
export const PropostaSchema = z.union([
  z.object({ kind: z.literal("nova"), texto: z.string().min(1).max(90), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hora: z.string().regex(/^\d{2}:\d{2}$/).optional(), dur: z.number().int().min(5).max(720).optional() }).strict(),
  z.object({ kind: z.literal("mover"), id: z.string().max(40), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hora: z.string().regex(/^\d{2}:\d{2}$/).optional() }).strict(),
]);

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
  })
  .strict();
export type Ordem = z.infer<typeof OrdemSchema>;

