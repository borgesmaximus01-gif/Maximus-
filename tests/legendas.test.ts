import { describe, expect, it } from "vitest";
import { LEG_MAX_CUES, cueNoTempo, distribuir, dividirEmLegendas, escreverSrt, formatarTempoSrt, lerSrt, limparCues, limparLegenda, quebrarLinhas } from "@/lib/legendas";
import { AJUSTES_VIDEO_PADRAO, FORMATOS_VIDEO, limparVideo, recorteDaFonte, tamanhoFinal } from "@/lib/video";

describe("legendas SRT", () => {
  it("formata tempos", () => {
    expect(formatarTempoSrt(0)).toBe("00:00:00,000");
    expect(formatarTempoSrt(3661.5)).toBe("01:01:01,500");
    expect(formatarTempoSrt(-3)).toBe("00:00:00,000");
    expect(formatarTempoSrt(NaN)).toBe("00:00:00,000");
  });
  it("lê SRT com CRLF, ponto decimal, BOM, índices faltando e blocos quebrados", () => {
    const srt = "﻿1\r\n00:00:01,000 --> 00:00:02,500\r\nOlá, mundo\r\n\r\nlixo sem tempo\r\n\r\n00:00:03.000 --> 00:00:04.000 align:start\r\n<i>Segunda</i>\r\nlinha\r\n\r\n5\r\n00:00:09,000 --> 00:00:08,000\r\nfim antes do início\r\n";
    expect(lerSrt(srt)).toEqual([
      { ini: 1, fim: 2.5, texto: "Olá, mundo" },
      { ini: 3, fim: 4, texto: "Segunda linha" },
    ]);
  });
  it("ida e volta mantém o conteúdo", () => {
    const cues = [{ ini: 0.5, fim: 2, texto: "Primeira" }, { ini: 2, fim: 3.25, texto: "Segunda" }];
    expect(lerSrt(escreverSrt(cues))).toEqual(cues);
  });
  it("limpa texto: sem etiquetas, sem controle, no máximo 120 caracteres", () => {
    expect(limparLegenda("<b>oi</b>\u0000 ‮tudo")).toBe("oi tudo");
    expect(limparLegenda("a".repeat(500))).toHaveLength(120);
    expect(limparLegenda(5)).toBe("");
    expect(limparCues([{ ini: 5, fim: 5, texto: "zero" }, { ini: 1, fim: 2, texto: "" }, { ini: 0, fim: 1, texto: "ok" }, { ini: NaN, fim: 3, texto: "nan" }])).toEqual([{ ini: 0, fim: 1, texto: "ok" }, { ini: 0, fim: 3, texto: "nan" }]);
  });
  it("limita o número de legendas", () => {
    const muitas = Array.from({ length: 1000 }, (_, i) => ({ ini: i, fim: i + 0.9, texto: `l${i}` }));
    expect(limparCues(muitas)).toHaveLength(LEG_MAX_CUES);
    expect(lerSrt(escreverSrt(muitas.slice(0, 400)).repeat(3))).toHaveLength(LEG_MAX_CUES);
  });
  it("divide texto em legendas curtas sem cortar palavras", () => {
    const l = dividirEmLegendas("Esta é uma frase razoavelmente longa para caber numa linha só. E outra.\nTerceira linha!", 30);
    expect(l.every((x) => x.length <= 30)).toBe(true);
    expect(l.join(" ")).toBe("Esta é uma frase razoavelmente longa para caber numa linha só. E outra. Terceira linha!");
    expect(quebrarLinhas("palavra-enorme-demais curta", 5)).toEqual(["palavra-enorme-demais", "curta"]);
  });
  it("distribuir preenche o trecho sem buracos, proporcional ao tamanho", () => {
    const c = distribuir(["curta", "uma frase bem mais comprida que a primeira", ""], 2, 12);
    expect(c).toHaveLength(2);
    expect(c[0].ini).toBe(2);
    expect(c[1].fim).toBe(12);
    expect(c[0].fim).toBeCloseTo(c[1].ini, 9);
    expect(c[1].fim - c[1].ini).toBeGreaterThan(c[0].fim - c[0].ini);
    expect(distribuir(["a"], 5, 5)).toEqual([]);
    expect(distribuir([], 0, 5)).toEqual([]);
    // muitas linhas num trecho curto: ainda cabe
    const d = distribuir(Array.from({ length: 20 }, (_, i) => `linha ${i}`), 0, 4);
    expect(d[19].fim).toBeCloseTo(4, 9);
    d.forEach((x) => expect(x.fim).toBeGreaterThan(x.ini));
  });
  it("acha a legenda do instante, inclusive com sobreposição", () => {
    const c = [{ ini: 1, fim: 3, texto: "A" }, { ini: 2, fim: 4, texto: "B" }, { ini: 6, fim: 7, texto: "C" }];
    expect(cueNoTempo(c, 0.5)).toBeNull();
    expect(cueNoTempo(c, 1)?.texto).toBe("A");
    expect(cueNoTempo(c, 2.5)?.texto).toBe("B");
    expect(cueNoTempo(c, 4)).toBeNull();
    expect(cueNoTempo(c, 6.5)?.texto).toBe("C");
    expect(cueNoTempo([], 1)).toBeNull();
  });
});

