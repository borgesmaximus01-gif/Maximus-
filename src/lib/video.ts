/** Editor de vídeo: partes puras (limites, filtros, texto do título, escolha do formato de gravação). */

export const VIDEO_MAX_BYTES = 200 * 1024 * 1024;
export const VIDEO_MAX_S = 600;
export const TITULO_MAX = 80;

export const FILTROS_VIDEO = ["nenhum", "pb", "sepia", "cinema", "vivo"] as const;
export type FiltroVideo = (typeof FILTROS_VIDEO)[number];
export const NOME_FILTRO: Record<FiltroVideo, string> = { nenhum: "Original", pb: "Preto e branco", sepia: "Sépia", cinema: "Cinema", vivo: "Vívido" };
export const POS_TITULO = ["topo", "centro", "base"] as const;
export type PosTitulo = (typeof POS_TITULO)[number];

export const FORMATOS_VIDEO = ["original", "9:16", "1:1", "4:5", "16:9"] as const;
export type FormatoVideo = (typeof FORMATOS_VIDEO)[number];
export const NOME_FORMATO: Record<FormatoVideo, string> = {
  original: "Original",
  "9:16": "Vertical 9:16 (Reels, TikTok, Shorts)",
  "1:1": "Quadrado 1:1 (feed)",
  "4:5": "Retrato 4:5 (feed)",
  "16:9": "Horizontal 16:9 (YouTube)",
};
const RAZAO_FORMATO: Record<Exclude<FormatoVideo, "original">, number> = { "9:16": 9 / 16, "1:1": 1, "4:5": 4 / 5, "16:9": 16 / 9 };

export type AjustesVideo = {
  ini: number;
  fim: number;
  velocidade: number; // 0,5 a 2
  brilho: number; // 0,5 a 1,5
  contraste: number; // 0,5 a 1,5
  saturacao: number; // 0 a 2
  filtro: FiltroVideo;
  volume: number; // 0 a 1
  titulo: string;
  posTitulo: PosTitulo;
  fadeIn: number;
  fadeOut: number;
  formato: FormatoVideo;
  zoom: number; // 1 a 3
  focoX: number; // 0 a 1: para onde o enquadramento se desloca quando sobra largura
  focoY: number; // 0 a 1
};

export const AJUSTES_VIDEO_PADRAO = (dur: number): AjustesVideo => ({ ini: 0, fim: dur, velocidade: 1, brilho: 1, contraste: 1, saturacao: 1, filtro: "nenhum", volume: 1, titulo: "", posTitulo: "base", fadeIn: 0, fadeOut: 0, formato: "original", zoom: 1, focoX: 0.5, focoY: 0.5 });

const lim = (v: unknown, a: number, b: number, padrao: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : padrao);

