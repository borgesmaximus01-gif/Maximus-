/** Ferramenta de áudio: partes puras (limites, forma de onda, WAV). O processamento em si usa a Web Audio no navegador. */

export const AUDIO_MAX_S = 900; // 15 min
export const AUDIO_MAX_BYTES = 60 * 1024 * 1024;

export const FILTROS_AUDIO = ["nenhum", "voz", "graves", "agudos", "telefone"] as const;
export type FiltroAudio = (typeof FILTROS_AUDIO)[number];

export type AjustesAudio = {
  ini: number;
  fim: number;
  ganho: number; // 0 a 3 (1 = igual)
  fadeIn: number;
  fadeOut: number;
  velocidade: number; // 0,5 a 2
  reverso: boolean;
  normalizar: boolean;
  filtro: FiltroAudio;
};

export const AJUSTES_AUDIO_PADRAO = (dur: number): AjustesAudio => ({ ini: 0, fim: dur, ganho: 1, fadeIn: 0, fadeOut: 0, velocidade: 1, reverso: false, normalizar: false, filtro: "nenhum" });

const lim = (v: unknown, a: number, b: number, padrao: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : padrao);

/** Deixa qualquer valor dentro de limites seguros (início < fim, fades que cabem no trecho, etc.). */
export function limparAudio(a: Partial<AjustesAudio>, dur: number): AjustesAudio {
  const d = lim(dur, 0, AUDIO_MAX_S, 0);
  const ini = lim(a.ini, 0, d, 0);
  const fim = Math.max(lim(a.fim, 0, d, d), Math.min(d, ini + 0.05));
  const trecho = Math.max(0, fim - ini);
  return {
    ini,
    fim,
    ganho: lim(a.ganho, 0, 3, 1),
    fadeIn: lim(a.fadeIn, 0, trecho / 2, 0),
    fadeOut: lim(a.fadeOut, 0, trecho / 2, 0),
    velocidade: lim(a.velocidade, 0.5, 2, 1),
    reverso: a.reverso === true,
    normalizar: a.normalizar === true,
    filtro: (FILTROS_AUDIO as readonly string[]).includes(a.filtro as string) ? (a.filtro as FiltroAudio) : "nenhum",
  };
}

/** Parâmetros de filtro biquad por predefinição (tipo, frequência, Q). */
export const FILTRO_PARAMS: Record<Exclude<FiltroAudio, "nenhum">, { tipo: BiquadFilterType; freq: number; q: number; ganhoDb?: number }[]> = {
  voz: [{ tipo: "highpass", freq: 90, q: 0.7 }, { tipo: "peaking", freq: 3000, q: 0.9, ganhoDb: 4 }],
  graves: [{ tipo: "lowshelf", freq: 180, q: 0.7, ganhoDb: 9 }],
  agudos: [{ tipo: "highshelf", freq: 4000, q: 0.7, ganhoDb: 8 }],
  telefone: [{ tipo: "highpass", freq: 400, q: 0.7 }, { tipo: "lowpass", freq: 3400, q: 0.7 }],
};

/** Maior valor absoluto de cada fatia do sinal: é o que se desenha como forma de onda. */
export function picos(canal: Float32Array, n: number): Float32Array {
  const out = new Float32Array(Math.max(1, n));
  if (!canal.length) return out;
  const passo = canal.length / out.length;
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * passo);
    const b = Math.max(a + 1, Math.floor((i + 1) * passo));
    let m = 0;
    for (let j = a; j < b && j < canal.length; j++) {
      const v = Math.abs(canal[j]);
      if (v > m) m = v;
    }
    out[i] = m;
  }
  return out;
}

/** Maior valor absoluto em todo o sinal (usado para normalizar). */
export function pico(canais: Float32Array[], de = 0, ate = Infinity): number {
  let m = 0;
  for (const c of canais) {
    const fim = Math.min(c.length, ate);
    for (let i = Math.max(0, de); i < fim; i++) {
      const v = Math.abs(c[i]);
      if (v > m) m = v;
    }
  }
  return m;
}

/** WAV PCM de 16 bits, até 2 canais. Sinal fora de [-1, 1] é cortado, nunca estoura. */
export function codificarWav(canais: Float32Array[], taxa: number): Uint8Array {
  const nc = Math.min(2, Math.max(1, canais.length));
  const n = canais[0]?.length ?? 0;
  const bytes = n * nc * 2;
  const buf = new ArrayBuffer(44 + bytes);
  const v = new DataView(buf);
  const txt = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, "RIFF");
  v.setUint32(4, 36 + bytes, true);
  txt(8, "WAVE");
  txt(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, nc, true);
  v.setUint32(24, Math.round(taxa), true);
  v.setUint32(28, Math.round(taxa) * nc * 2, true);
  v.setUint16(32, nc * 2, true);
  v.setUint16(34, 16, true);
  txt(36, "data");
  v.setUint32(40, bytes, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < nc; c++) {
      const s = Math.max(-1, Math.min(1, canais[c][i] ?? 0));
      v.setInt16(o, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
      o += 2;
    }
  }
  return new Uint8Array(buf);
}

/** 83.4 -> "1:23,4" */
export function fmtTempo(seg: number): string {
  const s = Math.max(0, Number.isFinite(seg) ? seg : 0);
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).replace(".", ",").padStart(4, "0")}`;
}
