"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { filtrar, type Entrada } from "@/lib/paleta";

type Props = { aberta: boolean; onFechar: () => void; estaticas: Entrada[]; recentes: Entrada[]; dinamicas: (consulta: string) => Entrada[] };

/**
 * Paleta de comandos e pesquisa universal (Ctrl/⌘+K). Feita à mão, sem biblioteca: a CSP do MAXIMUS proíbe
 * atributos style="" (style-src-attr 'none') e o cmdk os usa no rótulo oculto, o que o deixaria visível.
 * Usa <dialog> nativo: foco preso, Esc e fundo inerte sem JavaScript extra.
 */
export default function Paleta({ aberta, onFechar, estaticas, recentes, dinamicas }: Props) {
  const dlg = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const uid = useId();

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (aberta && !d.open) {
      setQ("");
      setSel(0);
      d.showModal();
      campo.current?.focus();
    }
    if (!aberta && d.open) d.close();
  }, [aberta]);

  const lista = useMemo(() => {
    const base = q.trim() ? filtrar(estaticas, q) : [...recentes.map((r) => ({ ...r, grupo: "Recentes" })), ...estaticas.filter((e) => !recentes.some((r) => r.id === e.id))];
    return [...base, ...dinamicas(q)];
  }, [q, estaticas, recentes, dinamicas]);

  const escolher = (e: Entrada | undefined) => {
    if (!e) return;
    onFechar();
    e.executar();
  };

  const teclas = (ev: React.KeyboardEvent) => {
    if (ev.key === "ArrowDown") (ev.preventDefault(), setSel((s) => (s + 1) % Math.max(1, lista.length)));
    else if (ev.key === "ArrowUp") (ev.preventDefault(), setSel((s) => (s - 1 + lista.length) % Math.max(1, lista.length)));
    else if (ev.key === "Home") (ev.preventDefault(), setSel(0));
    else if (ev.key === "End") (ev.preventDefault(), setSel(Math.max(0, lista.length - 1)));
    else if (ev.key === "Enter") (ev.preventDefault(), escolher(lista[sel]));
  };

  useEffect(() => {
    document.getElementById(`${uid}-${sel}`)?.scrollIntoView({ block: "nearest" });
  }, [sel, uid]);

  let ultimoGrupo = "";
  return (
    <dialog
      ref={dlg}
      className="mx-pal"
      aria-label="Paleta de comandos"
      onClose={onFechar}
      onClick={(e) => {
        if (e.target === dlg.current) onFechar();
      }}
    >
      <div className="mx-pal-caixa">
        <div className="mx-pal-topo">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          <input
            ref={campo}
            value={q}
            onChange={(e) => (setQ(e.target.value), setSel(0))}
            onKeyDown={teclas}
            role="combobox"
            aria-expanded="true"
            aria-controls={`${uid}-lista`}
            aria-activedescendant={lista[sel] ? `${uid}-${sel}` : undefined}
            aria-autocomplete="list"
            aria-label="Buscar módulos, comandos e conversas"
            placeholder="Ir para um módulo, achar uma conversa ou perguntar ao Max"
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
          />
          <button type="button" className="mx-pal-x" onClick={onFechar} aria-label="Esc, fechar paleta">Esc</button>
        </div>
        <ul id={`${uid}-lista`} role="listbox" aria-label="Resultados" className="mx-pal-lista">
          {lista.length === 0 && <li role="presentation" className="mx-pal-vazio">Nada encontrado. Escreva uma frase e eu levo a pergunta ao Max.</li>}
          {lista.map((e, i) => {
            const cab = e.grupo !== ultimoGrupo;
            ultimoGrupo = e.grupo;
            return (
              <li key={`${e.grupo}-${e.id}`} role="presentation">
                {cab && <span className="mx-pal-grupo" aria-hidden="true">{e.grupo}</span>}
                <div id={`${uid}-${i}`} role="option" aria-selected={i === sel} className={`mx-pal-op ${i === sel ? "sel" : ""}`} onMouseMove={() => setSel(i)} onClick={() => escolher(e)}>
                  <span className="mx-pal-nome">{e.nome}</span>
                  {e.dica && <small>{e.dica}</small>}
                  {e.atalho && <kbd aria-hidden="true">{e.atalho}</kbd>}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mx-pal-rodape" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> navegar</span>
          <span><kbd>↵</kbd> abrir</span>
          <span><kbd>Esc</kbd> fechar</span>
        </p>
      </div>
    </dialog>
  );
}
