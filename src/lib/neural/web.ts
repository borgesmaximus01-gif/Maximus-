import { fnv1a } from "./texto";

/** Páginas da web que o usuário mandou o Cérebro ler. Ficam só neste navegador (IndexedDB). */
export type PaginaWeb = { id: string; url: string; titulo: string; texto: string; quando: number };
export type LinkWeb = { url: string; texto: string };
export type ResultadoBusca = { titulo: string; trecho: string; url: string };

export const WEB_LIMITES = { paginas: 60, texto: 40_000 } as const;

export const idDaUrl = (url: string) => `w-${fnv1a(url).toString(16)}${fnv1a(url.split("").reverse().join("")).toString(16)}`;

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/** Confere o que o servidor devolveu antes de usar (nunca confia no formato). */
export function lerResposta(j: unknown): { url: string; titulo: string; texto: string; links: LinkWeb[] } | null {
  if (!j || typeof j !== "object") return null;
  const o = j as Record<string, unknown>;
  const url = texto(o.url, 2000);
  const t = texto(o.texto, WEB_LIMITES.texto);
  if (!/^https?:\/\//i.test(url) || t.length < 20) return null;
  const links = (Array.isArray(o.links) ? o.links : [])
    .slice(0, 40)
    .map((l) => ({ url: texto((l as LinkWeb)?.url, 2000), texto: texto((l as LinkWeb)?.texto, 90) }))
    .filter((l) => /^https?:\/\//i.test(l.url) && l.texto);
  return { url, titulo: texto(o.titulo, 200) || url, texto: t, links };
}

export async function lerPaginaWeb(url: string): Promise<{ pagina: PaginaWeb; links: LinkWeb[] }> {
  const res = await fetch("/api/web", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
  const j: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(texto((j as { error?: unknown })?.error, 200) || "Não consegui ler essa página.");
  const r = lerResposta(j);
  if (!r) throw new Error("A resposta do servidor não era uma página de texto.");
  return { pagina: { id: idDaUrl(r.url), url: r.url, titulo: r.titulo, texto: r.texto, quando: Date.now() }, links: r.links };
}

export async function buscarNaWeb(q: string, lang: "pt" | "en"): Promise<ResultadoBusca[]> {
  const res = await fetch(`/api/web/busca?q=${encodeURIComponent(q)}&lang=${lang}`);
  const j: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(texto((j as { error?: unknown })?.error, 200) || "A busca falhou.");
  const lista = (j as { resultados?: unknown })?.resultados;
  if (!Array.isArray(lista)) return [];
  return lista
    .map((r) => ({ titulo: texto((r as ResultadoBusca)?.titulo, 200), trecho: texto((r as ResultadoBusca)?.trecho, 300), url: texto((r as ResultadoBusca)?.url, 2000) }))
    .filter((r) => r.titulo && /^https:\/\/(pt|en)\.wikipedia\.org\//.test(r.url));
}

/* ------------------------------------------------------------ IndexedDB */
const DB = "maximus-cerebro";
const STORE = "web";
function abrir(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = async <T,>(modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await abrir();
  return new Promise((res, rej) => {
    const r = fn(db.transaction(STORE, modo).objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
};

const ok = (d: unknown): d is PaginaWeb => {
  if (!d || typeof d !== "object") return false;
  const x = d as Record<string, unknown>;
  return typeof x.id === "string" && /^w-[0-9a-f]{6,20}$/.test(x.id) && typeof x.url === "string" && /^https?:\/\//.test(x.url) && typeof x.titulo === "string" && typeof x.texto === "string" && typeof x.quando === "number";
};
export const listarWeb = async (): Promise<PaginaWeb[]> => ((await tx("readonly", (s) => s.getAll())) as unknown[]).filter(ok).sort((a, b) => b.quando - a.quando);
export const salvarWeb = (p: PaginaWeb) => tx("readwrite", (s) => s.put({ ...p, texto: p.texto.slice(0, WEB_LIMITES.texto), titulo: p.titulo.slice(0, 200) }));
export const apagarWeb = (id: string) => tx("readwrite", (s) => s.delete(id));
