import { describe, expect, it } from "vitest";
import { AJUSTES_AUDIO_PADRAO, codificarWav, fmtTempo, limparAudio, pico, picos } from "@/lib/audio";
import { escolherMime, filtroCss, limparTitulo, limparVideo, opacidadeFade, tamanhoExport, tipoDeVideo, AJUSTES_VIDEO_PADRAO } from "@/lib/video";

describe("áudio: limites", () => {
  it("corrige valores absurdos, NaN e tipos errados", () => {
    const a = limparAudio({ ini: -5, fim: 9999, ganho: 99, fadeIn: 500, fadeOut: NaN, velocidade: 0, filtro: "x" as never, reverso: "sim" as never }, 10);
    expect(a.ini).toBe(0);
    expect(a.fim).toBe(10);
    expect(a.ganho).toBe(3);
    expect(a.fadeIn).toBe(5); // no máximo metade do trecho
    expect(a.fadeOut).toBe(0);
    expect(a.velocidade).toBe(0.5);
    expect(a.filtro).toBe("nenhum");
    expect(a.reverso).toBe(false);
  });
  it("início nunca passa do fim", () => {
    const a = limparAudio({ ini: 8, fim: 2 }, 10);
    expect(a.fim).toBeGreaterThan(a.ini);
    expect(limparAudio({}, 0).fim).toBe(0);
    expect(AJUSTES_AUDIO_PADRAO(3)).toMatchObject({ ini: 0, fim: 3, ganho: 1 });
  });
});

describe("áudio: forma de onda e WAV", () => {
  it("picos pega o maior valor absoluto de cada fatia", () => {
    const p = picos(new Float32Array([0.1, -0.9, 0.2, 0.3, -0.4, 0.05, 0, 0]), 4);
    expect(Array.from(p).map((x) => +x.toFixed(2))).toEqual([0.9, 0.3, 0.4, 0]);
    expect(picos(new Float32Array(0), 5)).toHaveLength(5);
    expect(pico([new Float32Array([0.2, -0.7]), new Float32Array([0.5])])).toBeCloseTo(0.7);
  });
  it("WAV tem cabeçalho correto, tamanho certo e corta o que estoura", () => {
    const wav = codificarWav([new Float32Array([0, 1, -1, 2, -2, 0.5])], 8000);
    const dv = new DataView(wav.buffer);
    const txt = (o: number, n: number) => String.fromCharCode(...wav.slice(o, o + n));
    expect(txt(0, 4)).toBe("RIFF");
    expect(txt(8, 4)).toBe("WAVE");
    expect(txt(36, 4)).toBe("data");
    expect(wav.length).toBe(44 + 6 * 2);
    expect(dv.getUint32(4, true)).toBe(wav.length - 8);
    expect(dv.getUint32(24, true)).toBe(8000);
    expect(dv.getInt16(44 + 2, true)).toBe(32767); // 1
    expect(dv.getInt16(44 + 4, true)).toBe(-32768); // -1
    expect(dv.getInt16(44 + 6, true)).toBe(32767); // 2 cortado
    expect(dv.getInt16(44 + 8, true)).toBe(-32768); // -2 cortado
  });
  it("estéreo entrelaça os canais", () => {
    const wav = codificarWav([new Float32Array([0.5, 0.25]), new Float32Array([-0.5, -0.25])], 44100);
    const dv = new DataView(wav.buffer);
    expect(dv.getUint16(22, true)).toBe(2);
    expect(dv.getInt16(44, true)).toBeGreaterThan(0);
    expect(dv.getInt16(46, true)).toBeLessThan(0);
  });
  it("fmtTempo", () => {
    expect(fmtTempo(83.44)).toBe("1:23,4");
    expect(fmtTempo(5)).toBe("0:05,0");
    expect(fmtTempo(NaN)).toBe("0:00,0");
  });
});

describe("vídeo: limites e filtros", () => {
  it("limpa ajustes e título (sem quebras, sem controle/bidi, no máximo 80)", () => {
    const a = limparVideo({ ini: 3, fim: 1, velocidade: 9, brilho: 0, saturacao: 5, volume: 2, filtro: "<img>" as never, posTitulo: "x" as never, titulo: "Olá\n‮Mundo\u0000" + "a".repeat(200) }, 20);
    expect(a.fim).toBeGreaterThan(a.ini);
    expect(a.velocidade).toBe(2);
    expect(a.brilho).toBe(0.5);
    expect(a.saturacao).toBe(2);
    expect(a.volume).toBe(1);
    expect(a.filtro).toBe("nenhum");
    expect(a.posTitulo).toBe("base");
    expect(a.titulo.length).toBeLessThanOrEqual(80);
    expect(a.titulo).not.toMatch(/[\n‮\u0000]/);
    expect(limparTitulo(42)).toBe("");
  });
  it("filtroCss é montado só com números e funções fixas", () => {
    const base = limparVideo({ ...AJUSTES_VIDEO_PADRAO(10), filtro: "pb", brilho: 1.2 }, 10);
    const css = filtroCss(base);
    expect(css).toMatch(/^(?:[a-z-]+\([0-9.]+\)\s?)+$/);
    expect(css).toContain("grayscale(1)");
    expect(css).toContain("brightness(1.20)");
    for (const f of ["nenhum", "sepia", "cinema", "vivo"] as const) expect(filtroCss({ ...base, filtro: f })).toMatch(/^(?:[a-z-]+\([0-9.]+\)\s?)+$/);
  });
  it("fade em início e fim", () => {
    const a = { ini: 0, fim: 10, fadeIn: 2, fadeOut: 2 };
    expect(opacidadeFade(0, a)).toBe(1);
    expect(opacidadeFade(1, a)).toBeCloseTo(0.5);
    expect(opacidadeFade(5, a)).toBe(0);
    expect(opacidadeFade(9, a)).toBeCloseTo(0.5);
    expect(opacidadeFade(10, a)).toBe(1);
    expect(opacidadeFade(5, { ...a, fadeIn: 0, fadeOut: 0 })).toBe(0);
  });
  it("escolhe o formato de gravação disponível", () => {
    expect(escolherMime(() => false)).toBeNull();
    expect(escolherMime((m) => m.startsWith("video/webm"))).toBe("video/webm;codecs=vp9,opus");
    expect(escolherMime((m) => m === "video/mp4")).toBe("video/mp4");
  });
  it("tamanho de exportação: pares e até 1280", () => {
    expect(tamanhoExport(1920, 1080)).toEqual([1280, 720]);
    expect(tamanhoExport(641, 361)).toEqual([642, 362]);
    expect(tamanhoExport(0, 0)).toEqual([640, 360]);
    for (const [w, h] of [[3840, 2160], [1080, 1920], [333, 777]]) {
      const [x, y] = tamanhoExport(w, h);
      expect(x % 2 === 0 && y % 2 === 0 && x <= 1280 && y <= 1280).toBe(true);
    }
  });
  it("reconhece MP4 e WebM pelos bytes e recusa o resto", () => {
    const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]);
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);
    expect(tipoDeVideo(mp4)).toBe("mp4");
    expect(tipoDeVideo(webm)).toBe("webm");
    expect(tipoDeVideo(new TextEncoder().encode("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(tipoDeVideo(new Uint8Array(0))).toBeNull();
  });
});
