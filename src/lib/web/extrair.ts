/**
 * Extrai o texto legível, o título e os links de um HTML, SEM interpretar o HTML como página:
 * um varredor linear que descarta scripts, estilos e blocos de navegação. O resultado é texto puro.
 */
export type Extraido = { titulo: string; texto: string; links: { url: string; texto: string }[] };

const IGNORAR = new Set(["script", "style", "noscript", "template", "svg", "iframe", "object", "embed", "nav", "footer", "aside", "button", "select", "textarea", "dialog", "canvas", "audio", "video"]);
const BLOCO = new Set(["p", "div", "br", "li", "ul", "ol", "tr", "td", "th", "table", "section", "article", "main", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "hr", "dd", "dt", "dl", "figure", "figcaption", "header", "caption"]);

const NOMES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", laquo: "«", raquo: "»", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", agrave: "à", acirc: "â", ecirc: "ê", ocirc: "ô", atilde: "ã", otilde: "õ", ccedil: "ç", uuml: "ü", ntilde: "ñ",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Agrave: "À", Acirc: "Â", Ecirc: "Ê", Ocirc: "Ô", Atilde: "Ã", Otilde: "Õ", Ccedil: "Ç", copy: "©", reg: "®", deg: "°", middot: "·", bull: "•", times: "×",
};

export function decodificar(t: string): string {
  return t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,8});/gi, (m, e: string) => {
    if (e[0] === "#") {
      const cp = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!Number.isInteger(cp) || cp < 32 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return " ";
      return String.fromCodePoint(cp);
    }
    return NOMES[e] ?? NOMES[e.toLowerCase()] ?? m;
  });
}

/** Controle e direção de texto (bidi) fora do texto mostrado ao usuário e do que vai ao modelo. */
export const limpar = (t: string) => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f‪-‮⁦-⁩​-‏﻿]/g, "");

function atributo(tag: string, nome: string): string | null {
  const re = new RegExp(`(?:^|[\\s/])${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i");
  const m = re.exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
}

export function extrairHtml(html: string, base: string, maxTexto = 60_000, maxLinks = 40): Extraido {
  const out: string[] = [];
  const links: { url: string; texto: string }[] = [];
  const vistos = new Set<string>();
  let titulo = "";
  let tam = 0;
  let linkAtual: { href: string; ini: number } | null = null;
  const n = html.length;
  let i = 0;

  const empurrar = (s: string) => {
    if (!s) return;
    out.push(s);
    tam += s.length;
  };
  const fechar = (re: RegExp, de: number) => {
    re.lastIndex = de;
    const m = re.exec(html);
    return m ? m.index + m[0].length : n;
  };

  while (i < n && tam < maxTexto * 2) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      empurrar(decodificar(html.slice(i)));
      break;
    }
    if (lt > i) empurrar(decodificar(html.slice(i, lt)));
    if (html.startsWith("<!--", lt)) {
      const f = html.indexOf("-->", lt + 4);
      i = f < 0 ? n : f + 3;
      continue;
    }
    const gt = html.indexOf(">", lt + 1);
    if (gt < 0) break;
    const tag = html.slice(lt + 1, gt);
    const m = /^(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(tag);
    if (!m) {
      empurrar("<");
      i = lt + 1;
      continue;
    }
    const fechando = m[1] === "/";
    const nome = m[2].toLowerCase();
    i = gt + 1;
    if (nome === "title" && !fechando) {
      const f = fechar(/<\/title\s*>/gi, i);
      if (!titulo) titulo = decodificar(html.slice(i, Math.max(i, f - 8))).replace(/\s+/g, " ").trim().slice(0, 200);
      i = f;
      continue;
    }
    if (IGNORAR.has(nome) && !fechando && !/\/\s*$/.test(tag)) {
      i = fechar(new RegExp(`</${nome}\\s*>`, "gi"), i);
      continue;
    }
    if (nome === "a") {
      if (!fechando) {
        const href = atributo(tag, "href");
        linkAtual = href ? { href, ini: out.length } : null;
      } else if (linkAtual) {
        const texto = out.slice(linkAtual.ini).join("").replace(/\s+/g, " ").trim().slice(0, 90);
        try {
          const u = new URL(linkAtual.href.trim(), base);
          u.hash = "";
          if ((u.protocol === "http:" || u.protocol === "https:") && texto.length >= 3 && links.length < maxLinks && !vistos.has(u.href)) {
            vistos.add(u.href);
            links.push({ url: u.href, texto: limpar(texto) });
          }
        } catch {
          /* href inválido: ignora */
        }
        linkAtual = null;
      }
      continue;
    }
    if (BLOCO.has(nome)) empurrar("\n");
  }

  const texto = limpar(out.join(""))
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxTexto);
  return { titulo: limpar(titulo), texto, links };
}
