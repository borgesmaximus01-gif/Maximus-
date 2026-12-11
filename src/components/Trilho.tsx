"use client";

import { useEffect, useState } from "react";
import { MODE_MAP, PILARES, pilarDe } from "@/lib/modes";
import type { ModeId } from "@/lib/security";
import { estilo } from "@/lib/estilo";
import Icon from "./icons";

/**
 * Trilho lateral em pilares: Central e quatro pilares (Corpo, Mente e espírito, Prosperidade, Rotina).
 * Cada pilar abre os seus módulos; o pilar do módulo atual fica aberto sozinho.
 */
export default function Trilho({ mode, onMode }: { mode: ModeId; onMode: (m: ModeId) => void }) {
  const atual = pilarDe(mode)?.id ?? null;
  const [aberto, setAberto] = useState<string | null>(atual);
  useEffect(() => {
    if (atual) setAberto(atual);
  }, [atual]);

  const central = MODE_MAP.jarvis;
  return (
    <nav className="rail trilho" aria-label="Pilares">
      <button className={`central ${mode === "jarvis" ? "on" : ""}`} aria-pressed={mode === "jarvis"} onClick={() => onMode("jarvis")} ref={estilo({ "--c": central.cor })} title={central.funcao}>
        <Icon id="jarvis" size={22} />
        <span>Central</span>
      </button>
      {PILARES.map((p) => {
        const unico = p.modos.length === 1;
        const ativo = p.modos.includes(mode);
        const open = !unico && aberto === p.id;
        return (
          <div key={p.id} className={`pilar ${ativo ? "ativo" : ""} ${open ? "aberto" : ""}`}>
            <button
              className={`pilar-cab ${unico && ativo ? "on" : ""}`}
              aria-expanded={unico ? undefined : open}
              aria-controls={unico ? undefined : `pilar-${p.id}`}
              aria-pressed={unico ? ativo : undefined}
              onClick={() => (unico ? onMode(p.modos[0]) : setAberto(open ? null : p.id))}
              title={p.lema}
            >
              <span className="num" aria-hidden="true">{p.numeral}</span>
              <span className="nome">
                {p.nome}
                <small>{p.lema}</small>
              </span>
            </button>
            {!unico && (
              <ul id={`pilar-${p.id}`} hidden={!open}>
                {p.modos.map((id) => {
                  const x = MODE_MAP[id];
                  return (
                    <li key={id}>
                      <button className={id === mode ? "on" : ""} aria-pressed={id === mode} ref={estilo({ "--c": x.cor })} onClick={() => onMode(id)} title={x.funcao}>
                        <Icon id={id} size={18} />
                        <span>{x.nome}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}
