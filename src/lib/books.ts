import { z } from "./zod";

/** Consulta ao Internet Archive (busca avançada pública). Tudo aqui é puro: o servidor só chama o host fixo. */
export const IA_HOST = "https://archive.org/advancedsearch.php";

export const BooksQuerySchema = z
  .object({
    q: z.string().trim().min(2).max(80),
    autor: z.string().trim().max(60).optional(),
    lang: z.enum(["todas", "pt"]).default("todas"),
    page: z.coerce.number().int().min(1).max(10).default(1),
  })
  .strict();
export type BooksQuery = z.infer<typeof BooksQuerySchema>;

/** Só letras e números: nenhum operador do Lucene (+ - && || ! ( ) { } [ ] ^ " ~ * ? : \ /) sobrevive. */
export function termos(s: string, max = 8): string[] {
  return s
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, max)
    .map((t) => t.slice(0, 30));
}

export function buildQuery({ q, autor, lang }: Pick<BooksQuery, "q" | "autor" | "lang">): string | null {
  const t = termos(q);
  if (!t.length) return null;
  const a = autor ? termos(autor, 4) : [];
  const base = a.length ? `(title:(${t.join(" ")}) AND creator:(${a.join(" ")}))` : `(title:(${t.join(" ")}) OR creator:(${t.join(" ")}) OR subject:(${t.join(" ")}))`;
  const idioma = lang === "pt" ? " AND language:(Portuguese OR por OR pt)" : "";
  // texts = livros; -access-restricted-item = só o que abre sem empréstimo
  return `mediatype:texts AND -access-restricted-item:true AND ${base}${idioma}`;
}

export function iaUrl(query: string, page: number) {
  const u = new URL(IA_HOST);
  u.searchParams.set("q", query);
  for (const f of ["identifier", "title", "creator", "year", "language", "downloads"]) u.searchParams.append("fl[]", f);
  u.searchParams.set("rows", "12");
  u.searchParams.set("page", String(page));
  u.searchParams.append("sort[]", "downloads desc");
  u.searchParams.set("output", "json");
  return u;
}

const Str = z.union([z.string(), z.array(z.string()), z.number()]).optional();
const first = (v: z.infer<typeof Str>) => (Array.isArray(v) ? v[0] : v === undefined ? undefined : String(v));
const IaDoc = z.object({ identifier: z.string().regex(/^[A-Za-z0-9._-]{1,100}$/), title: Str, creator: Str, year: Str, language: Str, downloads: z.number().optional() }).passthrough();
const IaResponse = z.object({ response: z.object({ numFound: z.number().int().min(0), docs: z.array(z.unknown()).max(50) }) }).passthrough();

export type Item = { id: string; titulo: string; autor: string; ano: string; idioma: string; downloads: number; url: string };

/** Tira marcação, controla comprimento. O texto vira texto no React (nunca HTML). */
const limpa = (s: string | undefined, max: number) =>
  (s ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export function mapResponse(json: unknown): { total: number; itens: Item[] } | null {
  const r = IaResponse.safeParse(json);
  if (!r.success) return null;
  const itens: Item[] = [];
  for (const d of r.data.response.docs) {
    const p = IaDoc.safeParse(d);
    if (!p.success) continue;
    const x = p.data;
    const titulo = limpa(first(x.title), 140);
    if (!titulo) continue;
    itens.push({
      id: x.identifier,
      titulo,
      autor: limpa(first(x.creator), 80) || "Autor não informado",
      ano: limpa(first(x.year), 4),
      idioma: limpa(first(x.language), 20),
      downloads: x.downloads ?? 0,
      url: `https://archive.org/details/${encodeURIComponent(x.identifier)}`,
    });
  }
  return { total: r.data.response.numFound, itens };
}
