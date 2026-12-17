import { describe, expect, it } from "vitest";
import { deflateRawSync } from "node:zlib";
import { docxParaTexto, epubParaTexto } from "@/lib/docsFormatos";
import { listarZip } from "@/lib/zip";
import { tipoDe, validarArquivo } from "@/lib/docs";

/** ZIP real montado à mão (CRC não é conferido pelo leitor; método 8 = deflate de verdade pelo zlib do Node). */
function zip(arq: Record<string, string>, opc: { declarado?: number } = {}): ArrayBuffer {
  const partes: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const [nome, conteudo] of Object.entries(arq)) {
    const nb = Buffer.from(nome), dados = Buffer.from(conteudo), comp = deflateRawSync(dados);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(dados.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(opc.declarado ?? dados.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    partes.push(lh, nb, comp); central.push(ch, nb); off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central), fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(Object.keys(arq).length, 10); fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(off, 16);
  const b = Buffer.concat([...partes, cd, fim]);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
}

describe("DOCX e EPUB (ZIP real, sem dependências)", () => {
  it("DOCX: extrai parágrafos, tabs e entidades", async () => {
    const xml = `<w:document><w:body><w:p><w:r><w:t>Olá &amp; bem-vindo</w:t></w:r></w:p><w:p><w:r><w:t>Segunda</w:t><w:tab/><w:t>linha &lt;ok&gt;</w:t></w:r></w:p></w:body></w:document>`;
    const r = await docxParaTexto(zip({ "word/document.xml": xml }));
    expect(r.texto).toBe("Olá & bem-vindo\nSegunda\tlinha <ok>");
  });
  it("EPUB: segue a ordem da spine e marca os capítulos", async () => {
    const buf = zip({
      "META-INF/container.xml": `<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
      "OEBPS/content.opf": `<package><manifest><item id="b" href="b.xhtml"/><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>`,
      "OEBPS/a.xhtml": `<html><body><h1>Um</h1><p>Primeiro capítulo com texto suficiente.</p></body></html>`,
      "OEBPS/b.xhtml": `<html><body><p>Segundo capítulo também com texto suficiente.</p><script>alert(1)</script></body></html>`,
    });
    const r = await epubParaTexto(buf);
    expect(r.capitulos).toBe(2);
    expect(r.texto.indexOf("Primeiro")).toBeLessThan(r.texto.indexOf("Segundo"));
    expect(r.texto).toContain("§ Capítulo 2");
    expect(r.texto).not.toContain("alert");
  });
  it("recusa ZIP inválido, EPUB com caminho '..' e bomba de compressão (tamanho declarado menor que o real)", async () => {
    await expect(docxParaTexto(new ArrayBuffer(64))).rejects.toThrow(/ZIP inválido/);
    await expect(epubParaTexto(zip({ "META-INF/container.xml": `<rootfile full-path="../x.opf"/>` }))).rejects.toThrow(/pacote/);
    await expect(docxParaTexto(zip({ "word/document.xml": "A".repeat(100_000) }, { declarado: 1000 }))).rejects.toThrow(/maior que o declarado/);
    await expect(docxParaTexto(zip({ "word/document.xml": "x" }, { declarado: 9 * 1024 * 1024 }))).rejects.toThrow(/grande demais/);
    expect(listarZip(zip({ a: "1" }))).toHaveLength(1);
  });
  it("tipos e validação de nome", () => {
    expect(tipoDe("livro.EPUB")).toBe("epub");
    expect(tipoDe("a.docx")).toBe("docx");
    expect(validarArquivo("a.exe", 10, 0)).toMatch(/Formato/);
    expect(validarArquivo("a.docx", 10, 0)).toBeNull();
  });
});
