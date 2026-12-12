import { NextResponse } from "next/server";
import { del, get, put } from "@vercel/blob";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "@/lib/zod";
import { SEM_CACHE, falha, soPost } from "@/lib/apiguard";
import { lerChaveKaggle } from "@/lib/cerebroia";
import { lerEstado } from "@/lib/kaggle";
import { SlidingWindowLimiter, clientIp, isSameOrigin } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

/*
 * Nó Kaggle. POST { op: "sondar" | "ler" | "registrar" | "apagar", ... }
 *  - sondar    (navegador): pergunta ao nó, pelo túnel, se ele está vivo e que hardware tem. Só vai a endereços trycloudflare.com validados.
 *  - registrar (o notebook): anuncia o endereço novo do túnel a cada sessão. Autenticado por `auth`, derivado do token do nó (o token não viaja).
 *  - ler/apagar (navegador): busca/remove o endereço registrado, com a mesma `auth`.
 * O registro fica no Vercel Blob privado (no/<id>.json). Sem BLOB_READ_WRITE_TOKEN (ou BLOB_STORE_ID) o registro responde 503
 * e o usuário cola o endereço à mão; "sondar" funciona sem registro.
 */
const porIp = new SlidingWindowLimiter(Number(process.env.MAXIMUS_RATE_NO) || 30, 60_000);
const todos = new SlidingWindowLimiter(300, 60_000, 4);
const MAX = 4_000;
const hex = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.string().regex(/^[a-f0-9]{32}$/);
const Sondar = z.object({ op: z.literal("sondar"), chave: z.string().regex(/^[\x21-\x7e]{8,200}$/) }).strict();
const Ler = z.object({ op: z.literal("ler"), id, auth: hex }).strict();
const Apagar = z.object({ op: z.literal("apagar"), id, auth: hex }).strict();
const Registrar = z.object({ op: z.literal("registrar"), id, auth: hex, url: z.string().max(200), estado: z.unknown().optional() }).strict();
const Pedido = z.union([Sondar, Ler, Apagar, Registrar]);

const configurado = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const caminho = (i: string) => `no/${i}.json`;
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const iguais = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
type Registro = { authHash: string; url: string; estado: unknown; visto: number };

async function lerRegistro(i: string): Promise<Registro | null> {
  const r = await get(caminho(i), { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  const t = await new Response(r.stream).text();
  if (t.length > MAX * 2) return null;
  try {
    const j = JSON.parse(t) as Registro;
    return typeof j.authHash === "string" && typeof j.url === "string" ? j : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  let json: unknown;
  try {
    const txt = await req.text();
    if (txt.length > MAX) return falha(413, "Pedido grande demais.");
    json = JSON.parse(txt);
  } catch {
    return falha(400, "JSON inválido.");
  }
  const p = Pedido.safeParse(json);
  if (!p.success) return falha(400, "Pedido inválido.");
  const pedido = p.data;
  // O notebook não é um navegador (sem Origin): só o registro dispensa a checagem de origem; ele se autentica com `auth`.
  if (pedido.op !== "registrar" && !isSameOrigin(req.headers.get("origin"), req.headers.get("host"), req.headers.get("sec-fetch-site"))) return falha(403, "Origem não permitida.");
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return falha(415, "Use application/json.");
  const trust = process.env.VERCEL === "1" || process.env.MAXIMUS_TRUST_PROXY === "1";
  const a = todos.check("all");
  const b = porIp.check(clientIp(req.headers, trust));
  if (!a.ok || !b.ok) return falha(429, "Muitas requisições. Aguarde um instante.", { "Retry-After": String(Math.max(a.retryAfterSec, b.retryAfterSec)) });

  if (pedido.op === "sondar") {
    const no = lerChaveKaggle(pedido.chave);
    if (!no) return falha(400, "Endereço ou token do nó fora do formato.");
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8_000);
    try {
      const r = await fetch(`${no.url}/maximus/estado`, { signal: ctrl.signal, redirect: "error", headers: { Authorization: `Bearer ${no.token}`, Accept: "application/json" } });
      if (r.status === 401 || r.status === 403) return falha(401, "O nó recusou o token.");
      if (!r.ok) return NextResponse.json({ vivo: false }, { headers: SEM_CACHE });
      const txt = await r.text();
      if (txt.length > 20_000) return NextResponse.json({ vivo: false }, { headers: SEM_CACHE });
      return NextResponse.json(lerEstado(JSON.parse(txt)), { headers: SEM_CACHE });
    } catch {
      return NextResponse.json({ vivo: false }, { headers: SEM_CACHE });
    } finally {
      clearTimeout(t);
    }
  }

  if (!configurado()) return falha(503, "O registro de nós não foi ligado neste servidor. Cole o endereço do nó à mão.");
  const authHash = sha(pedido.auth);
  try {
    const atual = await lerRegistro(pedido.id);
    if (atual && !iguais(atual.authHash, authHash)) return falha(403, "Credencial do nó não confere.");
    if (pedido.op === "ler") {
      if (!atual) return falha(404, "Nenhum nó registrado com esse token.");
      return NextResponse.json({ url: atual.url, estado: atual.estado, visto: atual.visto }, { headers: SEM_CACHE });
    }
    if (pedido.op === "apagar") {
      if (atual) await del(caminho(pedido.id));
      return NextResponse.json({ apagado: true }, { headers: SEM_CACHE });
    }
    // registrar: o endereço passa pela mesma validação de SSRF antes de ser guardado
    const url = lerChaveKaggle(`${pedido.url}|${"x".repeat(24)}`)?.url;
    if (!url) return falha(400, "Endereço de túnel não aceito.");
    const novo: Registro = { authHash, url, estado: lerEstado(pedido.estado), visto: Date.now() };
    await put(caminho(pedido.id), JSON.stringify(novo), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 0 });
    return NextResponse.json({ ok: true }, { headers: SEM_CACHE });
  } catch {
    return falha(502, "O armazenamento do registro não respondeu. Tente de novo.");
  }
}

export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
