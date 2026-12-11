/** Geração de imagem: validações puras (o que pedir e o que aceitar de volta). */

export const PROMPT_IMG_MAX = 400;
export const B64_MAX = 7_000_000; // ~5 MB de imagem

/** Recusa local mínima. O provedor do modelo aplica a própria moderação por cima. */
const BLOQUEIO = /\b(crian[cç]a|menor de idade|adolescente|menina|menino|infantil)\b[^.]{0,60}\b(nu|nua|pelad[oa]|sexual|er[oó]tic[oa]|porn[oô]?)\b|\b(nu|nua|pelad[oa]|sexual|er[oó]tic[oa]|porn[oô]?)\b[^.]{0,60}\b(crian[cç]a|menor de idade|adolescente|menina|menino|infantil)\b/i;
export const promptPermitido = (p: string) => !BLOQUEIO.test(p);

export type Mime = "image/png" | "image/jpeg" | "image/webp";

/** Descobre o tipo pelos primeiros bytes. SVG, HTML e qualquer outra coisa são recusados: só PNG, JPEG e WebP. */
export function mimePorBytes(b: Uint8Array): Mime | null {
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

/** base64 do provedor -> { mime, b64 } validado, ou null. */
export function validarImagem(b64: unknown): { mime: Mime; b64: string } | null {
  if (typeof b64 !== "string" || b64.length < 100 || b64.length > B64_MAX) return null;
  const limpo = b64.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(limpo)) return null;
  const bytes = Buffer.from(limpo, "base64");
  const mime = mimePorBytes(bytes);
  return mime ? { mime, b64: limpo } : null;
}
