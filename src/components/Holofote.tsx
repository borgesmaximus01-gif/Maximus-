"use client";

import { useEffect } from "react";

/**
 * Holofote dourado que segue o ponteiro sobre listas e cartões (ideia do SpotlightCard do React Bits, MIT + Commons Clause,
 * reescrita sem dependências e sem Tailwind). Um único ouvinte para a página inteira, limitado a um quadro por vez;
 * só roda com mouse e sem "reduzir movimento". Não renderiza nada.
 */
const ALVOS = ".ledger li, .panel .ledger-head, .aviso-ia";

export default function Holofote() {
  useEffect(() => {
    const fino = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
    const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!fino || reduzido) return;
    let quadro = 0;
    let ev: PointerEvent | null = null;
    let atual: HTMLElement | null = null;
    const pintar = () => {
      quadro = 0;
      if (!ev) return;
      const alvo = (ev.target as Element | null)?.closest?.(ALVOS) as HTMLElement | null;
      if (atual && atual !== alvo) {
        atual.style.removeProperty("--mx");
        atual.style.removeProperty("--my");
        atual.removeAttribute("data-holofote");
      }
      atual = alvo;
      if (!alvo) return;
      const r = alvo.getBoundingClientRect();
      alvo.style.setProperty("--mx", `${ev.clientX - r.left}px`);
      alvo.style.setProperty("--my", `${ev.clientY - r.top}px`);
      alvo.setAttribute("data-holofote", "");
    };
    const mover = (e: PointerEvent) => {
      ev = e;
      if (!quadro) quadro = requestAnimationFrame(pintar);
    };
    window.addEventListener("pointermove", mover, { passive: true });
    return () => {
      window.removeEventListener("pointermove", mover);
      cancelAnimationFrame(quadro);
    };
  }, []);
  return null;
}
