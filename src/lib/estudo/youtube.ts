import { limparAmostras, type Amostra } from "./analise";

/**
 * Coleta uma amostra do YouTube pela API oficial (YouTube Data API v3), direto do navegador do usuário.
 * Gasta cerca de 205 unidades da cota grátis (10.000 por dia): dá uns 45 estudos por dia. Sem cartão de crédito.
 * A chave (ou o login do Google) fica só neste navegador e só viaja para o Google.
 */
const API = "https://www.googleapis.com/youtube/v3";

export type Autenticacao = { chave?: string; token?: string };
export type OpcoesEstudo = { tema: string; duracao: "qualquer" | "curto" | "medio" | "longo"; dias: number };

export const chaveValida = (c: string) => /^[A-Za-z0-9_-]{20,80}$/.test(c);

/** "PT1H2M3S" → segundos. */
export function duracaoIso(iso: unknown): number | undefined {
  if (typeof iso !== "string") return undefined;
  const m = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return undefined;
  return Number(m[1] ?? 0) * 86_400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
}

const idOk = (x: unknown): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{11}$/.test(x);
const nu = (x: unknown) => (typeof x === "string" && /^\d{1,15}$/.test(x) ? Number(x) : undefined);

type Item = { id?: unknown; snippet?: { title?: unknown; channelTitle?: unknown; channelId?: unknown; publishedAt?: unknown; tags?: unknown }; statistics?: Record<string, unknown>; contentDetails?: { duration?: unknown } };

/** Item de videos.list → Amostra (descarta o que não confere). */
export function lerItem(item: unknown, inscritosPorCanal: ReadonlyMap<string, number>): (Amostra & { canalId?: string }) | null {
  const o = item as Item | null;
  if (!o || !idOk(o.id) || typeof o.snippet?.title !== "string") return null;
  const views = nu(o.statistics?.viewCount);
  if (views === undefined) return null;
  const canalId = typeof o.snippet.channelId === "string" && /^[\w-]{10,40}$/.test(o.snippet.channelId) ? o.snippet.channelId : undefined;
  return {
    id: o.id,
    titulo: o.snippet.title,
    canal: typeof o.snippet.channelTitle === "string" ? o.snippet.channelTitle : undefined,
    views,
    likes: nu(o.statistics?.likeCount),
    comentarios: nu(o.statistics?.commentCount),
    segundos: duracaoIso(o.contentDetails?.duration),
    publicadoEm: typeof o.snippet.publishedAt === "string" ? o.snippet.publishedAt.slice(0, 10) : undefined,
    inscritos: canalId ? inscritosPorCanal.get(canalId) : undefined,
    tags: Array.isArray(o.snippet.tags) ? o.snippet.tags.filter((t): t is string => typeof t === "string") : undefined,
    canalId,
  };
}

type Buscar = typeof fetch;

async function chamar(caminho: string, params: Record<string, string>, auth: Autenticacao, f: Buscar): Promise<{ items?: unknown[] }> {
  const q = new URLSearchParams(params);
  const headers: Record<string, string> = {};
  if (auth.chave) q.set("key", auth.chave);
  else if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  else throw new Error("Falta a chave do YouTube. Cole abaixo uma chave grátis ou conecte a conta Google em Conexões.");
  const r = await f(`${API}${caminho}?${q}`, { headers, credentials: "omit", referrerPolicy: "no-referrer" });
  if (r.ok) return (await r.json()) as { items?: unknown[] };
  const j = (await r.json().catch(() => ({}))) as { error?: { errors?: { reason?: string }[]; message?: string } };
  const motivo = j.error?.errors?.[0]?.reason ?? "";
  if (motivo === "quotaExceeded" || motivo === "dailyLimitExceeded") throw new Error("A cota grátis de hoje do YouTube acabou (10.000 unidades por dia). Ela renova à meia-noite no horário do Pacífico; tente amanhã.");
  if (r.status === 400 && /key/i.test(`${motivo} ${j.error?.message ?? ""}`)) throw new Error("O Google não aceitou essa chave. Confira se copiou inteira.");
  if (r.status === 401) throw new Error("A sessão do Google expirou. Conecte de novo ou use uma chave de API.");
  if (r.status === 403) throw new Error("O Google recusou: ative a “YouTube Data API v3” no projeto da chave e confira as restrições dela (site e API).");
  throw new Error(`O YouTube respondeu ${r.status}. Tente de novo em instantes.`);
}

const DUR: Record<OpcoesEstudo["duracao"], string | undefined> = { qualquer: undefined, curto: "short", medio: "medium", longo: "long" };

/**
 * Amostra do nicho: os mais vistos do período + os mais recentes do mesmo assunto.
 * Os recentes representam o “vídeo comum”; as lições comparam os campeões com ele.
 */
export async function coletarYouTube(op: OpcoesEstudo, auth: Autenticacao, f: Buscar = fetch, agora = Date.now()): Promise<Amostra[]> {
  const tema = op.tema.trim().slice(0, 100);
  if (tema.length < 3) throw new Error("Escreva o assunto que você quer estudar (pelo menos 3 letras).");
  const dias = Math.min(1095, Math.max(7, Math.round(op.dias) || 365));
  const depois = new Date(agora - dias * 86_400_000).toISOString().replace(/\.\d+Z$/, "Z");
  const base: Record<string, string> = { part: "snippet", type: "video", q: tema, regionCode: "BR", relevanceLanguage: "pt", safeSearch: "moderate", publishedAfter: depois };
  const dur = DUR[op.duracao];
  if (dur) base.videoDuration = dur;
  const [mais, novos] = await Promise.all([
    chamar("/search", { ...base, order: "viewCount", maxResults: "30" }, auth, f),
    chamar("/search", { ...base, order: "date", maxResults: "30" }, auth, f),
  ]);
  const ids = [...new Set([...(mais.items ?? []), ...(novos.items ?? [])].map((i) => (i as { id?: { videoId?: unknown } }).id?.videoId).filter(idOk))].slice(0, 60);
  if (!ids.length) return [];
  const itens: unknown[] = [];
  for (let i = 0; i < ids.length; i += 50) itens.push(...((await chamar("/videos", { part: "snippet,statistics,contentDetails", id: ids.slice(i, i + 50).join(","), maxResults: "50" }, auth, f)).items ?? []));
  const canais = [...new Set(itens.map((x) => (x as Item).snippet?.channelId).filter((c): c is string => typeof c === "string" && /^[\w-]{10,40}$/.test(c)))].slice(0, 50);
  const inscritos = new Map<string, number>();
  if (canais.length) {
    const r = await chamar("/channels", { part: "statistics", id: canais.join(","), maxResults: "50" }, auth, f).catch(() => ({ items: [] as unknown[] }));
    for (const c of r.items ?? []) {
      const o = c as { id?: unknown; statistics?: { subscriberCount?: unknown; hiddenSubscriberCount?: unknown } };
      const n = nu(o.statistics?.subscriberCount);
      if (typeof o.id === "string" && n !== undefined && o.statistics?.hiddenSubscriberCount !== true) inscritos.set(o.id, n);
    }
  }
  return limparAmostras(itens.map((x) => lerItem(x, inscritos)).filter((x): x is NonNullable<typeof x> => x !== null));
}
