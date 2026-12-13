/**
 * Leitura segura de DOCX, EPUB e ZIP no navegador, sem dependências: ZIP lido à mão, inflado com DecompressionStream
 * ("deflate-raw"). Defesas: limite de entradas, de bytes inflados e de razão de compressão (zip bomb), nomes só
 * como rótulo (nunca viram caminho), nenhuma execução de conteúdo. Puro: roda no navegador e no Node (testes).
 */
export const ZIP_LIMITES = { entradas: 500, porEntrada: 25 * 1024 * 1024, total: 120 * 1024 * 1024, razao: 200 } as const;

export type EntradaZip = { nome: string; tamanho: number; compactado: number; metodo: number; pos: number; cifrado: boolean };
export type Secao = { rotulo: string; inicio: number };

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const utf8 = new TextDecoder("utf-8", { fatal: false });

/** Lê o diretório central. Lança Error com mensagem em português se o arquivo não for um ZIP válido ou passar dos limites. */
export function listarZip(b: Uint8Array): EntradaZip[] {
  const min = Math.max(0, b.length - 65557);
  let eocd = -1;
  for (let i = b.length - 22; i >= min; i--) if (u32(b, i) === 0x06054b50) {
    eocd = i;
    break;
  }
  if (eocd < 0) throw new Error("Não é um arquivo ZIP válido.");
  const n = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  if (n > ZIP_LIMITES.entradas) throw new Error(`ZIP com entradas demais (máximo ${ZIP_LIMITES.entradas}).`);
  const out: EntradaZip[] = [];
  let total = 0;
  for (let k = 0; k < n; k++) {
    if (p + 46 > b.length || u32(b, p) !== 0x02014b50) throw new Error("Diretório do ZIP corrompido.");
    const flags = u16(b, p + 8);
    const metodo = u16(b, p + 10);
    const compactado = u32(b, p + 20);
    const tamanho = u32(b, p + 24);
    const ln = u16(b, p + 28);
    const le = u16(b, p + 30);
    const lc = u16(b, p + 32);
    const pos = u32(b, p + 42);
    const nome = utf8.decode(b.subarray(p + 46, p + 46 + ln));
    if (tamanho > ZIP_LIMITES.porEntrada) throw new Error(`Entrada grande demais no ZIP (máximo ${ZIP_LIMITES.porEntrada / 1024 / 1024} MB).`);
    total += tamanho;
    if (total > ZIP_LIMITES.total) throw new Error("ZIP expande além do limite permitido.");
    if (compactado > 0 && tamanho / compactado > ZIP_LIMITES.razao) throw new Error("ZIP com razão de compressão suspeita (possível bomba de compressão).");
    out.push({ nome, tamanho, compactado, metodo, pos, cifrado: (flags & 1) === 1 });
    p += 46 + ln + le + lc;
  }
  return out;
}

async function inflar(dados: Uint8Array, esperado: number): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const w = ds.writable.getWriter();
  void w.write(dados as unknown as BufferSource).then(() => w.close()).catch(() => {});
  const r = ds.readable.getReader();
  const partes: Uint8Array[] = [];
  let lido = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    lido += value.length;
    if (lido > Math.min(esperado + 1024, ZIP_LIMITES.porEntrada)) {
      void r.cancel().catch(() => {});
      throw new Error("Entrada do ZIP maior do que declarada.");
    }
    partes.push(value);
  }
  const out = new Uint8Array(lido);
  let o = 0;
  for (const x of partes) {
    out.set(x, o);
    o += x.length;
  }
  return out;
}

/** Extrai o conteúdo de uma entrada (armazenada ou deflate). Entradas cifradas são recusadas. */
export async function lerEntrada(b: Uint8Array, e: EntradaZip): Promise<Uint8Array> {
  if (e.cifrado) throw new Error("ZIP protegido por senha não é suportado.");
  if (e.pos + 30 > b.length || u32(b, e.pos) !== 0x04034b50) throw new Error("Cabeçalho do ZIP corrompido.");
  const ini = e.pos + 30 + u16(b, e.pos + 26) + u16(b, e.pos + 28);
  const bruto = b.subarray(ini, ini + e.compactado);
  if (bruto.length !== e.compactado) throw new Error("ZIP truncado.");
  if (e.metodo === 0) return bruto;
  if (e.metodo === 8) return inflar(bruto, e.tamanho);
  throw new Error("Método de compressão do ZIP não suportado.");
}

/* ------------------------------------------------------------------ XML mínimo (regex; nunca interpreta entidades externas) */
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decodificarEntidades = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, g: string) => {
    if (g[0] === "#") {
      const c = g[1].toLowerCase() === "x" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      return Number.isFinite(c) && c > 31 && c < 0x110000 ? String.fromCodePoint(c) : "";
    }
    return ENT[g.toLowerCase()] ?? m;
  });

/** word/document.xml → parágrafos. Mantém títulos (Heading), tabs e quebras; ignora o resto do markup. */
export function docxXmlParaTexto(xml: string): string {
  const paras = xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [];
  const out: string[] = [];
  for (const p of paras) {
    const estilo = /<w:pStyle w:val="([^"]+)"/.exec(p)?.[1] ?? "";
    const nivel = /^(?:Heading|Titulo|Título|Ttulo)\s?(\d)$/i.exec(estilo)?.[1];
    let t = "";
    for (const m of p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:(?:br|cr)\s*\/>/g)) t += m[1] !== undefined ? decodificarEntidades(m[1]) : m[0].startsWith("<w:tab") ? "\t" : "\n";
    t = t.trim();
    if (t) out.push(nivel ? `${"#".repeat(Math.min(6, Number(nivel)))} ${t}` : t);
  }
  return out.join("\n\n");
}

