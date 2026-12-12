import { describe, expect, it } from "vitest";
import { BooksQuerySchema, buildQuery, iaUrl, mapResponse, termos } from "@/lib/books";
import { CATALOGO, GENEROS, buscaDoLivro, buscarCatalogo } from "@/lib/catalogo";

describe("busca no Internet Archive", () => {
  it("remove operadores do Lucene: só letras e números chegam à consulta", () => {
    expect(termos('dom" OR (title:* ) -x +y ~ ^ \\ /')).toEqual(["dom", "OR", "title", "x", "y"]);
    const q = buildQuery({ q: 'a" OR mediatype:movies', autor: "x) OR (y", lang: "todas" })!;
    expect(q).not.toMatch(/["*?\\\/~^]/);
    expect(q.startsWith("mediatype:texts AND -access-restricted-item:true AND ")).toBe(true);
    expect(q.match(/\(/g)!.length).toBe(q.match(/\)/g)!.length);
  });
  it("exige termos reais", () => {
    expect(buildQuery({ q: "!!!", lang: "todas" })).toBeNull();
  });
  it("filtra por português quando pedido", () => {
    expect(buildQuery({ q: "dom casmurro", lang: "pt" })).toContain("language:(Portuguese OR por OR pt)");
  });
  it("valida os parâmetros e rejeita campos extras", () => {
    expect(BooksQuerySchema.safeParse({ q: "dom casmurro" }).success).toBe(true);
    expect(BooksQuerySchema.safeParse({ q: "a" }).success).toBe(false);
    expect(BooksQuerySchema.safeParse({ q: "ok", page: "99" }).success).toBe(false);
    expect(BooksQuerySchema.safeParse({ q: "ok", host: "evil.test" }).success).toBe(false);
    expect(BooksQuerySchema.safeParse({ q: "ok", lang: "xx" }).success).toBe(false);
  });
  it("a URL aponta sempre para archive.org", () => {
    const u = iaUrl(buildQuery({ q: "dom casmurro", lang: "todas" })!, 2);
    expect(u.origin).toBe("https://archive.org");
    expect(u.pathname).toBe("/advancedsearch.php");
    expect(u.searchParams.get("page")).toBe("2");
  });
  it("mapeia e sanitiza a resposta: descarta ids inválidos e tira HTML", () => {
    const r = mapResponse({
      response: {
        numFound: 3,
        docs: [
          { identifier: "bom-id_1", title: "<script>alert(1)</script>Dom Casmurro", creator: ["Machado de Assis"], year: 1899, language: ["por"], downloads: 10 },
          { identifier: "../../etc/passwd", title: "ruim" },
          { identifier: "sem-titulo" },
          "lixo",
        ],
      },
    })!;
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0].titulo).not.toContain("<");
    expect(r.itens[0].url).toBe("https://archive.org/details/bom-id_1");
    expect(r.itens[0].autor).toBe("Machado de Assis");
    expect(mapResponse({ nada: 1 })).toBeNull();
    expect(mapResponse(null)).toBeNull();
  });
});

describe("catálogo de clássicos", () => {
  it("ids únicos, áreas válidas e anos plausíveis", () => {
    const ids = CATALOGO.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    const areas = new Set(GENEROS.map((g) => g.id));
    for (const l of CATALOGO) {
      expect(areas.has(l.genero)).toBe(true);
      expect(l.titulo.length).toBeGreaterThan(1);
      expect(Number.isInteger(l.ano)).toBe(true);
      expect(l.ano).toBeLessThanOrEqual(2026);
    }
    expect(CATALOGO.length).toBeGreaterThanOrEqual(100);
    for (const g of GENEROS) expect(CATALOGO.some((l) => l.genero === g.id)).toBe(true);
  });
  it("busca sem acento e por área", () => {
    expect(buscarCatalogo("machado").length).toBeGreaterThanOrEqual(3);
    expect(buscarCatalogo("principe")[0].autor).toContain("Maquiavel");
    expect(buscarCatalogo("", "tec").every((l) => l.genero === "tec")).toBe(true);
    expect(buscarCatalogo("zzzzz")).toEqual([]);
  });
  it("gera busca válida para todo livro", () => {
    for (const l of CATALOGO) {
      const p = buscaDoLivro(l);
      const q = buildQuery({ q: p.q, autor: p.autor, lang: "todas" });
      expect(q, l.titulo).not.toBeNull();
      expect(BooksQuerySchema.safeParse({ q: p.q.slice(0, 80), ...(p.autor ? { autor: p.autor } : {}) }).success, l.titulo).toBe(true);
    }
  });
});
