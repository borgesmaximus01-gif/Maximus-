import { z } from "../zod";
import { decodificar, limpar } from "./extrair";

export const LANGS = ["pt", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const BuscaQuery = z
  .object({ q: z.string().trim().min(2).max(120), lang: z.enum(LANGS).default("pt") })
  .strict();

export const wikiUrl = (lang: Lang, q: string) =>
  `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=8&srprop=snippet&format=json&utf8=1`;

export const paginaWiki = (lang: Lang, titulo: string) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(titulo.replace(/ /g, "_"))}`;

export type Resultado = { titulo: string; trecho: string; url: string };

/** Converte a resposta da API da Wikipédia em resultados simples (só texto, sem HTML). */
export function mapearWikipedia(json: unknown, lang: Lang): Resultado[] {
  const lista = (json as { query?: { search?: unknown } })?.query?.search;
  if (!Array.isArray(lista)) return [];
  const out: Resultado[] = [];
  for (const it of lista.slice(0, 10)) {
    const t = (it as { title?: unknown }).title;
    const s = (it as { snippet?: unknown }).snippet;
    if (typeof t !== "string" || t.length < 1 || t.length > 200) continue;
    const trecho = typeof s === "string" ? limpar(decodificar(s.replace(/<[^>]*>/g, ""))).replace(/\s+/g, " ").trim().slice(0, 240) : "";
    out.push({ titulo: limpar(t), trecho, url: paginaWiki(lang, t) });
  }
  return out;
}
