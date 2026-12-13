import { describe, expect, it } from "vitest";
import { deflateRawSync } from "node:zlib";
import { arquivosDoZip, docxParaTexto, epubParaTexto, listarZip, secaoDe, htmlParaTexto } from "@/lib/formatos";
import { buscarTrechos, tipoDe, validarArquivo, type Doc } from "@/lib/docs";

const crc = (b: Buffer) => {
  let c = ~0;
  for (const x of b) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
};
/** Monta um ZIP real (deflate ou armazenado). `fakeSize` simula entrada que mente sobre o tamanho. */
function zip(files: Record<string, string | Buffer>, opts: { stored?: boolean; fakeSize?: number } = {}): Uint8Array {
  const loc: Buffer[] = [];
  const cen: Buffer[] = [];
  let off = 0;
  for (const [nome, c] of Object.entries(files)) {
    const raw = Buffer.from(c);
    const dat = opts.stored ? raw : deflateRawSync(raw);
    const nm = Buffer.from(nome);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(opts.stored ? 0 : 8, 8);
    h.writeUInt32LE(crc(raw), 14);
    h.writeUInt32LE(dat.length, 18);
    h.writeUInt32LE(raw.length, 22);
    h.writeUInt16LE(nm.length, 26);
    const l = Buffer.concat([h, nm, dat]);
    const g = Buffer.alloc(46);
    g.writeUInt32LE(0x02014b50, 0);
    g.writeUInt16LE(20, 4);
    g.writeUInt16LE(20, 6);
    g.writeUInt16LE(opts.stored ? 0 : 8, 10);
    g.writeUInt32LE(crc(raw), 16);
    g.writeUInt32LE(dat.length, 20);
    g.writeUInt32LE(opts.fakeSize ?? raw.length, 24);
    g.writeUInt16LE(nm.length, 28);
    g.writeUInt32LE(off, 42);
    cen.push(Buffer.concat([g, nm]));
    loc.push(l);
    off += l.length;
  }
  const cd = Buffer.concat(cen);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(cen.length, 8);
  e.writeUInt16LE(cen.length, 10);
  e.writeUInt32LE(cd.length, 12);
  e.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...loc, cd, e]));
}

const DOCX = {
  "word/document.xml": `<w:document><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Título &amp; Início</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Olá </w:t></w:r><w:r><w:t>mundo</w:t></w:r><w:r><w:tab/><w:t>fim</w:t></w:r></w:p></w:body></w:document>`,
};
const EPUB = {
  "META-INF/container.xml": `<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
  "OEBPS/content.opf": `<package><manifest><item id="b" href="cap2.xhtml"/><item id="a" href="cap1.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>`,
  "OEBPS/cap1.xhtml": `<html><head><style>x{}</style></head><body><h1>Princípio</h1><p>A razão é a base de tudo.</p><script>alert(1)</script></body></html>`,
  "OEBPS/cap2.xhtml": `<html><body><h2>Fim</h2><p>Gratidão e espanto como atitudes racionais.</p></body></html>`,
};

describe("formatos: ZIP, DOCX e EPUB", () => {
  it("lê ZIP com deflate e armazenado", async () => {
    for (const stored of [false, true]) {
      const r = await arquivosDoZip(zip({ "a/b/nota.txt": "conteúdo de teste do arquivo", "x.exe": "MZ", "pasta/": "" }, { stored }));
      expect(r.arquivos.map((a) => a.nome)).toEqual(["nota.txt"]);
      expect(new TextDecoder().decode(r.arquivos[0].dados)).toBe("conteúdo de teste do arquivo");
      expect(r.ignorados).toBe(1);
    }
  });
  it("recusa lixo, traversal e entrada que mente sobre o tamanho", async () => {
    expect(() => listarZip(new Uint8Array(100))).toThrow(/ZIP/);
    const t = await arquivosDoZip(zip({ "../../etc/passwd.txt": "x".repeat(50) }));
    expect(t.arquivos).toHaveLength(0);
    await expect(arquivosDoZip(zip({ "a.txt": "x".repeat(5000) }, { fakeSize: 100 }))).rejects.toThrow(/maior do que declarada/);
  });
  it("detecta bomba de compressão pela razão", () => {
    expect(() => listarZip(zip({ "a.txt": "0".repeat(2_000_000) }))).toThrow(/razão|compress/i);
  });
  it("extrai DOCX com título, tab e entidades", async () => {
    const r = await docxParaTexto(zip(DOCX));
    expect(r.texto).toBe("# Título & Início\n\nOlá mundo\tfim");
    await expect(docxParaTexto(zip({ "x.txt": "1" }))).rejects.toThrow(/DOCX/);
  });
  it("extrai EPUB na ordem da spine, sem script/style, com capítulos citáveis", async () => {
    const r = await epubParaTexto(zip(EPUB));
    expect(r.texto).toContain("A razão é a base de tudo.");
    expect(r.texto.indexOf("base de tudo")).toBeLessThan(r.texto.indexOf("Gratidão"));
    expect(r.texto).not.toMatch(/alert|x\{\}/);
    expect(r.secoes.map((s) => s.rotulo)).toEqual(["cap. 1 — Princípio", "cap. 2 — Fim"]);
    expect(secaoDe(r.secoes, r.texto.indexOf("Gratidão"))).toBe("cap. 2 — Fim");
    await expect(epubParaTexto(zip({ "a": "b" }))).rejects.toThrow(/EPUB/);
  });
  it("html vira texto sem markup", () => {
    expect(htmlParaTexto("<p>a &lt;b&gt; <b>c</b></p><p>d</p>")).toBe("a <b> c\n\nd");
  });
  it("busca cita a página/capítulo do trecho", () => {
    const d: Doc = { id: "d-123456", nome: "Livro", tipo: "epub", texto: "Primeiro capítulo fala da razão.\n\nSegundo capítulo fala da gratidão.", secoes: [{ rotulo: "cap. 1", inicio: 0 }, { rotulo: "cap. 2", inicio: 34 }], criado: 1 };
    expect(buscarTrechos([d], "gratidão")[0].local).toBe("cap. 2");
    expect(buscarTrechos([d], "razão")[0].local).toBe("cap. 1");
  });
  it("valida novos formatos", () => {
    expect(validarArquivo("l.epub", 1000, 0)).toBeNull();
    expect(validarArquivo("l.docx", 1000, 0)).toBeNull();
    expect(validarArquivo("l.zip", 1000, 0)).toBeNull();
    expect(validarArquivo("l.zip", 21 * 1024 * 1024, 0)).toMatch(/grande/);
    expect(tipoDe("a.EPUB")).toBe("epub");
    expect(tipoDe("a.docx")).toBe("docx");
  });
});
