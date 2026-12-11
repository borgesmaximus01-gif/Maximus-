"use client";

import { useEffect, useState } from "react";
import { MODE_MAP } from "@/lib/modes";
import { GRUPOS_MENU, PILARES_MENU, grupoAtual, type Destino, type Grupo } from "@/lib/menu";
import type { ModeId } from "@/lib/security";
import type { ToolId } from "@/lib/scenes";
import { estilo } from "@/lib/estilo";
import Icon, { TabIcon } from "./icons";

type Props = { mode: ModeId; aba: string; onMode: (m: ModeId) => void; onAba: (a: ToolId) => void };

/**
 * Menu único: Central, os quatro pilares (Mente, Espiritualidade, Saúde, Prosperidade) e os grupos
 * de ferramentas (Rotina, Aprendizado, Império, Oficina). Poucos itens à vista; cada um abre o que tem dentro.
 */
export default function Trilho({ mode, aba, onMode, onAba }: Props) {
  const atual = grupoAtual(mode, aba);
  const [aberto, setAberto] = useState<string | null>(atual);
  useEffect(() => {
    if (atual) setAberto(atual);
  }, [atual]);

  const ativoDestino = (d: Destino) => (d.tipo === "aba" ? aba === d.id : aba === "chat" || aba === "perfil" ? mode === d.id : false);
  const ir = (d: Destino) => (d.tipo === "modo" ? onMode(d.id) : onAba(d.id));

  const grupo = (g: Grupo) => {
    const unico = g.itens.length === 1;
    const ativo = g.itens.some(ativoDestino);
    const open = !unico && aberto === g.id;
    return (
      <div key={g.id} className={`pilar ${ativo ? "ativo" : ""} ${open ? "aberto" : ""} ${g.numeral ? "" : "ferramenta"}`}>
        <button
          className={`pilar-cab ${unico && ativo ? "on" : ""}`}
          aria-expanded={unico ? undefined : open}
          aria-controls={unico ? undefined : `grupo-${g.id}`}
          aria-pressed={unico ? ativo : undefined}
          onClick={() => (unico ? ir(g.itens[0]) : setAberto(open ? null : g.id))}
          title={g.lema}
        >
          <span className="num" aria-hidden="true">{g.numeral ?? <IconeGrupo id={g.id} />}</span>
          <span className="nome">
            {g.nome}
            <small>{g.lema}</small>
          </span>
        </button>
        {!unico && (
          <ul id={`grupo-${g.id}`} hidden={!open}>
            {g.itens.map((d) => {
              const on = ativoDestino(d);
              const cor = d.tipo === "modo" ? MODE_MAP[d.id].cor : "#d9b064";
              return (
                <li key={`${d.tipo}-${d.id}`}>
                  <button className={on ? "on" : ""} aria-pressed={on} ref={estilo({ "--c": cor })} onClick={() => ir(d)} title={d.tipo === "modo" ? MODE_MAP[d.id].funcao : d.nome}>
                    {d.tipo === "modo" ? <Icon id={d.id} size={18} /> : <TabIcon id={d.id} size={18} />}
                    <span>{d.nome}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  const central = MODE_MAP.jarvis;
  const centralOn = mode === "jarvis" && (aba === "chat" || aba === "perfil");
  return (
    <nav className="rail trilho" aria-label="Menu">
      <button className={`central ${centralOn ? "on" : ""}`} aria-pressed={centralOn} onClick={() => onMode("jarvis")} ref={estilo({ "--c": central.cor })} title={central.funcao}>
        <Icon id="jarvis" size={22} />
        <span>Central</span>
      </button>
      <div className="secao" role="group" aria-label="Pilares">
        {PILARES_MENU.map(grupo)}
      </div>
      <div className="secao baixo" role="group" aria-label="Ferramentas">
        {GRUPOS_MENU.map(grupo)}
      </div>
    </nav>
  );
}

function IconeGrupo({ id }: { id: string }) {
  const p = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (id) {
    case "rotina":
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </svg>
      );
    case "aprendizado":
      return (
        <svg {...p}>
          <path d="M3 8.5 12 4l9 4.5-9 4.5z" />
          <path d="M7 10.5v4.5c1.5 1.4 3.2 2 5 2s3.5-.6 5-2v-4.5" />
        </svg>
      );
    case "imperio":
      return (
        <svg {...p}>
          <path d="M9 21V6l3-3 3 3v15" />
          <path d="M5 21v-8h4M15 13h4v8M3 21h18" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <path d="M14.5 5.5a4 4 0 0 0-5 5L4 16v4h4l5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z" />
        </svg>
      );
  }
}
