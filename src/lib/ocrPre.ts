/**
 * Pré-processamento para OCR (puro, testável): cinza → mediana 3×3 (remove pontos de ruído) → limiar de Otsu.
 * E limpeza do texto reconhecido: descarta linhas que são só ruído (marcas isoladas sem nenhuma palavra).
 */
export function paraCinza(rgba: Uint8ClampedArray): Uint8Array {
  const g = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
  return g;
}

export function mediana3(g: Uint8Array, w: number, h: number): Uint8Array {
  const o = new Uint8Array(g.length);
  const v = new Int32Array(9);
  const sw = (i: number, j: number) => {
    if (v[i] > v[j]) {
      const t = v[i];
      v[i] = v[j];
      v[j] = t;
    }
  };
  for (let y = 0; y < h; y++) {
    const y0 = (y > 0 ? y - 1 : 0) * w, y1 = y * w, y2 = (y < h - 1 ? y + 1 : y) * w;
    for (let x = 0; x < w; x++) {
      const x0 = x > 0 ? x - 1 : 0, x2 = x < w - 1 ? x + 1 : x;
      v[0] = g[y0 + x0]; v[1] = g[y0 + x]; v[2] = g[y0 + x2];
      v[3] = g[y1 + x0]; v[4] = g[y1 + x]; v[5] = g[y1 + x2];
      v[6] = g[y2 + x0]; v[7] = g[y2 + x]; v[8] = g[y2 + x2];
      // rede de ordenação para a mediana de 9 (Paeth)
      sw(1, 2); sw(4, 5); sw(7, 8); sw(0, 1); sw(3, 4); sw(6, 7); sw(1, 2); sw(4, 5); sw(7, 8);
      sw(0, 3); sw(5, 8); sw(4, 7); sw(3, 6); sw(1, 4); sw(2, 5); sw(4, 7); sw(4, 2); sw(6, 4); sw(4, 2);
      o[y1 + x] = v[4];
    }
  }
  return o;
}

export function otsu(g: Uint8Array): number {
  const hist = new Array<number>(256).fill(0);
  for (const p of g) hist[p]++;
  let soma = 0;
  for (let i = 0; i < 256; i++) soma += i * hist[i];
  let sB = 0, wB = 0, melhor = 0, limiar = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = g.length - wB;
    if (!wF) break;
    sB += t * hist[t];
    const mB = sB / wB, mF = (soma - sB) / wF;
    const entre = wB * wF * (mB - mF) ** 2;
    if (entre > melhor) {
      melhor = entre;
      limiar = t;
    }
  }
  return limiar;
}

/** RGBA → RGBA em cinza com mediana 3×3 (tira ruído de pontos). Com `soCinza`, só converte para cinza. */
export function limparRuido(rgba: Uint8ClampedArray, w: number, h: number, soCinza = false): Uint8ClampedArray {
  const g = paraCinza(rgba);
  const m = soCinza ? g : mediana3(g, w, h);
  const out = new Uint8ClampedArray(rgba.length);
  for (let j = 0, i = 0; j < m.length; j++, i += 4) {
    out[i] = out[i + 1] = out[i + 2] = m[j];
    out[i + 3] = 255;
  }
  return out;
}

/** RGBA → RGBA preto e branco pelo limiar de Otsu. */
export function binarizar(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const g = paraCinza(rgba);
  const t = otsu(g);
  const out = new Uint8ClampedArray(rgba.length);
  for (let j = 0, i = 0; j < g.length; j++, i += 4) {
    const v = g[j] > t ? 255 : 0;
    out[i] = out[i + 1] = out[i + 2] = v;
    out[i + 3] = 255;
  }
  return out;
}

/** As duas etapas na mesma resolução (usado nos testes e quando não há ampliação). */
export const preprocessar = (rgba: Uint8ClampedArray, w: number, h: number) => binarizar(limparRuido(rgba, w, h));

/** Escala para o texto ficar grande o bastante (Tesseract rende melhor com ~300 dpi). */
export const escalaOcr = (w: number, h: number) => (Math.max(w, h) < 1600 ? Math.min(3, 2400 / Math.max(w, h)) : 1);

/** Remove linhas que são só ruído (sem nenhuma sequência de 2+ letras/dígitos) e caudas de marcas soltas após o fim da frase. */
export function limparSaidaOcr(t: string): string {
  return t
    .split("\n")
    .map((l) => l.replace(/([.!?])(?:\s+[^\p{L}\s]){1,4}\s*$/u, "$1").trimEnd())
    .filter((l) => l === "" || /[\p{L}\p{N}]{2,}/u.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Reconstrói o texto a partir do TSV do Tesseract, descartando ruído pela confiança de cada palavra:
 * palavra com confiança < 30 sai; palavra curta (sem 2+ letras/dígitos) com confiança < 75 sai; linha
 * com até 3 palavras e confiança média < 50 sai. Devolve também a confiança média das palavras mantidas.
 */
export function textoDeTsv(tsv: string): { texto: string; confianca: number } {
  type P = { txt: string; conf: number };
  const linhas = new Map<string, P[]>();
  const ordem: string[] = [];
  const pars = new Map<string, string>();
  for (const l of tsv.split("\n")) {
    const c = l.split("\t");
    if (c.length < 12 || c[0] !== "5") continue;
    const conf = Number(c[10]);
    const txt = c.slice(11).join("\t").trim();
    if (!txt || !Number.isFinite(conf) || conf < 0) continue;
    const chave = `${c[2]}.${c[3]}.${c[4]}`;
    if (!linhas.has(chave)) {
      linhas.set(chave, []);
      ordem.push(chave);
      pars.set(chave, `${c[2]}.${c[3]}`);
    }
    linhas.get(chave)!.push({ txt, conf });
  }
  const saida: string[] = [];
  let soma = 0, n = 0, parAnterior = "";
  for (const k of ordem) {
    const ws = linhas.get(k)!;
    const media = ws.reduce((a, w) => a + w.conf, 0) / ws.length;
    if (ws.length <= 3 && media < 50) continue;
    // marcas soltas ("|", "_", "oo") só ficam com confiança alta; depois do fim da frase, palavra incerta é cauda de ruído
    let ok = ws.filter((w) => w.conf >= 30 && (/[\p{L}\p{N}]{2,}/u.test(w.txt) || (/^[aàáoóeéAÀÁOÓEÉ][,.;:!?]?$/.test(w.txt) && w.conf >= 50) ? true : w.conf >= 90 && /[\p{L}\p{N}]|^[—–-]$/u.test(w.txt)));
    const fim = ok.findLastIndex((w) => /[.!?]["”»)]?$/.test(w.txt) && w.conf >= 60);
    if (fim >= 0 && fim < ok.length - 1 && ok.slice(fim + 1).every((w) => w.conf < 90)) ok = ok.slice(0, fim + 1);
    if (!ok.length) continue;
    for (const w of ok) {
      soma += w.conf;
      n++;
    }
    const p = pars.get(k)!;
    if (saida.length && p !== parAnterior) saida.push("");
    parAnterior = p;
    saida.push(ok.map((w) => w.txt).join(" "));
  }
  return { texto: limparSaidaOcr(saida.join("\n")), confianca: n ? Math.round(soma / n) : 0 };
}
