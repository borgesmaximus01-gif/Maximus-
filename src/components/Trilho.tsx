"use client";

import { useEffect, useState } from "react";
import { MODE_MAP } from "@/lib/modes";
import { MODULOS, moduloAtual as moduloDe, type Item, type Modulo, type ModuloId } from "@/lib/modulos";
import Icon, { TabIcon } from "./icons";

/** Ícones dos oito módulos: traço fino, mesma gramática dos ícones de ferramentas. */
export function IconeModulo({ id, size = 18 }: { id: ModuloId; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (id) {
    case "max":
      return <svg {...p}><circle cx="12" cy="12" r="8.2" /><circle cx="12" cy="12" r="3" /><path d="M12 3.8v2.4M12 17.8v2.4M3.8 12h2.4M17.8 12h2.4" /></svg>;
    case "conselho":
      return <svg {...p}><circle cx="12" cy="6" r="2.4" /><circle cx="5.5" cy="17" r="2.4" /><circle cx="18.5" cy="17" r="2.4" /><path d="M10.8 8.1 6.7 14.9M13.2 8.1l4.1 6.8M8 17h8" /></svg>;
    case "imperio":
      return <svg {...p}><path d="M9 21V6l3-3 3 3v15M5 21v-8h4M15 13h4v8M3 21h18" /></svg>;
    case "imperium":
      return <svg {...p}><path d="M4 19V9l4 3 4-6 4 6 4-3v10zM4 19h16" /></svg>;
    case "vibe":
      return <svg {...p}><path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5M13.4 4.6l-2.8 14.8" /></svg>;
    case "labs":
      return <svg {...p}><path d="M9.5 3.5h5M10.5 3.5v6.2L5 19a1.4 1.4 0 0 0 1.2 2.1h11.6A1.4 1.4 0 0 0 19 19l-5.5-9.3V3.5M7.8 15.5h8.4" /></svg>;
    case "ideias":
      return <svg {...p}><path d="M9 18.2h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" /></svg>;
    case "assistente":
      return <svg {...p}><circle cx="12" cy="8" r="3.4" /><path d="M5 20.5c.6-3.6 3.3-5.6 7-5.6s6.4 2 7 5.6" /></svg>;
  }
}

export function IconeItem({ item, size = 17 }: { item: Item; size?: number }) {
  return item.alvo.tipo === "modo" ? <Icon id={item.alvo.id} size={size} /> : <TabIcon id={item.alvo.id} size={size} />;
}

const corDe = (i: Item) => (i.alvo.tipo === "modo" ? MODE_MAP[i.alvo.id].cor : "#d9b064");

type ListaProps = { ativoId: string | null; modulo: ModuloId; onIr: (i: Item) => void; idBase: string };

/** Lista de módulos em acordeão, usada na barra lateral (desktop) e na gaveta (celular). */
export function ListaModulos({ ativoId, modulo, onIr, idBase }: ListaProps) {
  const [aberto, setAberto] = useState<ModuloId | null>(modulo);
  useEffect(() => setAberto(modulo), [modulo]);
  return (
    <ul className="mx-modulos">
      {MODULOS.map((m: Modulo) => {
        const open = aberto === m.id;
        const ativo = modulo === m.id;
        return (
          <li key={m.id} className={`mx-mod ${ativo ? "ativo" : ""} ${open ? "aberto" : ""}`}>
            <button type="button" className="mx-mod-cab" aria-expanded={open} aria-controls={`${idBase}-${m.id}`} onClick={() => setAberto(open ? null : m.id)}>
              <span className="mx-mod-ico"><IconeModulo id={m.id} /></span>
              <span className="mx-mod-nome">
                {m.nome}
                <small>{m.lema}</small>
              </span>
              <kbd className="mx-tecla" aria-hidden="true">G {m.tecla.toUpperCase()}</kbd>
            </button>
            <ul id={`${idBase}-${m.id}`} hidden={!open} className="mx-itens">
              {m.itens.map((i) => (
                <li key={i.id}>
                  <button type="button" className="mx-item" aria-current={ativoId === i.id ? "page" : undefined} data-cor={corDe(i)} title={i.dica} onClick={() => onIr(i)}>
                    <IconeItem item={i} />
                    <span>{i.nome}</span>
                  </button>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

type Props = { ativoId: string | null; modulo: ModuloId; onIr: (i: Item) => void; onBuscar: () => void };

/** Barra lateral: busca universal no topo e os oito módulos. */
export default function Trilho({ ativoId, modulo, onIr, onBuscar }: Props) {
  return (
    <nav className="mx-rail" aria-label="Módulos">
      <button type="button" className="mx-busca" onClick={onBuscar} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        <span>Buscar ou comandar</span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      <ListaModulos ativoId={ativoId} modulo={modulo} onIr={onIr} idBase="mod" />
    </nav>
  );
}

export { moduloDe };
