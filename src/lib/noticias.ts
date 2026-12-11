import { decodificar, limpar } from "./web/extrair";

/**
 * Manchetes do mundo a partir de uma lista FIXA de feeds públicos (RSS/Atom), de linhas editoriais diferentes,
 * incluindo uma fonte católica. O usuário não escolhe URL: só a fonte, por id. Nada de fofoca de algoritmo:
 * só título, fonte, data e link, para você ler a matéria inteira e julgar.
 */
export type Fonte = { id: string; nome: string; url: string; linha: string };
export const FONTES: Fonte[] = [
  { id: "bbc", nome: "BBC News Brasil", url: "https://feeds.bbci.co.uk/portuguese/rss.xml", linha: "internacional, pública britânica" },
  { id: "g1", nome: "g1", url: "https://g1.globo.com/rss/g1/", linha: "brasileira, comercial" },
  { id: "agencia-brasil", nome: "Agência Brasil", url: "https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml", linha: "brasileira, estatal" },
  { id: "dw", nome: "DW Brasil", url: "https://rss.dw.com/rdf/rss-br-all", linha: "internacional, pública alemã" },
  { id: "vaticano", nome: "Vatican News", url: "https://www.vaticannews.va/pt.rss.xml", linha: "católica, Santa Sé" },
];
export const FONTE_MAP = Object.fromEntries(FONTES.map((f) => [f.id, f]));

export type Manchete = { titulo: string; link: string; data?: string; resumo?: string; fonte: string };

const texto = (t: string) =>
  limpar(decodificar(decodificar(t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, " ")).replace(/<[^>]*>/g, " ")))
    .replace(/\s+/g, " ")
    .trim();
const campo = (bloco: string, nome: string) => {
  const m = new RegExp(`<${nome}(?:\\s[^>]*)?>([\\s\\S]*?)</${nome}>`, "i").exec(bloco);
  return m ? m[1] : "";
};
const linkOk = (u: string) => {
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : null;
  } catch {
    return null;
  }
};

/** Lê RSS 2.0, RDF (RSS 1.0) e Atom sem interpretar HTML. Título e resumo viram texto puro. */
export function lerFeed(xml: string, fonte: string, max = 8): Manchete[] {
  const out: Manchete[] = [];
  const blocos = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? [];
  for (const b of blocos) {
    const titulo = texto(campo(b, "title")).slice(0, 200);
    let link = texto(campo(b, "link"));
    if (!link) link = /<link\b[^>]*href\s*=\s*["']([^"']+)["']/i.exec(b)?.[1] ?? "";
    const url = linkOk(decodificar(link.trim()));
    if (!titulo || !url) continue;
    const dataBruta = texto(campo(b, "pubDate") || campo(b, "updated") || campo(b, "published") || campo(b, "dc:date"));
    const t = Date.parse(dataBruta);
    const resumo = texto(campo(b, "description") || campo(b, "summary")).slice(0, 280);
    out.push({ titulo, link: url, fonte, ...(Number.isFinite(t) ? { data: new Date(t).toISOString() } : {}), ...(resumo ? { resumo } : {}) });
    if (out.length >= max) break;
  }
  return out;
}
