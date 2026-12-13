/**
 * OCR no navegador (Tesseract, Apache-2.0), servido do próprio site: motor WASM + dados "tessdata_fast" de português
 * e inglês em /vendor/ocr. Nada é enviado para fora; roda em Web Worker. Só no navegador.
 */
export const OCR = { maxPaginas: 30, escala: 2, idiomas: ["por", "eng"], confMin: 35 } as const;

type Progresso = (info: { etapa: string; fracao: number }) => void;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Worker = any;
let pronto: Promise<Worker> | null = null;

async function trabalhador(onp?: Progresso): Promise<Worker> {
  if (!pronto) {
    const base = `${location.origin}/vendor/ocr`;
    pronto = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const M: any = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${base}/tesseract.esm.min.js`);
      const T = M.createWorker ? M : M.default;
      return T.createWorker([...OCR.idiomas], 1, {
        workerPath: `${base}/worker.min.js`,
        corePath: `${base}/${typeof WebAssembly === "object" && (await simd()) ? "tesseract-core-simd-lstm.wasm.js" : "tesseract-core-lstm.wasm.js"}`,
        langPath: base,
        workerBlobURL: false,
        gzip: true,
        logger: (m: { status: string; progress: number }) => onpRef?.({ etapa: m.status, fracao: m.progress }),
      });
    })().catch((e) => {
      pronto = null;
      throw e;
    });
  }
  onpRef = onp;
  return pronto;
}
let onpRef: Progresso | undefined;

/** Detecta SIMD de WebAssembly (módulo mínimo com i8x16.splat). */
async function simd(): Promise<boolean> {
  try {
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch {
    return false;
  }
}

/** Texto de baixa confiança vira lixo: descarta palavras com confiança abaixo do mínimo e informa a média. */
export function filtrarPorConfianca(palavras: { text: string; confidence: number }[], min: number = OCR.confMin): { texto: string; confianca: number } {
  const ok = palavras.filter((w) => w.confidence >= min && w.text.trim());
  const media = palavras.length ? palavras.reduce((a, w) => a + w.confidence, 0) / palavras.length : 0;
  return { texto: ok.map((w) => w.text).join(" "), confianca: Math.round(media) };
}

export async function ocrImagem(fonte: Blob | HTMLCanvasElement, onp?: Progresso): Promise<{ texto: string; confianca: number }> {
  const w = await trabalhador(onp);
  const r = await w.recognize(fonte);
  return { texto: String(r.data.text ?? "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(), confianca: Math.round(Number(r.data.confidence ?? 0)) };
}

/** OCR de PDF escaneado: renderiza cada página (pdf.js do próprio site) e reconhece. Devolve seções por página. */
export async function ocrPdf(data: ArrayBuffer, onp?: Progresso): Promise<{ texto: string; paginas: number; lidas: number; secoes: { rotulo: string; inicio: number }[]; confianca: number }> {
  const base = location.origin;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lib: any = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${base}/vendor/pdf.min.js`);
  lib.GlobalWorkerOptions.workerSrc = `${base}/vendor/pdf.worker.min.js`;
  const task = lib.getDocument({ data, isEvalSupported: false, standardFontDataUrl: `${base}/vendor/pdf/standard_fonts/`, cMapUrl: `${base}/vendor/pdf/cmaps/`, cMapPacked: true, disableFontFace: true, useSystemFonts: false, enableXfa: false });
  try {
    const doc = await task.promise;
    const total = Math.min(doc.numPages, OCR.maxPaginas);
    const secoes: { rotulo: string; inicio: number }[] = [];
    const partes: string[] = [];
    let tam = 0;
    let soma = 0;
    for (let n = 1; n <= total; n++) {
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: OCR.escala });
      const c = document.createElement("canvas");
      c.width = Math.ceil(vp.width);
      c.height = Math.ceil(vp.height);
      await page.render({ canvasContext: c.getContext("2d"), viewport: vp, canvas: c }).promise;
      page.cleanup();
      const r = await ocrImagem(c, (i) => onp?.({ etapa: `página ${n}/${total}: ${i.etapa}`, fracao: (n - 1 + i.fracao) / total }));
      c.width = c.height = 0;
      soma += r.confianca;
      if (r.texto.length >= 5) {
        secoes.push({ rotulo: `p. ${n}`, inicio: tam });
        partes.push(r.texto);
        tam += r.texto.length + 2;
      }
    }
    return { texto: partes.join("\n\n"), paginas: doc.numPages, lidas: total, secoes, confianca: Math.round(soma / Math.max(1, total)) };
  } finally {
    task.destroy();
  }
}

export async function encerrarOcr() {
  const p = pronto;
  pronto = null;
  if (p) await (await p).terminate().catch(() => {});
}
