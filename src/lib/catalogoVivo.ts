import { z } from "./zod";
import { PROV_IDS, type ProvedorId } from "./cerebroia";
import { familia, forca, melhoresGratis, type ModeloVivo } from "./modelos";

/**
 * Catálogo atualizável: guarda neste aparelho o que cada provedor listou da última vez que o usuário (ou a atualização automática)
 * perguntou. Serve para: mostrar modelos novos como opção, reservas do fallback e a escolha automática dos melhores modelos grátis.
 */
const CHAVE_LS = "maximus.modelos.v1";
export const VALIDADE_MS = 24 * 3600_000;
export const MAX_POR_PROVEDOR = 3;

const Vivo = z.object({ id: z.string().regex(/^[A-Za-z0-9@._:/-]{1,80}$/), gratis: z.boolean(), ctx: z.number().optional() });
const Catalogo = z.object({ em: z.number(), por: z.partialRecord(z.enum(PROV_IDS), z.array(Vivo).max(300)) });
export type CatalogoSalvo = z.infer<typeof Catalogo>;
export type Candidato = { p: ProvedorId; m: string };

export function lerCatalogoSalvo(): CatalogoSalvo | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const p = Catalogo.safeParse(JSON.parse(localStorage.getItem(CHAVE_LS) ?? "null"));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}
export function salvarCatalogo(c: CatalogoSalvo) {
  try {
    localStorage.setItem(CHAVE_LS, JSON.stringify(c));
  } catch {
    /* sem espaço: segue sem guardar */
  }
}
export const catalogoVelho = (c: CatalogoSalvo | null, agora = Date.now()) => !c || agora - c.em > VALIDADE_MS;

/** Os melhores modelos grátis que o catálogo guardado conhece, dos provedores dados, do mais forte ao mais fraco. */
export function vivosOrdenados(c: CatalogoSalvo | null, provedores?: Set<ProvedorId>): Candidato[] {
  if (!c) return [];
  const todos: Candidato[] = [];
  for (const p of PROV_IDS) {
    if (provedores && !provedores.has(p)) continue;
    for (const m of melhoresGratis((c.por[p] ?? []) as ModeloVivo[], 12)) todos.push({ p, m: m.id });
  }
  return todos.sort((a, b) => forca(b.m) - forca(a.m));
}

/**
 * Conselho automático a partir do catálogo: os mais fortes, uma voz por família primeiro (para não ter três "Nemotron"),
 * no máximo 3 por provedor (espalha o limite grátis) e `max` no total.
 */
export function escolherAuto(c: CatalogoSalvo | null, chaves: Partial<Record<ProvedorId, string>>, max: number): Candidato[] {
  const provs = new Set(PROV_IDS.filter((p) => chaves[p]));
  const ord = vivosOrdenados(c, provs);
  const esc: Candidato[] = [];
  const porProv = new Map<ProvedorId, number>();
  const fams = new Set<string>();
  const tenta = (x: Candidato, exigeFamiliaNova: boolean) => {
    if (esc.length >= max || esc.some((e) => e.p === x.p && e.m === x.m)) return;
    if ((porProv.get(x.p) ?? 0) >= MAX_POR_PROVEDOR) return;
    if (exigeFamiliaNova && fams.has(familia(x.m))) return;
    esc.push(x);
    fams.add(familia(x.m));
    porProv.set(x.p, (porProv.get(x.p) ?? 0) + 1);
  };
  for (const x of ord) tenta(x, true);
  for (const x of ord) tenta(x, false);
  return esc;
}

/** Ids que apareceram agora e não estavam no catálogo anterior (só vale se já havia um catálogo antes). */
export function novosModelos(antes: CatalogoSalvo | null, depois: CatalogoSalvo): Candidato[] {
  if (!antes) return [];
  const novos: Candidato[] = [];
  for (const p of PROV_IDS) {
    const tinha = new Set((antes.por[p] ?? []).map((m) => m.id));
    if (!antes.por[p]) continue;
    for (const m of melhoresGratis((depois.por[p] ?? []) as ModeloVivo[], 12)) if (!tinha.has(m.id)) novos.push({ p, m: m.id });
  }
  return novos;
}

/** Pergunta a cada provedor com chave o que ele oferece agora. Quem falhar mantém a lista anterior. */
export async function atualizarCatalogo(chaves: Partial<Record<ProvedorId, string>>, signal?: AbortSignal): Promise<{ catalogo: CatalogoSalvo; falhas: ProvedorId[]; novos: Candidato[] }> {
  const antes = lerCatalogoSalvo();
  const por: CatalogoSalvo["por"] = { ...(antes?.por ?? {}) };
  const falhas: ProvedorId[] = [];
  for (const p of PROV_IDS) {
    const k = chaves[p];
    if (!k) continue;
    try {
      const r = await fetch("/api/modelos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p, k }), credentials: "same-origin", signal });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { modelos?: unknown };
      const ok = z.array(Vivo).max(300).safeParse(j.modelos);
      if (!ok.success) throw new Error("formato");
      por[p] = ok.data;
    } catch {
      if (signal?.aborted) break;
      falhas.push(p);
    }
  }
  const catalogo: CatalogoSalvo = { em: Date.now(), por };
  salvarCatalogo(catalogo);
  return { catalogo, falhas, novos: novosModelos(antes, catalogo) };
}
