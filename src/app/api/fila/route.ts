import { NextResponse } from "next/server";
import { z } from "zod";
import { SEM_CACHE, criarPorteiro, falha } from "@/lib/apiguard";
import { estadoDoPortao } from "@/lib/acesso";
import { ArmazemBlob } from "@/lib/filaBlob";
import { Fila } from "@/lib/filaServidor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Fila persistente de tarefas: POST { op: "listar" | "enfileirar" | "pegar" | "concluir" | "falhar", ... }.
 * Só funciona com o portão de acesso LIGADO (MAXIMUS_ACESSO): uma fila gravável não pode ficar aberta ao público.
 * Sem Blob configurado, responde 503.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_FILA) || 30, 300, 8_000);
const Pedido = z.discriminatedUnion("op", [
  z.object({ op: z.literal("listar") }).strict(),
  z.object({ op: z.literal("enfileirar"), chave: z.string().min(1).max(80), tipo: z.string().min(1).max(40), carga: z.string().max(4000), agente: z.string().max(20).optional(), maxTentativas: z.number().int().min(1).max(8).optional() }).strict(),
  z.object({ op: z.literal("pegar"), leaseMs: z.number().int().min(5_000).max(600_000).optional() }).strict(),
  z.object({ op: z.literal("concluir"), id: z.string().max(40), resultado: z.string().max(4000) }).strict(),
  z.object({ op: z.literal("falhar"), id: z.string().max(40), motivo: z.string().max(300) }).strict(),
]);

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  if (!estadoDoPortao().ativo) return falha(503, "A fila só funciona com o portão de acesso ligado (defina MAXIMUS_ACESSO).");
  if (!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)) return falha(503, "A fila ainda não foi ligada neste servidor.");
  const p = Pedido.safeParse(e.json);
  if (!p.success) return falha(400, "Pedido inválido.");
  const fila = new Fila(new ArmazemBlob());
  const q = p.data;
  try {
    if (q.op === "listar") return NextResponse.json({ tarefas: await fila.listar() }, { headers: SEM_CACHE });
    if (q.op === "enfileirar") return NextResponse.json(await fila.enfileirar(q), { headers: SEM_CACHE });
    if (q.op === "pegar") return NextResponse.json({ tarefa: await fila.pegar(q.leaseMs) }, { headers: SEM_CACHE });
    if (q.op === "concluir") return NextResponse.json({ ok: await fila.concluir(q.id, q.resultado) }, { headers: SEM_CACHE });
    return NextResponse.json({ tarefa: await fila.falhar(q.id, q.motivo) }, { headers: SEM_CACHE });
  } catch (err) {
    return falha(502, err instanceof Error && /cheia|mudou/.test(err.message) ? err.message : "O armazenamento da fila não respondeu.");
  }
}
export const GET = () => falha(405, "Método não permitido.", { Allow: "POST" });
