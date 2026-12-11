import { criarZip } from "./zip";
import { contarPalavras, escaparHtml, mdParaHtml, slug } from "./texto";

/** E-book: estrutura de capítulos, estimativas e exportação em Markdown, HTML e EPUB 3. */

export type Capitulo = { titulo: string; resumo: string; texto: string };
export type Ebook = { titulo: string; subtitulo: string; autor: string; tema: string; publico: string; promessa: string; capitulos: Capitulo[] };

export const CAP_MAX = 20;
export const CAP_TEXTO_MAX = 30_000;

type Modelo = (t: string, p: string) => { titulo: string; resumo: string };
const MEIO: Modelo[] = [
  (t) => ({ titulo: `O mapa: de onde você parte e aonde quer chegar`, resumo: `Defina o ponto de partida e um resultado concreto em ${t}.` }),
  (t) => ({ titulo: `Os erros que mais atrasam quem começa em ${t}`, resumo: "Os tropeços mais comuns e como evitá-los desde o primeiro dia." }),
  (t) => ({ titulo: `Fundamentos: o mínimo que você precisa dominar em ${t}`, resumo: "Só o essencial, na ordem em que faz diferença." }),
  (t) => ({ titulo: `O método em passos`, resumo: `Um caminho repetível para avançar em ${t}.` }),
  (t) => ({ titulo: `Colocando em prática: seu primeiro plano de 7 dias`, resumo: `Um plano pequeno, com tarefas diárias, para começar ${t} de verdade.` }),
  (t) => ({ titulo: `Como manter o ritmo e medir o progresso`, resumo: `Hábitos, registro e ajustes para continuar em ${t} sem se esgotar.` }),
  () => ({ titulo: "Exemplos e casos", resumo: "Situações reais (seus ou de quem você acompanhou) e o que dá para aprender com elas." }),
  (t) => ({ titulo: "Dúvidas frequentes e obstáculos", resumo: `Respostas curtas para as perguntas que mais aparecem em ${t}.` }),
];

/** Capítulos de partida: introdução, os do meio (seus próprios títulos entram primeiro) e conclusão com plano de ação. */
export function estruturaEbook(e: { tema: string; publico: string; capitulos: number; titulos?: string[] }): Capitulo[] {
  const t = e.tema.trim() || "o tema";
  const p = e.publico.trim() || "o leitor";
  const nMeio = Math.min(CAP_MAX - 2, Math.max(1, Math.round(e.capitulos) - 2));
  const meus = (e.titulos ?? []).map((x) => x.trim()).filter(Boolean);
  const meio: Capitulo[] = [];
  for (let i = 0; i < nMeio; i++) {
    if (meus[i]) meio.push({ titulo: meus[i], resumo: "", texto: "" });
    else {
      const m = MEIO[(i - meus.length) % MEIO.length](t, p);
      meio.push({ ...m, texto: "" });
    }
  }
  const lista: Capitulo[] = [
    { titulo: `Introdução: por que ${t} importa para ${p}`, resumo: "Quem é você, qual problema o livro resolve e como usá-lo.", texto: "" },
    ...meio,
    { titulo: "Conclusão e plano de ação", resumo: "O que fazer amanhã, em 3 passos, e onde continuar.", texto: "" },
  ];
  return lista.map((c) => ({ ...c, texto: esqueleto(c, t) }));
}

/** Roteiro de escrita de um capítulo: o que cobrir, em ordem. Substitua cada item pelo seu texto. */
export function esqueleto(c: Pick<Capitulo, "titulo" | "resumo">, tema: string): string {
  return [
    `> Objetivo: ${c.resumo || `Deixar claro este ponto sobre ${tema}.`}`,
    "",
    "## Abertura",
    "Uma situação ou pergunta que o leitor reconhece (2 a 4 linhas).",
    "",
    "## O que você precisa saber",
    "- Ponto 1, com um exemplo.",
    "- Ponto 2, com um exemplo.",
    "- Ponto 3, com um exemplo.",
    "",
    "## Na prática",
    "Os passos, na ordem, do jeito que a pessoa faria hoje.",
    "",
    "## Exercício",
    "Uma tarefa de 10 a 20 minutos, com o resultado esperado.",
    "",
    "## Em resumo",
    "Três linhas com o que ficou.",
  ].join("\n");
}

