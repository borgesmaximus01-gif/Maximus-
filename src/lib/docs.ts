/**
 * Meus documentos: textos importados pelo próprio usuário (txt, md, pdf), guardados só neste navegador (IndexedDB).
 * Nada sai daqui até o usuário pedir uma pergunta sobre um trecho. Este módulo é puro (validação, divisão e busca).
 */
export const DOC_LIMITS = { textBytes: 2 * 1024 * 1024, pdfBytes: 20 * 1024 * 1024, maxText: 3_000_000, maxPages: 500, maxDocs: 200, passage: 700 } as const;
export const DOC_EXT = /\.(txt|md|markdown|pdf|docx|epub|png|jpe?g|webp|bmp)$/i;

export type Doc = { id: string; nome: string; tipo: "txt" | "md" | "pdf" | "docx" | "epub" | "img"; texto: string; paginas?: number; criado: number };

export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Valida o arquivo ANTES de ler. Devolve a mensagem de erro, ou null se pode seguir. */
export function validarArquivo(nome: string, bytes: number, total: number): string | null {
  if (!DOC_EXT.test(nome)) return "Formato não aceito. Use .txt, .md, .pdf, .docx, .epub ou imagem (.png/.jpg).";
  if (total >= DOC_LIMITS.maxDocs) return `Limite de ${DOC_LIMITS.maxDocs} documentos atingido.`;
  const pdf = /\.(pdf|docx|epub|png|jpe?g|webp|bmp)$/i.test(nome);
  if (bytes === 0) return "O arquivo está vazio.";
  if (bytes > (pdf ? DOC_LIMITS.pdfBytes : DOC_LIMITS.textBytes)) return `Arquivo grande demais (máximo ${pdf ? "20" : "2"} MB).`;
  return null;
}

export const tipoDe = (nome: string): Doc["tipo"] => (/\.pdf$/i.test(nome) ? "pdf" : /\.docx$/i.test(nome) ? "docx" : /\.epub$/i.test(nome) ? "epub" : /\.(png|jpe?g|webp|bmp)$/i.test(nome) ? "img" : /\.(md|markdown)$/i.test(nome) ? "md" : "txt");

/** Tira caracteres de controle e de direção (bidi), preservando quebras de linha e tabs. */
export function limparTexto(t: string): string {
  return t
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, "")
    .slice(0, DOC_LIMITS.maxText);
}

export function nomeSeguro(nome: string): string {
  return limparTexto(nome).replace(/[\\/]/g, "_").replace(/\s+/g, " ").trim().slice(0, 120) || "documento";
}

/** Divide em trechos de ~700 caracteres, quebrando em parágrafo ou frase. */
export function dividir(texto: string, tam: number = DOC_LIMITS.passage): string[] {
  const out: string[] = [];
  for (const par of texto.split(/\n{2,}/)) {
    let p = par.replace(/\s+/g, " ").trim();
    while (p.length > tam) {
      let corte = p.lastIndexOf(". ", tam);
      if (corte < tam * 0.5) corte = p.lastIndexOf(" ", tam);
      if (corte < tam * 0.3) corte = tam;
      out.push(p.slice(0, corte + 1).trim());
      p = p.slice(corte + 1).trim();
    }
    if (p) out.push(p);
  }
  return out;
}

export type Trecho = { docId: string; doc: string; texto: string; score: number; /** "Página 12" / "Capítulo 3", quando o documento tem marcadores (PDF e EPUB novos) */ ref?: string };
const MARCADOR = /^§ (Página|Capítulo) (\d{1,5})\s*/;

/** Busca por termos (sem acento). Pontua por termos distintos presentes e repetições; exige todos os termos longos. */
export function buscarTrechos(docs: Doc[], q: string, max = 8): Trecho[] {
  const termos = [...new Set(norm(q).split(/[^a-z0-9]+/).filter((t) => t.length >= 3))].slice(0, 8);
  if (!termos.length) return [];
  const achados: Trecho[] = [];
  for (const d of docs) {
    let ref: string | undefined;
    for (const bruto of dividir(d.texto)) {
      const mk = MARCADOR.exec(bruto);
      if (mk) ref = `${mk[1]} ${mk[2]}`;
      const p = mk ? bruto.slice(mk[0].length) : bruto;
      if (!p) continue;
      const n = norm(p);
      let score = 0;
      let distintos = 0;
      for (const t of termos) {
        let i = n.indexOf(t);
        if (i < 0) continue;
        distintos++;
        while (i >= 0 && score < 1000) {
          score++;
          i = n.indexOf(t, i + t.length);
        }
      }
      if (distintos === termos.length || (termos.length > 2 && distintos >= termos.length - 1)) achados.push({ docId: d.id, doc: d.nome, texto: p, score: score + distintos * 5, ...(ref ? { ref } : {}) });
    }
  }
  return achados.sort((a, b) => b.score - a.score).slice(0, max);
}

