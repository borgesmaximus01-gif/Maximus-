"use client";

import { useEffect, useRef } from "react";
import { MODULOS, type ModuloId } from "@/lib/modulos";

const digitando = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
};

type Acoes = { paleta: () => void; ajuda: () => void; modulo: (id: ModuloId) => void; compositor: () => void };

/** Atalhos globais: Ctrl/⌘+K paleta, ? ajuda, / compositor, G + letra vai ao módulo. Ignora campos de texto. */
export function useAtalhos(a: Acoes) {
  const ref = useRef(a);
  useEffect(() => {
    ref.current = a;
  });
  useEffect(() => {
    let g = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current.paleta();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || digitando(e.target) || document.querySelector("dialog[open]")) return;
      if (e.key === "?") return ref.current.ajuda();
      if (e.key === "/") {
        e.preventDefault();
        return ref.current.compositor();
      }
      const k = e.key.toLowerCase();
      if (g && Date.now() - g < 1500) {
        g = 0;
        const m = MODULOS.find((x) => x.tecla === k);
        if (m) {
          e.preventDefault();
          ref.current.modulo(m.id);
        }
        return;
      }
      if (k === "g") g = Date.now();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function AjudaAtalhos({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (aberta && !d.open) d.showModal();
    if (!aberta && d.open) d.close();
  }, [aberta]);
  return (
    <dialog ref={dlg} className="mx-ajuda" aria-labelledby="mx-ajuda-t" onClose={onFechar} onClick={(e) => e.target === dlg.current && onFechar()}>
      <div className="mx-ajuda-caixa">
        <h2 id="mx-ajuda-t">Atalhos de teclado</h2>
        <dl>
          <div><dt><kbd>Ctrl</kbd> <kbd>K</kbd></dt><dd>Paleta de comandos e pesquisa universal</dd></div>
          <div><dt><kbd>/</kbd></dt><dd>Ir para o campo de mensagem</dd></div>
          <div><dt><kbd>?</kbd></dt><dd>Mostrar esta ajuda</dd></div>
          {MODULOS.map((m) => (
            <div key={m.id}><dt><kbd>G</kbd> depois <kbd>{m.tecla.toUpperCase()}</kbd></dt><dd>{m.nome}</dd></div>
          ))}
        </dl>
        <p className="note">Os atalhos de uma letra não funcionam enquanto você digita em um campo. No Mac, use ⌘ no lugar de Ctrl.</p>
        <button type="button" className="mx-btn" onClick={onFechar}>Fechar</button>
      </div>
    </dialog>
  );
}
