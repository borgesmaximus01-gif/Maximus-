import { dividirEmLegendas, type Cue } from "../legendas";
import { contarPalavras, maiuscula } from "./texto";

/** Roteiro de vídeo: narração em linhas, tempo estimado, lista de cenas e legendas prontas para o editor. */

export const PLATAFORMAS = {
  reels: { nome: "Reels / TikTok / Shorts", formato: "9:16", maxS: 90, ideal: "15 a 45 s" },
  youtube: { nome: "YouTube", formato: "16:9", maxS: 900, ideal: "3 a 10 min" },
  feed: { nome: "Feed (Instagram, LinkedIn)", formato: "4:5", maxS: 90, ideal: "20 a 60 s" },
  anuncio: { nome: "Anúncio curto", formato: "9:16", maxS: 45, ideal: "15 a 30 s" },
} as const;
export type Plataforma = keyof typeof PLATAFORMAS;

export const TONS = ["direto", "acolhedor", "enérgico", "sério"] as const;
export type Tom = (typeof TONS)[number];

/** Palavras faladas por segundo no ritmo normal do português (cerca de 150 por minuto). */
export const PALAVRAS_POR_S = 2.5;
const PAUSA_FRASE = 0.3;

export function estimarSegundos(linha: string, ritmo = PALAVRAS_POR_S): number {
  const palavras = contarPalavras(linha);
  if (!palavras) return 0;
  const frases = (linha.match(/[.!?…]+(\s|$)/g) ?? []).length;
  return Math.round((palavras / ritmo + Math.max(0, frases - 1) * PAUSA_FRASE) * 10) / 10;
}

export type EntradaRoteiro = { tema: string; publico: string; duracao: number; pontos: string[]; cta: string; tom: Tom };

/** Primeira versão da narração. É um rascunho para você falar do seu jeito: troque as frases genéricas pelos seus exemplos. */
export function roteiroBase(e: EntradaRoteiro): string[] {
  const t = e.tema.trim() || "o seu tema";
  const p = e.publico.trim() || "você";
  const duracao = Math.min(900, Math.max(15, e.duracao));
  const nPontos = Math.min(7, Math.max(1, Math.round(duracao / 22)));
  const pontos = e.pontos.map((x) => x.trim()).filter(Boolean);
  const genericos = [
    `Primeiro: descubra o que realmente muda o resultado em ${t}, e comece por aí.`,
    `Segundo: faça pequeno e repita. Constância vence intensidade em ${t}.`,
    `Terceiro: meça o que você fez, para saber o que ajustar na próxima semana.`,
    `Quarto: peça ajuda cedo. Quem mostra o trabalho a alguém erra menos.`,
    `Quinto: registre o que funcionou, para não depender de memória.`,
    `Sexto: corte o que não está ajudando, mesmo que dê trabalho abandonar.`,
    `Sétimo: descanse no ritmo certo; parar também faz parte de ${t}.`,
  ];
  const corpo: string[] = [];
  for (let i = 0; i < nPontos; i++) corpo.push(pontos[i] ? `${i + 1}. ${maiuscula(pontos[i]).replace(/[.!?]*$/, ".")}` : genericos[i]);
  for (const extra of pontos.slice(nPontos)) corpo.push(maiuscula(extra).replace(/[.!?]*$/, "."));

  const abertura: Record<Tom, string> = {
    direto: `${maiuscula(p)}: estes ${Math.min(nPontos, 7)} pontos sobre ${t} valem o seu minuto.`,
    acolhedor: `Se ${t} parece pesado agora, calma: dá para começar pelo simples.`,
    enérgico: `Pare tudo: isto vai mudar como você faz ${t}!`,
    sério: `Existe um motivo pelo qual muita gente trava em ${t}. Vou explicar.`,
  };
  const contexto = duracao >= 45 ? [`Vou direto ao ponto, sem enrolação, para você aplicar hoje.`] : [];
  const fecho = duracao >= 30 ? [`Resumindo: poucos passos, repetidos, valem mais que um plano perfeito que nunca sai do papel.`] : [];
  const cta = e.cta.trim() ? [e.cta.trim().replace(/[.!?]*$/, ".")] : ["Se ajudou, salve este vídeo e envie para alguém que precisa."];
  return [abertura[e.tom], ...contexto, ...corpo, ...fecho, ...cta];
}

export type Cena = { n: number; ini: number; fim: number; fala: string; plano: string; naTela: string };

