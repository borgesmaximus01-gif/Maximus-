import { decodificar, limpar } from "../web/extrair";

/**
 * Conversão de documentos para Markdown (a ideia do MarkItDown, da Microsoft). Implementação própria e pequena:
 * cobre HTML, CSV/TSV, JSON, XML e texto. PDF, DOCX, XLSX e imagens com OCR NÃO são convertidos aqui (precisam de bibliotecas
 * ou de um servidor Python); o PDF continua sendo lido pelo pdf.js da Biblioteca, no navegador.
 */
export const FORMATOS = ["html", "htm", "csv", "tsv", "json", "xml", "txt", "md", "markdown"] as const;

const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ").trim();

function tabela(linhas: string[][]): string {
  if (!linhas.length) return "";
  const n = Math.max(...linhas.map((l) => l.length));
  const l = linhas.map((r) => Array.from({ length: n }, (_, i) => esc(r[i] ?? "")));
  return [`| ${l[0].join(" | ")} |`, `| ${l[0].map(() => "---").join(" | ")} |`, ...l.slice(1).map((r) => `| ${r.join(" | ")} |`)].join("\n");
}

/** Lê CSV com aspas, vírgulas e quebras de linha dentro de campos (RFC 4180). */
export function lerCsv(texto: string, sep = ","): string[][] {
  const out: string[][] = [];
  let linha: string[] = [];
  let campo = "";
  let aspas = false;
  const t = texto.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) {
      linha.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo);
      campo = "";
      if (linha.some((x) => x !== "") || linha.length > 1) out.push(linha);
      linha = [];
    } else campo += c;
  }
  if (campo !== "" || linha.length) {
    linha.push(campo);
    out.push(linha);
  }
  return out;
}

export function htmlParaMarkdown(html: string, maxChars = 120_000): string {
  let t = html.slice(0, 600_000);
  t = t.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg|head|iframe|template)\b[\s\S]*?<\/\1>/gi, "");
  t = t.replace(/<table\b[\s\S]*?<\/table>/gi, (tb) => {
    const linhas = [...tb.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map((tr) => [...tr[0].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => decodificar(c[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ")));
    return `\n\n${tabela(linhas)}\n\n`;
  });
  t = t.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, c: string) => `\n\n\`\`\`\n${decodificar(c.replace(/<[^>]+>/g, "")).replace(/\n+$/, "")}\n\`\`\`\n\n`);
  t = t.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, n: string, c: string) => `\n\n${"#".repeat(Number(n))} ${c.replace(/<[^>]+>/g, "").trim()}\n\n`);
  t = t.replace(/<a\b[^>]*?href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, h: string, c: string) => {
    const txt = c.replace(/<[^>]+>/g, "").trim();
    return /^(https?:|\/|#|mailto:)/i.test(h.trim()) && txt ? `[${txt}](${h.trim().replace(/\)/g, "%29")})` : txt;
  });
  t = t.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**").replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*").replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, "`$1`");
  t = t.replace(/<li\b[^>]*>/gi, "\n- ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|section|article|ul|ol|blockquote|tr|header|footer|main)>/gi, "\n\n").replace(/<(p|div|section|article|ul|ol|blockquote|main)\b[^>]*>/gi, "\n");
  t = t.replace(/<[^>]+>/g, "");
  t = limpar(decodificar(t)).replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return t.slice(0, maxChars);
}

export type Conversao = { markdown: string; formato: string; truncado: boolean };

export function paraMarkdown(nome: string, conteudo: string, maxChars = 120_000): Conversao {
  const ext = (nome.split(".").pop() ?? "").toLowerCase();
  let md: string;
  let formato: string;
  switch (ext) {
    case "html":
    case "htm":
      md = htmlParaMarkdown(conteudo, maxChars * 2);
      formato = "html";
      break;
    case "csv":
    case "tsv":
      md = tabela(lerCsv(conteudo.slice(0, 500_000), ext === "tsv" ? "\t" : conteudo.split("\n", 1)[0].includes(";") && !conteudo.split("\n", 1)[0].includes(",") ? ";" : ","));
      formato = ext;
      break;
    case "json": {
      let bonito = conteudo;
      try {
        bonito = JSON.stringify(JSON.parse(conteudo), null, 2);
      } catch {
        /* segue como veio */
      }
      md = "```json\n" + bonito + "\n```";
      formato = "json";
      break;
    }
    case "xml":
      md = "```xml\n" + conteudo + "\n```";
      formato = "xml";
      break;
    case "md":
    case "markdown":
    case "txt":
      md = limpar(conteudo);
      formato = ext;
      break;
    default:
      throw new Error(`Formato .${ext || "?"} não é convertido aqui. Aceito: ${FORMATOS.join(", ")}. PDF, DOCX e imagens precisam de outro conversor.`);
  }
  return { markdown: md.slice(0, maxChars), formato, truncado: md.length > maxChars };
}