/** Texto do título: só caracteres imprimíveis, sem quebras, no máximo 80. Vai para o canvas como texto, nunca como HTML. */
export function limparTitulo(t: unknown): string {
  if (typeof t !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return t.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim().slice(0, TITULO_MAX);
}

export function limparVideo(a: Partial<AjustesVideo>, dur: number): AjustesVideo {
  const d = lim(dur, 0, VIDEO_MAX_S, 0);
  const ini = lim(a.ini, 0, d, 0);
  const fim = Math.max(lim(a.fim, 0, d, d), Math.min(d, ini + 0.1));
  const trecho = Math.max(0, fim - ini);
  return {
    ini,
    fim,
    velocidade: lim(a.velocidade, 0.5, 2, 1),
    brilho: lim(a.brilho, 0.5, 1.5, 1),
    contraste: lim(a.contraste, 0.5, 1.5, 1),
    saturacao: lim(a.saturacao, 0, 2, 1),
    filtro: (FILTROS_VIDEO as readonly string[]).includes(a.filtro as string) ? (a.filtro as FiltroVideo) : "nenhum",
    volume: lim(a.volume, 0, 1, 1),
    titulo: limparTitulo(a.titulo),
    posTitulo: (POS_TITULO as readonly string[]).includes(a.posTitulo as string) ? (a.posTitulo as PosTitulo) : "base",
    fadeIn: lim(a.fadeIn, 0, trecho / 2, 0),
    fadeOut: lim(a.fadeOut, 0, trecho / 2, 0),
    formato: (FORMATOS_VIDEO as readonly string[]).includes(a.formato as string) ? (a.formato as FormatoVideo) : "original",
    zoom: lim(a.zoom, 1, 3, 1),
    focoX: lim(a.focoX, 0, 1, 0.5),
    focoY: lim(a.focoY, 0, 1, 0.5),
  };
}

/** Parte do quadro original que entra no vídeo final: [x, y, largura, altura] em pixels da fonte. Respeita formato, zoom e foco. */
export function recorteDaFonte(vw: number, vh: number, a: Pick<AjustesVideo, "formato" | "zoom" | "focoX" | "focoY">): [number, number, number, number] {
  if (!(vw > 0) || !(vh > 0)) return [0, 0, vw > 0 ? vw : 0, vh > 0 ? vh : 0];
  let cw = vw;
  let ch = vh;
  if (a.formato !== "original") {
    const r = RAZAO_FORMATO[a.formato];
    if (r <= vw / vh) cw = vh * r;
    else ch = vw / r;
  }
  const z = Math.min(3, Math.max(1, a.zoom));
  const sw = cw / z;
  const sh = ch / z;
  // o foco posiciona a janela dentro do que sobra; nunca sai do quadro
  const x = Math.min(vw - sw, Math.max(0, (vw - sw) * Math.min(1, Math.max(0, a.focoX))));
  const y = Math.min(vh - sh, Math.max(0, (vh - sh) * Math.min(1, Math.max(0, a.focoY))));
  return [x, y, sw, sh];
}

/** Dimensões do vídeo exportado: formato escolhido, no máximo 1280 de lado, sempre pares. */
export function tamanhoFinal(vw: number, vh: number, a: Pick<AjustesVideo, "formato" | "zoom" | "focoX" | "focoY">): [number, number] {
  // o zoom não encolhe o arquivo: o recorte é esticado de volta para o tamanho do formato
  const [, , sw, sh] = recorteDaFonte(vw, vh, { ...a, zoom: 1 });
  return tamanhoExport(sw, sh);
}

/** Valor da propriedade `filter` do canvas 2D (sempre montado aqui, nunca vindo do usuário em texto). */
export function filtroCss(a: AjustesVideo): string {
  const partes = [`brightness(${a.brilho.toFixed(2)})`, `contrast(${a.contraste.toFixed(2)})`, `saturate(${a.saturacao.toFixed(2)})`];
  if (a.filtro === "pb") partes.push("grayscale(1)");
  else if (a.filtro === "sepia") partes.push("sepia(0.85)");
  else if (a.filtro === "cinema") partes.push("contrast(1.12)", "saturate(0.85)", "sepia(0.18)", "brightness(0.96)");
  else if (a.filtro === "vivo") partes.push("saturate(1.35)", "contrast(1.08)");
  return partes.join(" ");
}

/** Opacidade do preto que cobre o quadro: 1 no início/fim e 0 no miolo (fade in/out). */
export function opacidadeFade(t: number, a: Pick<AjustesVideo, "ini" | "fim" | "fadeIn" | "fadeOut">): number {
  let o = 0;
  if (a.fadeIn > 0 && t < a.ini + a.fadeIn) o = Math.max(o, 1 - (t - a.ini) / a.fadeIn);
  if (a.fadeOut > 0 && t > a.fim - a.fadeOut) o = Math.max(o, 1 - (a.fim - t) / a.fadeOut);
  return Math.min(1, Math.max(0, o));
}

/** Primeiro formato de gravação que o navegador aceita (WebM antes de MP4). */
export function escolherMime(suporta: (m: string) => boolean): string | null {
  const opcoes = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4"];
  return opcoes.find((m) => suporta(m)) ?? null;
}

/** Dimensões do vídeo exportado: no máximo 1280 de largura, sempre pares (exigência dos codecs). */
export function tamanhoExport(w: number, h: number): [number, number] {
  if (!(w > 0) || !(h > 0)) return [640, 360];
  const k = Math.min(1, 1280 / w, 1280 / h);
  const par = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2);
  return [par(w), par(h)];
}

/** Tipo do arquivo pelos primeiros bytes: MP4/MOV (caixa ftyp) ou WebM/Matroska (EBML). */
export function tipoDeVideo(b: Uint8Array): "mp4" | "webm" | null {
  if (b.length > 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "mp4";
  if (b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";
  return null;
}
