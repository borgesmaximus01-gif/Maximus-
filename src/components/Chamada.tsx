"use client";

import { useEffect, useRef } from "react";
import { Emblema } from "./Emblema";
import { TOQUE_MS } from "@/lib/ligacao";

type Props = {
  onAtender: () => void;
  onRecusar: () => void;
  onAdiar: () => void;
  onPerdida: () => void;
  /** Mostra o botão de adiar (some depois de adiar várias vezes). */
  adiavel: boolean;
};

/**
 * Tela de chamada do MAXIMUS: toque sintetizado (sem arquivo de áudio), vibração e tela cheia.
 * O toque usa o duplo tom de telefone (440 + 480 Hz). Se o navegador ainda não liberou áudio, a chamada
 * continua visível e vibrando. Se ninguém atender em 45 segundos, vira chamada perdida.
 */
export default function Chamada({ onAtender, onRecusar, onAdiar, onPerdida, adiavel }: Props) {
  const atender = useRef<HTMLButtonElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const perdida = useRef(onPerdida);
  perdida.current = onPerdida;

  useEffect(() => {
    atender.current?.focus();
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext();
      void ctx.resume();
    } catch {}
    const vibrar = () => {
      try {
        navigator.vibrate?.([400, 200, 400]);
      } catch {}
    };
    const toque = () => {
      if (!ctx || ctx.state !== "running") return;
      const t0 = ctx.currentTime;
      for (const inicio of [0, 0.55]) {
        for (const freq of [440, 480]) {
          const osc = ctx.createOscillator();
          const ganho = ctx.createGain();
          osc.frequency.value = freq;
          ganho.gain.setValueAtTime(0.0001, t0 + inicio);
          ganho.gain.exponentialRampToValueAtTime(0.07, t0 + inicio + 0.04);
          ganho.gain.setValueAtTime(0.07, t0 + inicio + 0.36);
          ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + inicio + 0.42);
          osc.connect(ganho).connect(ctx.destination);
          osc.start(t0 + inicio);
          osc.stop(t0 + inicio + 0.45);
        }
      }
    };
    toque();
    vibrar();
    const ciclo = setInterval(() => {
      toque();
      vibrar();
    }, 3000);
    const fim = setTimeout(() => perdida.current(), TOQUE_MS);
    return () => {
      clearInterval(ciclo);
      clearTimeout(fim);
      try {
        navigator.vibrate?.(0);
      } catch {}
      void ctx?.close();
    };
  }, []);

  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onRecusar();
      return;
    }
    if (e.key !== "Tab" || !raiz.current) return;
    const itens = Array.from(raiz.current.querySelectorAll<HTMLElement>("button:not([disabled])"));
    if (!itens.length) return;
    const i = itens.indexOf(document.activeElement as HTMLElement);
    const prox = e.shiftKey ? (i <= 0 ? itens.length - 1 : i - 1) : i === itens.length - 1 ? 0 : i + 1;
    e.preventDefault();
    itens[prox].focus();
  };

  return (
    <div className="chamada" ref={raiz} role="alertdialog" aria-modal="true" aria-labelledby="ch-titulo" aria-describedby="ch-desc" onKeyDown={tecla}>
      <span className="ch-aneis" aria-hidden="true">
        <Emblema size={76} />
      </span>
      <h2 id="ch-titulo">MAXIMUS</h2>
      <p id="ch-desc">Está ligando para você</p>
      <div className="ch-acoes">
        <button type="button" className="ch-recusar" onClick={onRecusar}>
          Recusar
        </button>
        <button type="button" className="ch-atender" ref={atender} onClick={onAtender}>
          Atender
        </button>
      </div>
      {adiavel && (
        <button type="button" className="ch-adiar" onClick={onAdiar}>
          Lembrar daqui a 10 minutos
        </button>
      )}
    </div>
  );
}
