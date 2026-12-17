/**
 * OCR no navegador (tesseract.js, Apache-2.0), tudo servido pelo próprio site em /ocr: o programa, o núcleo WebAssembly e os modelos
 * de português e inglês. A imagem nunca sai do aparelho. Qualidade depende da imagem (resolução, contraste, texto reto); o resultado
 * traz a confiança média que o próprio Tesseract calcula, para não parecer certeza.
 */
export const OCR_EXT = /\.(png|jpe?g|webp|bmp)$/i;
export const OCR_MAX_BYTES = 12 * 1024 * 1024;

export async function imagemParaTexto(arquivo: Blob, idiomas = "por+eng"): Promise<{ texto: string; confianca: number }> {
  if (arquivo.size === 0 || arquivo.size > OCR_MAX_BYTES) throw new Error("Imagem vazia ou maior que 12 MB.");
  const { createWorker } = await import("tesseract.js");
  const w = await createWorker(idiomas, 1, { workerPath: `${location.origin}/ocr/worker.min.js`, corePath: `${location.origin}/ocr/core`, langPath: `${location.origin}/ocr/lang`, workerBlobURL: false, cacheMethod: "none" });
  try {
    const r = await w.recognize(arquivo);
    return { texto: r.data.text.replace(/[ \t]+\n/g, "\n").trim(), confianca: Math.round(r.data.confidence) };
  } finally {
    await w.terminate();
  }
}

/** Um leitor reutilizável (carrega o programa e os idiomas uma vez) para várias páginas, como as de um PDF escaneado. */
export async function abrirLeitorOcr(idiomas = "por+eng") {
  const { createWorker } = await import("tesseract.js");
  const w = await createWorker(idiomas, 1, { workerPath: `${location.origin}/ocr/worker.min.js`, corePath: `${location.origin}/ocr/core`, langPath: `${location.origin}/ocr/lang`, workerBlobURL: false, cacheMethod: "none" });
  return {
    async ler(fonte: HTMLCanvasElement): Promise<{ texto: string; confianca: number }> {
      const r = await w.recognize(fonte);
      return { texto: r.data.text.replace(/[ \t]+\n/g, "\n").trim(), confianca: Math.round(r.data.confidence) };
    },
    fechar: () => w.terminate(),
  };
}