/** XHTML de capítulo → texto corrido com parágrafos. Remove script/style e todo o markup. */
export function htmlParaTexto(html: string): string {
  const limpo = html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section|article)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodificarEntidades(limpo)
    .replace(/[ \t ]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const basename = (n: string) => n.split("/").pop() ?? n;
const normZip = (n: string) => n.replace(/\\/g, "/").replace(/^\/+/, "");
const semTraversal = (n: string) => !normZip(n).split("/").includes("..");

export type Extraido = { texto: string; secoes: Secao[]; avisos: string[] };

export async function docxParaTexto(b: Uint8Array): Promise<Extraido> {
  const ents = listarZip(b);
  const doc = ents.find((e) => normZip(e.nome) === "word/document.xml");
  if (!doc) throw new Error("Não é um DOCX (word/document.xml ausente).");
  const texto = docxXmlParaTexto(utf8.decode(await lerEntrada(b, doc)));
  const avisos: string[] = [];
  if (ents.some((e) => /^word\/media\//i.test(e.nome))) avisos.push("imagens do DOCX não foram lidas (só o texto)");
  return { texto, secoes: [], avisos };
}

/** EPUB: segue container.xml → OPF (manifest + spine) na ordem de leitura; cada capítulo vira uma seção citável. */
export async function epubParaTexto(b: Uint8Array): Promise<Extraido> {
  const ents = listarZip(b);
  const por = new Map(ents.map((e) => [normZip(e.nome), e]));
  const cont = por.get("META-INF/container.xml");
  if (!cont) throw new Error("Não é um EPUB (container.xml ausente).");
  const opfCam = /full-path="([^"]+)"/.exec(utf8.decode(await lerEntrada(b, cont)))?.[1];
  if (!opfCam || !semTraversal(opfCam)) throw new Error("EPUB com pacote inválido.");
  const opfEnt = por.get(normZip(opfCam));
  if (!opfEnt) throw new Error("Pacote OPF do EPUB não encontrado.");
  const opf = utf8.decode(await lerEntrada(b, opfEnt));
  const dir = normZip(opfCam).includes("/") ? normZip(opfCam).replace(/\/[^/]*$/, "/") : "";
  const manifest = new Map<string, string>();
  for (const m of opf.matchAll(/<item\b[^>]*>/g)) {
    const id = /\bid="([^"]+)"/.exec(m[0])?.[1];
    const href = /\bhref="([^"]+)"/.exec(m[0])?.[1];
    if (id && href) manifest.set(id, href);
  }
  const ordem = [...opf.matchAll(/<itemref\b[^>]*\bidref="([^"]+)"/g)].map((m) => manifest.get(m[1])).filter((x): x is string => !!x);
  if (!ordem.length) throw new Error("EPUB sem capítulos na ordem de leitura.");
  const secoes: Secao[] = [];
  const partes: string[] = [];
  let tam = 0;
  let n = 0;
  const avisos: string[] = [];
  for (const href of ordem) {
    const cam = normZip(dir + decodeURIComponent(href.split("#")[0]));
    if (!semTraversal(cam)) continue;
    const e = por.get(cam);
    if (!e || !/\.(x?html?)$/i.test(cam)) continue;
    const html = utf8.decode(await lerEntrada(b, e));
    const t = htmlParaTexto(html);
    if (t.length < 10) continue;
    n++;
    const titulo = htmlParaTexto(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(html)?.[1] ?? "").slice(0, 60);
    secoes.push({ rotulo: titulo ? `cap. ${n} — ${titulo}` : `cap. ${n}`, inicio: tam });
    partes.push(t);
    tam += t.length + 2;
    if (tam > 3_000_000) {
      avisos.push("livro cortado no limite de 3 milhões de caracteres");
      break;
    }
  }
  return { texto: partes.join("\n\n"), secoes, avisos };
}

export type ArquivoZip = { nome: string; dados: Uint8Array };
const ACEITOS_ZIP = /\.(txt|md|markdown|pdf|docx|epub|png|jpe?g|webp)$/i;

/** Arquivos aceitos dentro de um ZIP. O nome vira só rótulo (basename), nunca caminho de gravação. */
export async function arquivosDoZip(b: Uint8Array, max = 40): Promise<{ arquivos: ArquivoZip[]; ignorados: number }> {
  const ents = listarZip(b);
  const arquivos: ArquivoZip[] = [];
  let ignorados = 0;
  for (const e of ents) {
    const nome = normZip(e.nome);
    if (nome.endsWith("/") || !semTraversal(nome) || basename(nome).startsWith(".") || nome.startsWith("__MACOSX/") || !ACEITOS_ZIP.test(nome) || e.cifrado || arquivos.length >= max) {
      if (!nome.endsWith("/")) ignorados++;
      continue;
    }
    arquivos.push({ nome: basename(nome), dados: await lerEntrada(b, e) });
  }
  return { arquivos, ignorados };
}

/** Rótulo da seção (página, capítulo) em que a posição `pos` do texto está. */
export function secaoDe(secoes: Secao[] | undefined, pos: number): string | undefined {
  if (!secoes?.length) return undefined;
  let r: string | undefined;
  for (const s of secoes) {
    if (s.inicio <= pos) r = s.rotulo;
    else break;
  }
  return r;
}