const PLANOS = ["Rosto em close, olhando para a câmera", "Plano médio, com gesto", "Imagem de apoio (b-roll) do assunto", "Texto grande na tela com a ideia-chave", "Tela do celular ou do computador", "Rosto em close, mudando de ângulo"];

/** Divide a narração em cenas com início e fim estimados e sugere o plano de cada uma. */
export function listaDeCenas(linhas: readonly string[]): Cena[] {
  let t = 0;
  const out: Cena[] = [];
  for (const fala of linhas.map((l) => l.trim()).filter(Boolean)) {
    const dur = Math.max(1.2, estimarSegundos(fala));
    const n = out.length;
    const plano = n === 0 ? PLANOS[0] : PLANOS[1 + (n % (PLANOS.length - 1))];
    const naTela = fala.replace(/^\d+\.\s*/, "").split(/[.:!?]/)[0].split(" ").slice(0, 6).join(" ");
    out.push({ n: n + 1, ini: Math.round(t * 10) / 10, fim: Math.round((t + dur) * 10) / 10, fala, plano, naTela });
    t += dur;
  }
  return out;
}

export type Avaliacao = { segundos: number; palavras: number; status: "curto" | "ok" | "longo"; dicas: string[] };

export function avaliarRoteiro(linhas: readonly string[], alvo: number, plat: Plataforma): Avaliacao {
  const texto = linhas.join(" ");
  const palavras = contarPalavras(texto);
  const segundos = Math.round(linhas.reduce((s, l) => s + Math.max(0, l.trim() ? Math.max(1.2, estimarSegundos(l)) : 0), 0) * 10) / 10;
  const status = segundos < alvo * 0.8 ? "curto" : segundos > alvo * 1.15 ? "longo" : "ok";
  const dicas: string[] = [];
  const primeira = linhas.find((l) => l.trim()) ?? "";
  if (contarPalavras(primeira) > 16) dicas.push("A abertura está longa. Prenda a atenção em até 3 segundos: uma frase de no máximo 12 palavras.");
  if (/^(oi|olá|ola|e aí|fala)\b/i.test(primeira.trim())) dicas.push("Comece pelo que a pessoa ganha, não pelo cumprimento. Cumprimente depois.");
  if (status === "longo") dicas.push(`Passa do tempo escolhido em ${Math.round(segundos - alvo)} s. Corte exemplos repetidos.`);
  if (status === "curto") dicas.push("Sobra tempo: acrescente um exemplo real seu, que é o que prende.");
  if (segundos > PLATAFORMAS[plat].maxS) dicas.push(`Passa do limite de ${PLATAFORMAS[plat].maxS} s desta plataforma.`);
  const ultima = [...linhas].reverse().find((l) => l.trim()) ?? "";
  if (linhas.length > 2 && !/(salve|siga|compartilh|comente|baixe|clique|acesse|link|envie|responda|inscreva|assine|fale)/i.test(ultima)) dicas.push("Falta um pedido claro no final (salvar, comentar, clicar no link).");
  return { segundos, palavras, status, dicas };
}

/** Legendas do roteiro com os tempos estimados, a partir de `inicio`. Frases longas são divididas em legendas curtas. */
export function legendasDoRoteiro(linhas: readonly string[], inicio = 0, ritmo = PALAVRAS_POR_S): Cue[] {
  const out: Cue[] = [];
  let t = inicio;
  for (const l of linhas.map((x) => x.replace(/^\d+\.\s*/, "").trim()).filter(Boolean)) {
    const dur = Math.max(1.2, estimarSegundos(l, ritmo));
    const pedacos = dividirEmLegendas(l, 42);
    const total = pedacos.reduce((s, x) => s + Math.max(8, x.length), 0);
    let a = t;
    pedacos.forEach((txt, i) => {
      const parte = (dur * Math.max(8, txt.length)) / total;
      out.push({ ini: Math.round(a * 100) / 100, fim: Math.round((i === pedacos.length - 1 ? t + dur : a + parte) * 100) / 100, texto: txt });
      a += parte;
    });
    t += dur;
  }
  return out;
}

/** Segundos como "1:05". */
export const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

export function roteiroParaTexto(titulo: string, cenas: readonly Cena[]): string {
  const f = mmss;
  return [`# ${titulo}`, "", ...cenas.map((c) => `## Cena ${c.n} (${f(c.ini)} a ${f(c.fim)})\n**Fala:** ${c.fala}\n**Plano:** ${c.plano}\n**Na tela:** ${c.naTela}\n`)].join("\n");
}
