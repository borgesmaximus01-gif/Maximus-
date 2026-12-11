import { NextResponse } from "next/server";
import { del, get, put } from "@vercel/blob";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { COFRE_LIMITE, PedidoCofre, RegistroCofre, cargaDoRegistro, iguais, provaValida, sha256Hex } from "@/lib/cofre";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Cofre cifrado v2: POST { op: "ler" | "gravar" | "apagar", id, auth, pow, ... }.
 * Guarda só texto cifrado no Vercel Blob privado (cofre/<id>.json) e o SHA-256 da prova de posse.
 * Toda chamada precisa de uma prova de trabalho válida (mineração) amarrada ao id e ao momento.
 * Sem BLOB_READ_WRITE_TOKEN (ou OIDC + BLOB_STORE_ID), responde 503 e o app segue só local.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_COFRE) || 20, 200, COFRE_LIMITE + 4_000);
const configurado = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const caminho = (id: string) => `cofre/${id}.json`;

async function ler(id: string): Promise<RegistroCofre | null> {
  const r = await get(caminho(id), { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  const texto = await new Response(r.stream).text();
  if (texto.length > COFRE_LIMITE + 2_000) return null;
  const p = RegistroCofre.safeParse(JSON.parse(texto));
  return p.success ? p.data : null;
}

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  if (!configurado()) return falha(503, "O cofre ainda não foi ligado neste servidor.");
  const p = PedidoCofre.safeParse(e.json);
  if (!p.success) return falha(400, "Pedido inválido.");
  const pedido = p.data;
  if (!(await provaValida(pedido.id, pedido.pow))) return falha(428, "Prova de trabalho inválida ou expirada.");
  const authHash = await sha256Hex(pedido.auth);
  try {
    const atual = await ler(pedido.id);
    if (atual && !iguais(atual.authHash, authHash)) return falha(403, "Nome ou senha do cofre não conferem.");

    if (pedido.op === "ler") {
      if (!atual) return NextResponse.json({ vazio: true }, { headers: SEM_CACHE });
      return NextResponse.json(cargaDoRegistro(atual), { headers: SEM_CACHE });
    }

    if (pedido.op === "apagar") {
      if (atual) await del(caminho(pedido.id));
      return NextResponse.json({ apagado: true }, { headers: SEM_CACHE });
    }

    const versaoAtual = atual?.versao ?? 0;
    if (pedido.versaoAnterior !== versaoAtual) return NextResponse.json({ error: "O cofre mudou em outro aparelho.", versao: versaoAtual }, { status: 409, headers: SEM_CACHE });
    const novo: RegistroCofre = { v: 2, authHash, iv: pedido.iv, carga: pedido.carga, versao: versaoAtual + 1, atualizado: Date.now() };
    await put(caminho(pedido.id), JSON.stringify(novo), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 60 });
    return NextResponse.json({ versao: novo.versao, atualizado: novo.atualizado }, { headers: SEM_CACHE });
  } catch {
    return falha(502, "O armazenamento do cofre não respondeu. Tente de novo.");
  }
}

export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
