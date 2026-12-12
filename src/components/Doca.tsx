"use client";

import { useEffect, useRef, useState } from "react";
import type { Item, ModuloId } from "@/lib/modulos";
import { IconeModulo, ListaModulos } from "./Trilho";

type Props = { ativoId: string | null; modulo: ModuloId; onIr: (i: Item) => void; onModulo: (m: ModuloId) => void; onBuscar: () => void };

/** Barra inferior do celular: Max, Assistente, busca e gaveta com todos os módulos. Áreas de toque de 48 px ou mais. */
export default function Doca({ ativoId, modulo, onIr, onModulo, onBuscar }: Props) {
  const [gaveta, setGaveta] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (gaveta && !d.open) d.showModal();
    if (!gaveta && d.open) d.close();
  }, [gaveta]);
  return (
    <>
      <nav className="mx-doca" aria-label="Navegação principal">
        <button type="button" aria-current={modulo === "max" ? "page" : undefined} onClick={() => onModulo("max")}>
          <IconeModulo id="max" size={22} />
          <span>Max</span>
        </button>
        <button type="button" aria-current={modulo === "assistente" ? "page" : undefined} onClick={() => onModulo("assistente")}>
          <IconeModulo id="assistente" size={22} />
          <span>Hoje</span>
        </button>
        <button type="button" onClick={onBuscar} aria-haspopup="dialog">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          <span>Buscar</span>
        </button>
        <button type="button" onClick={() => setGaveta(true)} aria-haspopup="dialog" aria-expanded={gaveta}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          <span>Módulos</span>
        </button>
      </nav>
      <dialog ref={dlg} className="mx-gaveta" aria-label="Todos os módulos" onClose={() => setGaveta(false)} onClick={(e) => e.target === dlg.current && setGaveta(false)}>
        <div className="mx-gaveta-caixa">
          <header>
            <h2>Módulos</h2>
            <button type="button" className="mx-pal-x" onClick={() => setGaveta(false)} aria-label="Fechar módulos">Fechar</button>
          </header>
          <ListaModulos
            ativoId={ativoId}
            modulo={modulo}
            idBase="gav"
            onIr={(i) => {
              setGaveta(false);
              onIr(i);
            }}
          />
        </div>
      </dialog>
    </>
  );
}