describe("formato, zoom e foco do vídeo", () => {
  const f = (formato: (typeof FORMATOS_VIDEO)[number], zoom = 1, focoX = 0.5, focoY = 0.5) => ({ formato, zoom, focoX, focoY });
  it("original: quadro inteiro", () => {
    expect(recorteDaFonte(1920, 1080, f("original"))).toEqual([0, 0, 1920, 1080]);
  });
  it("9:16 a partir de 16:9: altura inteira, largura estreita, centralizado", () => {
    const [x, y, w, h] = recorteDaFonte(1920, 1080, f("9:16"));
    expect(h).toBe(1080);
    expect(w).toBeCloseTo(607.5, 5);
    expect(y).toBe(0);
    expect(x).toBeCloseTo((1920 - 607.5) / 2, 5);
    expect(recorteDaFonte(1920, 1080, f("9:16", 1, 0))[0]).toBe(0);
    expect(recorteDaFonte(1920, 1080, f("9:16", 1, 1))[0]).toBeCloseTo(1920 - 607.5, 5);
  });
  it("16:9 a partir de vídeo vertical corta a altura", () => {
    const [x, y, w, h] = recorteDaFonte(1080, 1920, f("16:9"));
    expect(w).toBe(1080);
    expect(h).toBeCloseTo(607.5, 5);
    expect(x).toBe(0);
    expect(y).toBeCloseTo((1920 - 607.5) / 2, 5);
  });
  it("zoom reduz a janela e o recorte nunca sai do quadro (para qualquer combinação)", () => {
    for (const [vw, vh] of [[1920, 1080], [1080, 1920], [640, 480], [1000, 1000], [3840, 2160]])
      for (const formato of FORMATOS_VIDEO)
        for (const zoom of [1, 1.5, 2, 3])
          for (const foco of [0, 0.3, 1]) {
            const [x, y, w, h] = recorteDaFonte(vw, vh, f(formato, zoom, foco, 1 - foco));
            expect(x).toBeGreaterThanOrEqual(-1e-9);
            expect(y).toBeGreaterThanOrEqual(-1e-9);
            expect(x + w).toBeLessThanOrEqual(vw + 1e-9);
            expect(y + h).toBeLessThanOrEqual(vh + 1e-9);
            if (formato !== "original") expect(w / h).toBeCloseTo({ "9:16": 9 / 16, "1:1": 1, "4:5": 0.8, "16:9": 16 / 9 }[formato], 6);
          }
    const [, , w1] = recorteDaFonte(1920, 1080, f("original", 1));
    const [, , w2] = recorteDaFonte(1920, 1080, f("original", 2));
    expect(w2).toBe(w1 / 2);
  });
  it("entradas inválidas não produzem NaN", () => {
    expect(recorteDaFonte(0, 0, f("9:16"))).toEqual([0, 0, 0, 0]);
    expect(recorteDaFonte(NaN, 10, f("1:1")).every(Number.isFinite)).toBe(true);
    expect(recorteDaFonte(1920, 1080, f("1:1", 99, 5, -5)).every(Number.isFinite)).toBe(true);
  });
  it("tamanho final: pares, até 1280, com a proporção do formato e sem depender do zoom", () => {
    for (const [vw, vh] of [[1920, 1080], [1080, 1920], [3840, 2160], [641, 479]])
      for (const formato of FORMATOS_VIDEO) {
        const [w, h] = tamanhoFinal(vw, vh, f(formato, 2));
        expect(w % 2).toBe(0);
        expect(h % 2).toBe(0);
        expect(Math.max(w, h)).toBeLessThanOrEqual(1280);
        expect(tamanhoFinal(vw, vh, f(formato, 1))).toEqual([w, h]);
      }
    expect(tamanhoFinal(1920, 1080, f("9:16"))).toEqual([608, 1080]); // sem esticar além do que a fonte tem
  });
  it("limparVideo valida os campos novos", () => {
    const a = limparVideo({ formato: "xx" as never, zoom: 50, focoX: -3, focoY: NaN }, 10);
    expect(a).toMatchObject({ formato: "original", zoom: 3, focoX: 0, focoY: 0.5 });
    expect(AJUSTES_VIDEO_PADRAO(5)).toMatchObject({ formato: "original", zoom: 1, focoX: 0.5, focoY: 0.5 });
    expect(limparVideo({ formato: "9:16", zoom: 1.5 }, 10)).toMatchObject({ formato: "9:16", zoom: 1.5 });
  });
});
