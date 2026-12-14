import { mapearWikipedia, wikiUrl, type Lang } from "../web/busca";

/**
 * Fontes de pesquisa: endereços FIXOS (o texto do modelo só preenche a consulta, sempre codificada). Todas gratuitas e sem chave.
 * Cada resultado carrega o endereço que a própria fonte devolveu; nada é montado pelo modelo.
 */
export type TipoFonte = "wikipedia" | "openalex" | "crossref" | "arxiv" | "web" | "local";
export type Achado = { tipo: TipoFonte; titulo: string; url: string; trecho: string };
export type Buscador = { id: TipoFonte; nome: string; buscar: (consulta: string, f: typeof fetch, sinal?: AbortSignal) => Promise<Achado[]> };

const limpa = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
async function texto(f: typeof fetch, url: string, sinal?: AbortSignal, accept = "application/json"): Promise<string> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 9000);
  sinal?.addEventListener("abort", () => c.abort(), { once: true });
  try {
    const r = await f(url, { signal: c.signal, redirect: "error", headers: { Accept: accept, "User-Agent": "maximus-pesquisa/1.0" } });
    if (!r.ok) throw new Error(`${new URL(url).hostname} respondeu ${r.status}`);
    const s = await r.text();
    if (s.length > 2_000_000) throw new Error("resposta grande demais");
    return s;
  } finally {
    clearTimeout(t);
  }
}
const q = (c: string) => encodeURIComponent(c.slice(0, 160));

const wiki = (lang: Lang): Buscador => ({ id: "wikipedia", nome: `Wikipédia (${lang})`, buscar: async (c, f, s) => mapearWikipedia(JSON.parse(await texto(f, wikiUrl(lang, c.slice(0, 120)), s)), lang).slice(0, 4).map((r) => ({ tipo: "wikipedia" as const, titulo: r.titulo, url: r.url, trecho: r.trecho })) });

const openalex: Buscador = {
  id: "openalex", nome: "OpenAlex (artigos)",
  buscar: async (c, f, s) => {
    const j = JSON.parse(await texto(f, `https://api.openalex.org/works?search=${q(c)}&per-page=4&select=id,doi,title,publication_year,abstract_inverted_index`, s)) as { results?: { doi?: string; id?: string; title?: string; publication_year?: number; abstract_inverted_index?: Record<string, number[]> }[] };
    return (j.results ?? []).flatMap((w) => {
      const url = w.doi && /^https:\/\/doi\.org\//.test(w.doi) ? w.doi : w.id && /^https:\/\/openalex\.org\//.test(w.id) ? w.id : "";
      if (!url || !w.title) return [];
      const pos: [number, string][] = [];
      for (const [pal, idx] of Object.entries(w.abstract_inverted_index ?? {})) for (const i of idx) pos.push([i, pal]);
      const resumo = pos.sort((a, b) => a[0] - b[0]).map((p) => p[1]).join(" ").slice(0, 700);
      return [{ tipo: "openalex" as const, titulo: `${limpa(w.title)}${w.publication_year ? ` (${w.publication_year})` : ""}`, url, trecho: resumo }];
    });
  },
};

const crossref: Buscador = {
  id: "crossref", nome: "Crossref (artigos)",
  buscar: async (c, f, s) => {
    const j = JSON.parse(await texto(f, `https://api.crossref.org/works?query=${q(c)}&rows=4&select=DOI,title,abstract,issued`, s)) as { message?: { items?: { DOI?: string; title?: string[]; abstract?: string; issued?: { "date-parts"?: number[][] } }[] } };
    return (j.message?.items ?? []).flatMap((w) => {
      if (!w.DOI || !/^10\.\d{4,9}\/\S+$/.test(w.DOI) || !w.title?.[0]) return [];
      const ano = w.issued?.["date-parts"]?.[0]?.[0];
      return [{ tipo: "crossref" as const, titulo: `${limpa(w.title[0])}${ano ? ` (${ano})` : ""}`, url: `https://doi.org/${w.DOI}`, trecho: limpa(w.abstract ?? "").slice(0, 700) }];
    });
  },
};

const arxiv: Buscador = {
  id: "arxiv", nome: "arXiv (preprints)",
  buscar: async (c, f, s) => {
    const xml = await texto(f, `https://export.arxiv.org/api/query?search_query=all:${q(c)}&max_results=4`, s, "application/atom+xml");
    return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap((m) => {
      const id = /<id>(https?:\/\/arxiv\.org\/abs\/[^<\s]+)<\/id>/.exec(m[1])?.[1];
      const titulo = limpa(/<title>([\s\S]*?)<\/title>/.exec(m[1])?.[1] ?? "");
      if (!id || !titulo) return [];
      return [{ tipo: "arxiv" as const, titulo, url: id.replace(/^http:/, "https:"), trecho: limpa(/<summary>([\s\S]*?)<\/summary>/.exec(m[1])?.[1] ?? "").slice(0, 700) }];
    });
  },
};

export const BUSCADORES: Buscador[] = [wiki("pt"), wiki("en"), openalex, crossref, arxiv];
