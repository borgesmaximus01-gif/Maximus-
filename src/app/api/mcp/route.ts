import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { Servidor, chamarFerramenta, lerFerramentas, pedido, urlPermitida } from "@/lib/extensoes/mcp";
import { ErroPost, postarJson } from "@/lib/web/postarJson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * Cliente MCP no servidor. POST { op: "listar" | "chamar", servidor, ... }.
 * O servidor MCP vem do próprio dono (cadastrado no navegador dele); a rota só o acessa por HTTPS público, com resolução de nomes
 * validada (ver web/postarJson.ts). "listar" devolve só as ferramentas que o dono autorizou. "chamar" exige `confirmado: true`
 * (clique do dono) para ferramentas que não declaram somente leitura; sem isso responde 409 e nada é chamado.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_MCP) || 10, 60, 20_000);
const Args = z.record(z.string(), z.unknown());
const Corpo = z.discriminatedUnion("op", [
  z.object({ op: z.literal("listar"), servidor: Servidor }).strict(),
  z.object({ op: z.literal("chamar"), servidor: Servidor, ferramenta: z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/), args: Args, confirmado: z.boolean().optional() }).strict(),
]);

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Pedido inválido.");
  const c = p.data;
  if (!urlPermitida(c.servidor.url)) return falha(400, "Endereço do servidor não permitido (só HTTPS público).");
  const transporte = (url: string, corpo: unknown) => postarJson(url, corpo);
  try {
    if (c.op === "listar") {
      const r = lerFerramentas(await transporte(c.servidor.url, pedido(1, "tools/list")), c.servidor);
      return NextResponse.json({ ferramentas: r.map((f) => ({ nome: f.name, descricao: (f.description ?? "").slice(0, 300), somenteLeitura: f.annotations?.readOnlyHint === true })) }, { headers: SEM_CACHE });
    }
    const r = await chamarFerramenta(c.servidor, c.ferramenta, c.args, transporte, async () => c.confirmado === true);
    if (r.recusada === "o dono não confirmou") return falha(409, "Esta ferramenta pode mudar algo: confirme para chamar.");
    if (r.recusada) return falha(422, `Chamada recusada: ${r.recusada}.`);
    return NextResponse.json({ ok: r.ok, texto: r.texto }, { headers: SEM_CACHE });
  } catch (err) {
    return falha(502, err instanceof ErroPost ? err.message : "O servidor MCP não respondeu.");
  }
}

export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
