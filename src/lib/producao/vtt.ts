import { limparCues, type Cue } from "../legendas";

/** WebVTT (formato de legenda da web, aceito pelo YouTube e por players HTML). O SRT continua em `legendas.ts`. */

function tempoVtt(seg: number): string {
  const t = Math.max(0, Math.round((Number.isFinite(seg) ? seg : 0) * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(t / 3_600_000))}:${p(Math.floor((t % 3_600_000) / 60_000))}:${p(Math.floor((t % 60_000) / 1000))}.${p(t % 1000, 3)}`;
}

/** Escreve WebVTT com o idioma no cabeçalho. O texto das legendas já vem sem marcação (ver `limparLegenda`); "-->" e "&" são escapados. */
export function escreverVtt(cues: readonly Cue[], locale?: string): string {
  const corpo = limparCues(cues)
    .map((c, i) => `${i + 1}\n${tempoVtt(c.ini)} --> ${tempoVtt(c.fim)}\n${c.texto.replace(/&/g, "&amp;").replace(/-->/g, "–>").replace(/</g, "&lt;")}\n`)
    .join("\n");
  return `WEBVTT${locale ? `\nLanguage: ${locale}` : ""}\n\n${corpo}`;
}

function lerT(s: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{2}):(\d{2})\.(\d{3})$/.exec(s.trim());
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : null;
}

/** Lê o WebVTT que `escreverVtt` produz (usado para conferir o arquivo). Ignora blocos quebrados. */
export function lerVtt(bruto: string): Cue[] {
  const out: Cue[] = [];
  for (const bloco of bruto.replace(/\r\n?/g, "\n").replace(/^﻿/, "").split(/\n{2,}/)) {
    const ls = bloco.split("\n").map((l) => l.trim()).filter(Boolean);
    const i = ls.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = ls[i].split("-->");
    const ini = lerT(a ?? "");
    const fim = lerT((b ?? "").trim().split(/\s+/)[0] ?? "");
    const texto = ls.slice(i + 1).join(" ").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
    if (ini === null || fim === null || fim <= ini || !texto) continue;
    out.push({ ini, fim, texto });
  }
  return out;
}
