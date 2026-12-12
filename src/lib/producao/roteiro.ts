import type { Cue } from "../legendas";
import { escreverSrt, limparCues } from "../legendas";
import { legendasDoRoteiro, roteiroBase, type EntradaRoteiro, type Tom } from "../fabrica/roteiro";
import { maiuscula } from "../fabrica/texto";
import { INFO, type Idioma } from "./idiomas";

/**
 * Roteiro por idioma. O português vem do modelo da Fábrica; inglês e espanhol têm modelos próprios (não é tradução do português).
 * Os pontos e o pedido final que você escreve entram como estão: escreva-os no idioma da versão. Nada é traduzido por máquina aqui.
 */

const fim = (t: string) => t.trim().replace(/[.!?]*$/, ".");

function roteiroEn(e: EntradaRoteiro): string[] {
  const t = e.tema.trim() || "your topic";
  const p = e.publico.trim() || "you";
  const dur = Math.min(900, Math.max(15, e.duracao));
  const n = Math.min(7, Math.max(1, Math.round(dur / 22)));
  const pontos = e.pontos.map((x) => x.trim()).filter(Boolean);
  const gen = [
    `First: find what really changes the result in ${t}, and start there.`,
    `Second: do it small and repeat it. Consistency beats intensity in ${t}.`,
    `Third: track what you did, so you know what to adjust next week.`,
    `Fourth: ask for help early. People who show their work to someone make fewer mistakes.`,
    `Fifth: write down what worked, so you don't depend on memory.`,
    `Sixth: cut what is not helping, even if it hurts to let go.`,
    `Seventh: rest at the right pace; stopping is part of ${t} too.`,
  ];
  const corpo = Array.from({ length: n }, (_, i) => (pontos[i] ? `${i + 1}. ${fim(maiuscula(pontos[i]))}` : gen[i]));
  for (const x of pontos.slice(n)) corpo.push(fim(maiuscula(x)));
  const abertura: Record<Tom, string> = {
    direto: `${maiuscula(p)}: these ${n} points about ${t} are worth your minute.`,
    acolhedor: `If ${t} feels heavy right now, relax: you can start with something simple.`,
    enérgico: `Stop everything: this will change how you do ${t}!`,
    sério: `There is a reason many people get stuck on ${t}. Let me explain.`,
  };
  return [abertura[e.tom], ...(dur >= 45 ? ["I'll go straight to the point so you can use it today."] : []), ...corpo, ...(dur >= 30 ? ["In short: a few steps, repeated, beat a perfect plan that never leaves the page."] : []), e.cta.trim() ? fim(e.cta) : "If this helped, save this video and send it to someone who needs it."];
}

function roteiroEs(e: EntradaRoteiro): string[] {
  const t = e.tema.trim() || "tu tema";
  const p = e.publico.trim() || "tú";
  const dur = Math.min(900, Math.max(15, e.duracao));
  const n = Math.min(7, Math.max(1, Math.round(dur / 22)));
  const pontos = e.pontos.map((x) => x.trim()).filter(Boolean);
  const gen = [
    `Primero: descubre qué cambia de verdad el resultado en ${t}, y empieza por ahí.`,
    `Segundo: hazlo en pequeño y repítelo. La constancia vence a la intensidad en ${t}.`,
    `Tercero: mide lo que hiciste, para saber qué ajustar la próxima semana.`,
    `Cuarto: pide ayuda pronto. Quien muestra su trabajo a alguien se equivoca menos.`,
    `Quinto: anota lo que funcionó, para no depender de la memoria.`,
    `Sexto: corta lo que no está ayudando, aunque cueste dejarlo.`,
    `Séptimo: descansa al ritmo justo; parar también es parte de ${t}.`,
  ];
  const corpo = Array.from({ length: n }, (_, i) => (pontos[i] ? `${i + 1}. ${fim(maiuscula(pontos[i]))}` : gen[i]));
  for (const x of pontos.slice(n)) corpo.push(fim(maiuscula(x)));
  const abertura: Record<Tom, string> = {
    direto: `${maiuscula(p)}: estos ${n} puntos sobre ${t} valen tu minuto.`,
    acolhedor: `Si ${t} te parece pesado ahora, tranquilo: se puede empezar por lo simple.`,
    enérgico: `¡Detente: esto va a cambiar cómo haces ${t}!`,
    sério: `Hay una razón por la que mucha gente se atasca en ${t}. Te la explico.`,
  };
  return [abertura[e.tom], ...(dur >= 45 ? ["Voy directo al grano, para que lo apliques hoy."] : []), ...corpo, ...(dur >= 30 ? ["En resumen: pocos pasos, repetidos, valen más que un plan perfecto que nunca sale del papel."] : []), e.cta.trim() ? fim(e.cta) : "Si te ayudó, guarda este video y envíaselo a alguien que lo necesite."];
}

/** Primeira versão da narração no idioma pedido. É rascunho: troque as frases genéricas pelos seus exemplos e fontes. */
export function roteiroBaseIdioma(e: EntradaRoteiro, idioma: Idioma): string[] {
  return idioma === "en" ? roteiroEn(e) : idioma === "es" ? roteiroEs(e) : roteiroBase(e);
}

/** Legendas estimadas pelo ritmo do idioma. Se a duração real da narração é conhecida, os tempos são esticados para ela. */
export function legendasDaVersao(linhas: readonly string[], idioma: Idioma, duracaoReal?: number): Cue[] {
  const cues = legendasDoRoteiro(linhas, 0, INFO[idioma].ritmo);
  return duracaoReal && duracaoReal > 0 ? ajustarADuracao(cues, duracaoReal) : cues;
}

/** Escala todos os tempos para a última legenda terminar em `duracao` segundos (a duração medida do áudio). */
export function ajustarADuracao(cues: readonly Cue[], duracao: number): Cue[] {
  const base = limparCues(cues);
  const ultimo = base.length ? Math.max(...base.map((c) => c.fim)) : 0;
  if (!(duracao > 0) || !(ultimo > 0)) return base;
  const k = duracao / ultimo;
  const r = (x: number) => Math.round(x * k * 100) / 100;
  return base.map((c) => ({ ini: r(c.ini), fim: r(c.fim), texto: c.texto }));
}

export { escreverSrt };
