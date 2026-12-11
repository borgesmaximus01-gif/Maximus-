/** Legendas do editor de vídeo: ler e escrever SRT, espalhar um roteiro pelo trecho e achar a legenda de cada instante. Tudo puro. */

export type Cue = { ini: number; fim: number; texto: string };

export const LEG_MAX_CUES = 400;
export const LEG_MAX_CHARS = 120;
export const SRT_MAX_CHARS = 200_000;

/** Texto de uma legenda: sem caracteres de controle, espaços simples, no máximo 120 caracteres. É desenhado como texto, nunca como HTML. */
export function limparLegenda(t: unknown): string {
  if (typeof t !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return t.replace(/<[^>]{0,40}>/g, "").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim().slice(0, LEG_MAX_CHARS);
}

const finito = (n: number) => (Number.isFinite(n) ? n : 0);

/** Garante ordem, tempos válidos, texto limpo e no máximo 400 legendas. Legendas vazias ou de duração nula somem. */
export function limparCues(cues: readonly Cue[], durMax = Infinity): Cue[] {
  const out: Cue[] = [];
  for (const c of cues) {
    const texto = limparLegenda(c?.texto);
    const ini = Math.max(0, finito(c?.ini));
    const fim = Math.min(durMax, finito(c?.fim));
    if (!texto || !(fim - ini >= 0.05)) continue;
    out.push({ ini, fim, texto });
    if (out.length >= LEG_MAX_CUES) break;
  }
  return out.sort((a, b) => a.ini - b.ini);
}

/** "00:01:02,500" para segundos. Aceita vírgula ou ponto e horas opcionais. */
function lerTempo(s: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:[,.](\d{1,3}))?$/.exec(s.trim());
  if (!m) return null;
  const ms = m[4] ? Number(m[4].padEnd(3, "0")) : 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + ms / 1000;
}

export function formatarTempoSrt(seg: number): string {
  const t = Math.max(0, Math.round(finito(seg) * 1000));
  const h = Math.floor(t / 3_600_000);
  const m = Math.floor((t % 3_600_000) / 60_000);
  const s = Math.floor((t % 60_000) / 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(h)}:${p(m)}:${p(s)},${p(t % 1000, 3)}`;
}

/** Lê um arquivo SRT (ou parecido). Ignora blocos quebrados em vez de falhar. */
export function lerSrt(bruto: string): Cue[] {
  if (typeof bruto !== "string") return [];
  const texto = bruto.slice(0, SRT_MAX_CHARS).replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const cues: Cue[] = [];
  for (const bloco of texto.split(/\n{2,}/)) {
    const linhas = bloco.split("\n").map((l) => l.trim()).filter(Boolean);
    const i = linhas.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = linhas[i].split("-->");
    const ini = lerTempo(a ?? "");
    const fim = lerTempo((b ?? "").trim().split(/\s+/)[0] ?? "");
    const t = limparLegenda(linhas.slice(i + 1).join(" "));
    if (ini === null || fim === null || !t || fim <= ini) continue;
    cues.push({ ini, fim, texto: t });
    if (cues.length >= LEG_MAX_CUES) break;
  }
  return cues.sort((a, b) => a.ini - b.ini);
}

export function escreverSrt(cues: readonly Cue[]): string {
  return limparCues(cues)
    .map((c, i) => `${i + 1}\n${formatarTempoSrt(c.ini)} --> ${formatarTempoSrt(c.fim)}\n${c.texto}\n`)
    .join("\n");
}

/** Divide um texto em legendas curtas: frases, depois vírgulas, depois por tamanho. */
export function dividirEmLegendas(texto: string, maxChars = 42): string[] {
  const linhas = texto.split(/\n+/).map((l) => limparLegenda(l)).filter(Boolean);
  const out: string[] = [];
  for (const linha of linhas) {
    const frases = linha.match(/[^.!?…]+[.!?…]*/g) ?? [linha];
    for (const f of frases) {
      let atual = "";
      for (const palavra of f.trim().split(" ").filter(Boolean)) {
        if (atual && (atual + " " + palavra).length > maxChars) {
          out.push(atual);
          atual = palavra;
        } else atual = atual ? `${atual} ${palavra}` : palavra;
      }
      if (atual) out.push(atual);
    }
  }
  return out.slice(0, LEG_MAX_CUES);
}

/** Espalha as linhas entre `ini` e `fim`, cada uma com tempo proporcional ao tamanho (mínimo de 0,8 s quando couber). */
export function distribuir(linhas: readonly string[], ini: number, fim: number): Cue[] {
  const itens = linhas.map(limparLegenda).filter(Boolean).slice(0, LEG_MAX_CUES);
  const total = Math.max(0, finito(fim) - finito(ini));
  if (!itens.length || total <= 0) return [];
  const pesos = itens.map((l) => Math.max(8, l.length));
  const soma = pesos.reduce((a, b) => a + b, 0);
  const minimo = Math.min(0.8, total / itens.length);
  // cada legenda recebe o mínimo e o resto é dividido pelo peso
  const sobra = total - minimo * itens.length;
  let t = ini;
  return itens.map((texto, i) => {
    const dur = minimo + (sobra * pesos[i]) / soma;
    const c = { ini: t, fim: i === itens.length - 1 ? fim : t + dur, texto };
    t += dur;
    return c;
  });
}

/** Legenda que está na tela no instante `t` (a última que começou, se houver sobreposição). */
export function cueNoTempo(cues: readonly Cue[], t: number): Cue | null {
  let achada: Cue | null = null;
  for (const c of cues) {
    if (c.ini > t) break;
    if (t < c.fim) achada = c;
  }
  return achada;
}

/** Quebra uma legenda em linhas de até `max` caracteres, sem cortar palavras (palavras maiores que `max` ficam inteiras). */
export function quebrarLinhas(texto: string, max: number): string[] {
  const out: string[] = [];
  let atual = "";
  for (const p of texto.split(" ").filter(Boolean)) {
    if (atual && (atual + " " + p).length > max) {
      out.push(atual);
      atual = p;
    } else atual = atual ? `${atual} ${p}` : p;
  }
  if (atual) out.push(atual);
  return out;
}