export function estatisticas(e: Ebook) {
  const palavras = e.capitulos.reduce((s, c) => s + contarPalavras(c.texto), 0);
  return { palavras, paginas: Math.max(1, Math.round(palavras / 250)), minutosDeLeitura: Math.max(1, Math.round(palavras / 200)) };
}

/** Capítulos que ainda estão só com o roteiro de escrita (o texto não foi trocado). */
export function pendentes(e: Ebook): number {
  return e.capitulos.filter((c) => c.texto.trim() === esqueleto(c, e.tema).trim() || !c.texto.trim()).length;
}

export function ebookParaMarkdown(e: Ebook): string {
  const cab = [`# ${e.titulo}`, e.subtitulo ? `*${e.subtitulo}*` : "", e.autor ? `Por ${e.autor}` : ""].filter(Boolean);
  const sumario = e.capitulos.map((c, i) => `${i + 1}. ${c.titulo}`);
  const corpo = e.capitulos.map((c, i) => `# ${i + 1}. ${c.titulo}\n\n${c.texto.replace(/^#{1,2}\s/gm, "### ")}`);
  return [...cab, "", "## Sumário", ...sumario, "", ...corpo].join("\n\n");
}

const CSS = `body{font-family:Georgia,'Times New Roman',serif;line-height:1.65;max-width:42rem;margin:2rem auto;padding:0 1rem;color:#1a1a1a}h1,h2,h3{font-family:Helvetica,Arial,sans-serif;line-height:1.25}h1{font-size:1.9rem;margin-top:2.6rem}h2{font-size:1.25rem;margin-top:1.8rem}blockquote{border-left:3px solid #b8924a;margin:1rem 0;padding:.1rem 1rem;color:#555;background:#faf6ec}p.sub{font-style:italic;color:#555}@media print{h1{page-break-before:always}}`;

export function ebookParaHtml(e: Ebook): string {
  const cap = e.capitulos
    .map((c, i) => `<section id="c${i + 1}"><h1>${i + 1}. ${escaparHtml(c.titulo)}</h1>\n${mdParaHtml(c.texto, 1)}</section>`)
    .join("\n");
  const indice = e.capitulos.map((c, i) => `<li><a href="#c${i + 1}">${escaparHtml(c.titulo)}</a></li>`).join("");
  return `<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaparHtml(e.titulo)}</title><style>${CSS}</style></head><body>\n<header><h1 style="page-break-before:avoid">${escaparHtml(e.titulo)}</h1>${e.subtitulo ? `<p class="sub">${escaparHtml(e.subtitulo)}</p>` : ""}${e.autor ? `<p>Por ${escaparHtml(e.autor)}</p>` : ""}</header>\n<nav><h2>Sumário</h2><ol>${indice}</ol></nav>\n${cap}\n</body></html>`;
}

