import { describe, expect, it } from "vitest";
import { escalaOcr, limparSaidaOcr, mediana3, otsu, preprocessar, textoDeTsv } from "@/lib/ocrPre";

describe("pré-processamento de OCR", () => {
  it("mediana remove ponto isolado e preserva traço", () => {
    const w = 5, h = 5;
    const g = new Uint8Array(w * h).fill(255);
    g[2 * w + 2] = 0; // ruído isolado
    expect(mediana3(g, w, h)[2 * w + 2]).toBe(255);
    const t = new Uint8Array(w * h).fill(255);
    for (let x = 0; x < w; x++) t[2 * w + x] = t[3 * w + x] = 0; // traço de 2px
    expect(mediana3(t, w, h)[2 * w + 2]).toBe(0);
  });
  it("Otsu separa fundo e tinta", () => {
    const g = new Uint8Array([...Array(50).fill(240), ...Array(50).fill(30)]);
    const t = otsu(g);
    expect(t).toBeGreaterThanOrEqual(30);
    expect(t).toBeLessThan(240);
    const rgba = new Uint8ClampedArray([240, 240, 240, 255, 20, 20, 20, 255, 235, 235, 235, 255, 25, 25, 25, 255]);
    expect(Array.from(preprocessar(rgba, 2, 2)).filter((_, i) => i % 4 === 0)).toEqual([255, 0, 255, 0]);
  });
  it("amplia imagens pequenas e não as grandes", () => {
    expect(escalaOcr(800, 300)).toBe(3);
    expect(escalaOcr(1200, 400)).toBe(2);
    expect(escalaOcr(3000, 2000)).toBe(1);
  });
  it("TSV: descarta ruído de baixa confiança e mantém o texto bom", () => {
    const L = (b: number, p: number, l: number, conf: number, t: string) => `5\t1\t${b}\t${p}\t${l}\t1\t0\t0\t1\t1\t${conf}\t${t}`;
    const tsv = [
      "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
      L(1, 1, 1, 20, "E"), L(1, 1, 1, 92, "Santo"), L(1, 1, 1, 95, "Agostinho"), L(1, 1, 1, 40, "|"), L(1, 1, 1, 90, "escreveu."),
      L(2, 1, 1, 25, "co"), L(2, 1, 1, 30, "Po"), L(2, 1, 1, 22, "ma"),
      L(3, 1, 1, 96, "Fim"), L(3, 1, 1, 88, "do"), L(3, 1, 1, 91, "texto."), L(3, 1, 1, 60, "RE"), L(3, 1, 1, 55, "eae"),
      L(4, 1, 1, 80, "_"), L(4, 1, 1, 93, "Linha"), L(4, 1, 1, 85, "|"), L(4, 1, 1, 70, "e"), L(4, 1, 1, 94, "certa"),
    ].join("\n");
    const r = textoDeTsv(tsv);
    expect(r.texto).toBe("Santo Agostinho escreveu.\n\nFim do texto.\n\nLinha e certa");
    expect(r.confianca).toBeGreaterThan(85);
  });
  it("limpa linhas só de ruído e caudas soltas", () => {
    expect(limparSaidaOcr("Texto bom.  * . -\n| - .\nOutra linha")).toBe("Texto bom.\nOutra linha");
  });
});
