"use client";

import { useEffect, useRef } from "react";

export type EstadoImagem = { prompt: string; estado: "gerando" | "ok" | "erro"; src?: string; msg?: string };

/** Janela com a imagem gerada. A imagem nunca é salva no navegador: só existe enquanto esta janela estiver aberta. */
export default function ImagemIA({ img, onClose, onRetry }: { img: EstadoImagem; onClose: () => void; onRetry: () => void }) {
  const raiz = useRef<HTMLDivElement>(null);
  const fechar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    fechar.current?.focus();
  }, []);

  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !raiz.current) return;
    const itens = Array.from(raiz.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]"));
    if (!itens.length) return;
    const i = itens.indexOf(document.activeElement as HTMLElement);
    const prox = e.shiftKey ? (i <= 0 ? itens.length - 1 : i - 1) : i === itens.length - 1 ? 0 : i + 1;
    e.preventDefault();
    itens[prox].focus();
  };

  return (
    <div className="img-fundo" role="dialog" aria-modal="true" aria-label="Imagem gerada por IA" ref={raiz} onKeyDown={tecla}>
      <div className="img-cartao">
        <header>
          <b>Imagem gerada por IA</b>
          <button type="button" className="ghost" ref={fechar} onClick={onClose}>
            Fechar
          </button>
        </header>
        <p className="img-prompt">{img.prompt}</p>
        {img.estado === "gerando" && (
          <p className="img-espera" role="status">
            Gerando a imagem. Pode levar alguns segundos…
          </p>
        )}
        {img.estado === "ok" && img.src && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.src} alt={`Imagem gerada por IA: ${img.prompt}`} />
            <div className="row">
              <a className="ask" href={img.src} download="maximus-imagem">
                Baixar imagem
              </a>
            </div>
          </>
        )}
        {img.estado === "erro" && (
          <>
            <p className="img-erro" role="alert">
              {img.msg}
            </p>
            <div className="row">
              <button type="button" className="ask" onClick={onRetry}>
                Tentar de novo
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