/** EPUB 3 válido: mimetype primeiro e sem compressão, container, pacote, navegação e um XHTML por capítulo. */
export function ebookParaEpub(e: Ebook, opc: { id: string; data: string }): Uint8Array {
  const enc = new TextEncoder();
  const f = (nome: string, txt: string) => ({ nome, dados: enc.encode(txt) });
  const xml = '<?xml version="1.0" encoding="UTF-8"?>';
  const pagina = (titulo: string, corpo: string) =>
    `${xml}\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="pt-BR" xml:lang="pt-BR"><head><meta charset="utf-8"/><title>${escaparHtml(titulo)}</title><link rel="stylesheet" type="text/css" href="estilo.css"/></head><body>\n${corpo}\n</body></html>`;
  const caps = e.capitulos.map((c, i) => ({ arq: `cap${i + 1}.xhtml`, id: `cap${i + 1}`, titulo: `${i + 1}. ${c.titulo}`, corpo: `<h1>${escaparHtml(`${i + 1}. ${c.titulo}`)}</h1>\n${mdParaHtml(c.texto, 1)}` }));
  const capa = pagina(e.titulo, `<h1>${escaparHtml(e.titulo)}</h1>${e.subtitulo ? `<p><em>${escaparHtml(e.subtitulo)}</em></p>` : ""}${e.autor ? `<p>${escaparHtml(e.autor)}</p>` : ""}`);
  const nav = pagina("Sumário", `<nav epub:type="toc" id="toc"><h1>Sumário</h1><ol>${caps.map((c) => `<li><a href="${c.arq}">${escaparHtml(c.titulo)}</a></li>`).join("")}</ol></nav>`);
  const opf = `${xml}\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="pt-BR"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">${escaparHtml(opc.id)}</dc:identifier><dc:title>${escaparHtml(e.titulo)}</dc:title><dc:language>pt-BR</dc:language>${e.autor ? `<dc:creator>${escaparHtml(e.autor)}</dc:creator>` : ""}<meta property="dcterms:modified">${escaparHtml(opc.data)}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="estilo.css" media-type="text/css"/><item id="capa" href="capa.xhtml" media-type="application/xhtml+xml"/>${caps.map((c) => `<item id="${c.id}" href="${c.arq}" media-type="application/xhtml+xml"/>`).join("")}</manifest><spine><itemref idref="capa"/>${caps.map((c) => `<itemref idref="${c.id}"/>`).join("")}</spine></package>`;
  return criarZip([
    f("mimetype", "application/epub+zip"),
    f("META-INF/container.xml", `${xml}\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`),
    f("OEBPS/content.opf", opf),
    f("OEBPS/nav.xhtml", nav),
    f("OEBPS/capa.xhtml", capa),
    f("OEBPS/estilo.css", CSS.replace("max-width:42rem;margin:2rem auto;", "margin:5%;")),
    ...caps.map((c) => f(`OEBPS/${c.arq}`, pagina(c.titulo, c.corpo))),
  ]);
}

export const nomeDoArquivo = (e: Pick<Ebook, "titulo">, ext: string) => `${slug(e.titulo)}.${ext}`;

/** Desenha a capa (1600 x 2400) num canvas 2D. Só texto e formas; as cores seguem o tema do MAXIMUS. */
export function desenharCapa(g: CanvasRenderingContext2D, e: Pick<Ebook, "titulo" | "subtitulo" | "autor">, w = 1600, h = 2400) {
  const fundo = g.createLinearGradient(0, 0, 0, h);
  fundo.addColorStop(0, "#0b0b0d");
  fundo.addColorStop(1, "#1a1408");
  g.fillStyle = fundo;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "#c9a24a";
  g.lineWidth = 6;
  g.strokeRect(70, 70, w - 140, h - 140);
  g.lineWidth = 2;
  g.strokeRect(100, 100, w - 200, h - 200);
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const quebra = (txt: string, px: number, fonte: string, larg: number) => {
    g.font = `${fonte.replace("{px}", String(px))}`;
    const linhas: string[] = [];
    let atual = "";
    for (const p of txt.split(" ")) {
      const teste = atual ? `${atual} ${p}` : p;
      if (g.measureText(teste).width > larg && atual) {
        linhas.push(atual);
        atual = p;
      } else atual = teste;
    }
    if (atual) linhas.push(atual);
    return linhas;
  };
  let px = 150;
  let linhas = quebra(e.titulo.toUpperCase(), px, '700 {px}px Georgia, "Times New Roman", serif', w - 360);
  while (linhas.length > 6 && px > 70) {
    px -= 10;
    linhas = quebra(e.titulo.toUpperCase(), px, '700 {px}px Georgia, "Times New Roman", serif', w - 360);
  }
  let y = h * 0.34;
  g.fillStyle = "#f1e6c8";
  for (const l of linhas) {
    g.fillText(l, w / 2, y, w - 300);
    y += px * 1.18;
  }
  g.fillStyle = "#c9a24a";
  g.fillRect(w / 2 - 160, y + 20, 320, 5);
  if (e.subtitulo) {
    const sub = quebra(e.subtitulo, 62, 'italic 400 {px}px Georgia, "Times New Roman", serif', w - 400);
    g.fillStyle = "#d8cfb6";
    let ys = y + 120;
    for (const l of sub.slice(0, 4)) {
      g.fillText(l, w / 2, ys, w - 300);
      ys += 80;
    }
  }
  if (e.autor) {
    g.font = '600 64px Georgia, "Times New Roman", serif';
    g.fillStyle = "#c9a24a";
    g.fillText(e.autor.toUpperCase(), w / 2, h - 230, w - 300);
  }
}
