import { NextResponse } from "next/server";
import { SEM_CACHE, criarPorteiroGet, falha, soGet } from "@/lib/apiguard";
import { FONTES, FONTE_MAP, lerFeed, type Manchete } from "@/lib/noticias";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Manchetes: GET ?fonte=<id>|todas -> { manchetes, falhas }. As URLs são fixas (lib/noticias.ts);
 * o usuário só escolhe o id. Sem redirecionamento, com tempo e tamanho limitados e cache de 10 minutos.
 */
const entrada = criarPorteiroGet(Number(process.env.MAXIMUS_RATE_WEB) || 12, 120);
const cache = new Map<string, { quando: number; itens: Manchete[] }>();
const VALIDADE = 10 * 60_000;

async function buscar(id: string): Promise<Manchete[]> {
  const c = cache.get(id);
  if (c && Date.now() - c.quando < VALIDADE) return c.itens;
  const f = FONTE_MAP[id];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7_000);
  try {
    const res = await fetch(f.url, { signal: ctrl.signal, redirect: "error", headers: { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml", "User-Agent": "maximus-noticias/1.0 (leitor pessoal)" } });
    if (!res.ok) throw new Error(String(res.status));
    const xml = await res.text();
    if (xml.length > 2_000_000) throw new Error("grande");
    const itens = lerFeed(xml, f.nome);
    cache.set(id, { quando: Date.now(), itens });
    return itens;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: Request) {
  const barrado = entrada(req);
  if (barrado) return barrado;
  if (process.env.MAXIMUS_WEB === "0") return falha(503, "A leitura da web está desligada neste servidor.");
  const sp = new URL(req.url).searchParams;
  for (const k of sp.keys()) if (k !== "fonte") return falha(400, "Parâmetro desconhecido.");
  const fonte = sp.get("fonte") ?? "todas";
  if (fonte !== "todas" && !Object.hasOwn(FONTE_MAP, fonte)) return falha(400, "Fonte desconhecida.");
  const ids = fonte === "todas" ? FONTES.map((f) => f.id) : [fonte];
  const r = await Promise.allSettled(ids.map(buscar));
  const manchetes = r.flatMap((x) => (x.status === "fulfilled" ? x.value.slice(0, fonte === "todas" ? 4 : 8) : []));
  const falhas = ids.filter((_, i) => r[i].status === "rejected").map((id) => FONTE_MAP[id].nome);
  return NextResponse.json({ manchetes, falhas }, { headers: SEM_CACHE });
}

export const POST = soGet();
export const PUT = POST;
export const PATCH = POST;