/** Pedaços do trecho para destacar os termos sem usar HTML: o React os renderiza como texto. */
export function partes(texto: string, q: string): { t: string; hit: boolean }[] {
  const termos = [...new Set(norm(q).split(/[^a-z0-9]+/).filter((t) => t.length >= 3))];
  if (!termos.length) return [{ t: texto, hit: false }];
  const n = norm(texto); // NFD remove acentos mas pode mudar o comprimento: só destaca se os tamanhos baterem
  if (n.length !== texto.length) return [{ t: texto, hit: false }];
  const marca = new Array<boolean>(texto.length).fill(false);
  for (const t of termos) for (let i = n.indexOf(t); i >= 0; i = n.indexOf(t, i + t.length)) for (let k = i; k < i + t.length; k++) marca[k] = true;
  const out: { t: string; hit: boolean }[] = [];
  for (let i = 0; i < texto.length; ) {
    let j = i;
    while (j < texto.length && marca[j] === marca[i]) j++;
    out.push({ t: texto.slice(i, j), hit: marca[i] });
    i = j;
  }
  return out;
}

/* ------------------------------------------------------------ IndexedDB (só no navegador) */
const DB = "maximus-library";
const STORE = "docs";
function abrir(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = async <T,>(modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await abrir();
  return new Promise((res, rej) => {
    const r = fn(db.transaction(STORE, modo).objectStore(STORE));
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
};

const DocOk = (d: unknown): d is Doc => {
  if (!d || typeof d !== "object") return false;
  const x = d as Record<string, unknown>;
  return typeof x.id === "string" && /^[a-z0-9-]{6,40}$/.test(x.id) && typeof x.nome === "string" && typeof x.texto === "string" && ["txt", "md", "pdf", "docx", "epub", "img"].includes(x.tipo as string) && typeof x.criado === "number";
};
export const listarDocs = async (): Promise<Doc[]> => {
  const todos = (await tx("readonly", (s) => s.getAll())) as unknown[];
  return todos.filter(DocOk).map((d) => ({ ...d, nome: nomeSeguro(d.nome), texto: limparTexto(d.texto) })).sort((a, b) => b.criado - a.criado);
};
export const salvarDoc = (d: Doc) => tx("readwrite", (s) => s.put(d));
export const apagarDoc = (id: string) => tx("readwrite", (s) => s.delete(id));
export const novoId = () => `d-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/* ------------------------------------------------------------ PDF (pdf.js, servido do próprio site) */
const OCR_MAX_PAGINAS = 20;
export async function pdfParaTexto(data: ArrayBuffer): Promise<{ texto: string; paginas: number }> {
  const base = location.origin;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lib: any = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${base}/vendor/pdf.min.js`);
  lib.GlobalWorkerOptions.workerSrc = `${base}/vendor/pdf.worker.min.js`;
  const task = lib.getDocument({
    data,
    isEvalSupported: false,
    standardFontDataUrl: `${base}/vendor/pdf/standard_fonts/`,
    cMapUrl: `${base}/vendor/pdf/cmaps/`,
    cMapPacked: true,
    disableFontFace: true,
    useSystemFonts: false,
    enableXfa: false,
    disableAutoFetch: true,
  });
  let ocrUsadas = 0;
  let leitor: { ler: (c: HTMLCanvasElement) => Promise<{ texto: string; confianca: number }>; fechar: () => Promise<unknown> } | undefined;
  try {
    const doc = await task.promise;
    const paginas: string[] = [];
    let tam = 0;
    for (let n = 1; n <= Math.min(doc.numPages, DOC_LIMITS.maxPages) && tam < DOC_LIMITS.maxText; n++) {
      const page = await doc.getPage(n);
      const tc = await page.getTextContent();
      let t = "";
      for (const it of tc.items as { str?: string; hasEOL?: boolean }[]) if (typeof it.str === "string") t += it.str + (it.hasEOL ? "\n" : "");
      if (t.trim().length < 15 && ocrUsadas < OCR_MAX_PAGINAS) {
        // Página sem texto (provável digitalização): desenha em canvas e lê por OCR local; limite de páginas para não travar o navegador.
        try {
          const vp = page.getViewport({ scale: 2 });
          const c = document.createElement("canvas");
          c.width = Math.min(3000, Math.ceil(vp.width));
          c.height = Math.min(4000, Math.ceil(vp.height));
          await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
          leitor ??= await (await import("./ocr")).abrirLeitorOcr();
          ocrUsadas++;
          const r = await leitor.ler(c);
          if (r.texto) t = `${r.texto}\n(OCR, confiança ${r.confianca}%)`;
        } catch {
          /* página ilegível: segue sem texto */
        }
      }
      page.cleanup();
      t = t.replace(/[ \t]+\n/g, "\n").replace(/([^.!?:;\n])\n(?=\S)/g, "$1 ").trim();
      if (t) {
        paginas.push(`§ Página ${n}\n${t}`);
        tam += t.length;
      }
    }
    return { texto: limparTexto(paginas.join("\n\n")), paginas: doc.numPages };
  } finally {
    await leitor?.fechar();
    task.destroy();
  }
}
