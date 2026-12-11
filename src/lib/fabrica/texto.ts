/** Utilidades de texto da Fábrica: limpeza, contagem, Markdown simples para HTML seguro e semente para ideias repetíveis. */

// eslint-disable-next-line no-control-regex
const CONTROLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g;

/** Texto de formulário: sem caracteres de controle (mantém quebra de linha), no tamanho pedido. */
export function limparCampo(t: unknown, max: number): string {
  return typeof t === "string" ? t.normalize("NFC").replace(/\r\n?/g, "\n").replace(CONTROLE, "").slice(0, max) : "";
}
export const umaLinha = (t: unknown, max: number) => limparCampo(t, max).replace(/\s+/g, " ").trim();

export const contarPalavras = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

export function escaparHtml(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function slug(t: string, max = 40): string {
  return (
    t
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, max) || "maximus"
  );
}

const inline = (s: string) =>
  escaparHtml(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");

/**
 * Markdown pequeno (títulos, listas, citações, parágrafos, negrito e itálico) para HTML/XHTML.
 * Tudo é escapado antes; não há como entrar marcação do usuário. `base` desloca os níveis de título (1 → "#" vira h2).
 */
export function mdParaHtml(md: string, base = 0): string {
  const out: string[] = [];
  let lista: "ul" | "ol" | null = null;
  let par: string[] = [];
  const fechaPar = () => {
    if (par.length) out.push(`<p>${par.map(inline).join("<br/>")}</p>`);
    par = [];
  };
  const fechaLista = () => {
    if (lista) out.push(`</${lista}>`);
    lista = null;
  };
  for (const bruta of md.replace(/\r\n?/g, "\n").split("\n")) {
    const l = bruta.trimEnd();
    const h = /^(#{1,4})\s+(.+)$/.exec(l);
    const li = /^\s*(?:[-*•]|(\d+)[.)])\s+(.+)$/.exec(l);
    if (!l.trim()) {
      fechaPar();
      fechaLista();
    } else if (h) {
      fechaPar();
      fechaLista();
      const n = Math.min(6, h[1].length + base);
      out.push(`<h${n}>${inline(h[2])}</h${n}>`);
    } else if (li) {
      fechaPar();
      const tipo = li[1] ? "ol" : "ul";
      if (lista !== tipo) {
        fechaLista();
        out.push(`<${tipo}>`);
        lista = tipo;
      }
      out.push(`<li>${inline(li[2])}</li>`);
    } else if (/^>\s?/.test(l)) {
      fechaPar();
      fechaLista();
      out.push(`<blockquote><p>${inline(l.replace(/^>\s?/, ""))}</p></blockquote>`);
    } else {
      fechaLista();
      par.push(l);
    }
  }
  fechaPar();
  fechaLista();
  return out.join("\n");
}

/** Hash simples e estável (FNV-1a) para virar semente. */
export function hash(t: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Gerador pseudoaleatório repetível (mulberry32). */
export function aleatorio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Embaralha sem alterar a lista original, de forma repetível para a mesma semente. */
export function embaralhar<T>(xs: readonly T[], semente: number): T[] {
  const r = aleatorio(semente);
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Primeira letra maiúscula, sem mexer no resto. */
export const maiuscula = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

/** Dinheiro em reais, no formato do Brasil. */
export const reais = (n: number) => (Number.isFinite(n) ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "R$ 0,00");
