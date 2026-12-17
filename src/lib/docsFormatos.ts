import { ZIP_LIMITES, lerEntrada, listarZip } from "./zip";
import { limparTexto } from "./docs";

/** Texto de DOCX e EPUB, só no navegador, sem enviar nada. EPUB preserva a ordem dos capítulos (marcador "§ Capítulo n"). */
const dec = new TextDecoder("utf-8");
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const entidades = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, g: string) => (g[0] === "#" ? String.fromCodePoint(Math.min(0x10ffff, g[1].toLowerCase() === "x" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10)) || 32) : (ENT[g.toLowerCase()] ?? m)));

export async function docxParaTexto(buf: ArrayBuffer): Promise<{ texto: string }> {
  const lista = listarZip(buf);
  const e = lista.find((x) => x.nome === "word/document.xml");
  if (!e) throw new Error("DOCX sem word/document.xml.");
  const xml = dec.decode(await lerEntrada(buf, e, { restante: ZIP_LIMITES.total }));
  const t = xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:(br|cr)\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "");
  return { texto: limparTexto(entidades(t).replace(/\n{3,}/g, "\n\n").trim()) };
}

export async function epubParaTexto(buf: ArrayBuffer): Promise<{ texto: string; capitulos: number }> {
  const lista = listarZip(buf);
  const orc = { restante: ZIP_LIMITES.total };
  const ler = async (nome: string) => {
    const e = lista.find((x) => x.nome === nome);
    return e ? dec.decode(await lerEntrada(buf, e, orc)) : null;
  };
  const container = await ler("META-INF/container.xml");
  const opfPath = /full-path="([^"]+)"/.exec(container ?? "")?.[1];
  if (!opfPath || opfPath.includes("..")) throw new Error("EPUB sem pacote válido.");
  const opf = await ler(opfPath);
  if (!opf) throw new Error("EPUB sem arquivo de pacote.");
  const base = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
  const manifesto = new Map<string, string>();
  for (const m of opf.matchAll(/<item\b[^>]*>/g)) {
    const id = /\bid="([^"]+)"/.exec(m[0])?.[1], href = /\bhref="([^"]+)"/.exec(m[0])?.[1];
    if (id && href) manifesto.set(id, href);
  }
  const ordem = [...opf.matchAll(/<itemref\b[^>]*\bidref="([^"]+)"/g)].map((m) => manifesto.get(m[1])).filter((x): x is string => !!x && !x.includes(".."));
  const partes: string[] = [];
  let n = 0, tam = 0;
  for (const href of ordem.slice(0, 500)) {
    const html = await ler(decodeURIComponent(base + href.split("#")[0]));
    if (!html) continue;
    const t = entidades(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/<\/(p|div|h[1-6]|li|br)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (t.length < 20) continue;
    n++;
    partes.push(`§ Capítulo ${n}\n${t}`);
    tam += t.length;
    if (tam > 3_000_000) break;
  }
  if (!partes.length) throw new Error("EPUB sem texto legível.");
  return { texto: limparTexto(partes.join("\n\n")), capitulos: n };
}
