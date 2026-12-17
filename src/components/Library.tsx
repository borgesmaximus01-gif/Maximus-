"use client";

import { useMemo, useState } from "react";
import Classicos from "./Classicos";
import CerebroNotas from "./CerebroNotas";
import Docs from "./Docs";
import { LIBRARY, TIPOS, searchLibrary, type Item, type Tipo } from "@/lib/library";
import { MODES, MODE_MAP } from "@/lib/modes";
import type { ModeId } from "@/lib/security";

export type LibFilter = { q: string; tipo: Tipo | "todos"; modo: ModeId | "todos"; soFavoritos: boolean };
export const LIB_DEFAULT: LibFilter = { q: "", tipo: "todos", modo: "todos", soFavoritos: false };

type Props = {
  filter: LibFilter;
  onFilter: (f: LibFilter) => void;
  favoritos: string[];
  onFav: (id: string) => void;
  onAsk: (mode: ModeId, text: string) => void;
  /** item para abrir já expandido (vindo da Pesquisa) */
  openId?: string;
  /** busca pedida pela linha de comando: abre os clássicos e procura no Internet Archive */
  auto?: { q: string; n: number };
};

export default function Library(props: Props) {
  const [vista, setVista] = useState<"fundamentos" | "classicos" | "docs" | "cerebro">(props.auto?.q ? "classicos" : "fundamentos");
  return (
    <div className="library-wrap">
      <div className="seg-btns" role="group" aria-label="Acervo">
        <button className={vista === "fundamentos" ? "on" : ""} aria-pressed={vista === "fundamentos"} onClick={() => setVista("fundamentos")}>
          Fundamentos
        </button>
        <button className={vista === "classicos" ? "on" : ""} aria-pressed={vista === "classicos"} onClick={() => setVista("classicos")}>
          Clássicos e Internet Archive
        </button>
        <button className={vista === "docs" ? "on" : ""} aria-pressed={vista === "docs"} onClick={() => setVista("docs")}>
          Meus documentos
        </button>
        <button className={vista === "cerebro" ? "on" : ""} aria-pressed={vista === "cerebro"} onClick={() => setVista("cerebro")}>
          Cérebro
        </button>
      </div>
      {vista === "fundamentos" ? <Fundamentos {...props} /> : <div className="panel library" role="tabpanel">{vista === "docs" ? <Docs onAsk={props.onAsk} /> : vista === "cerebro" ? <CerebroNotas /> : <Classicos onAsk={props.onAsk} auto={props.auto} />}</div>}
    </div>
  );
}

function Fundamentos({ filter, onFilter, favoritos, onFav, onAsk, openId }: Props) {
  const items = useMemo(() => searchLibrary({ ...filter, favoritos }), [filter, favoritos]);
  const set = (patch: Partial<LibFilter>) => onFilter({ ...filter, ...patch });
  return (
    <div className="panel library" role="tabpanel">
      <p className="lead">
        {LIBRARY.length} fontes reais que sustentam os conselhos do MAXIMUS. Os resumos são pontos de partida: confira a fonte original antes de decidir algo importante.
      </p>
      <input type="search" className="search" value={filter.q} onChange={(e) => set({ q: e.target.value })} placeholder="Buscar por título, autor ou assunto" aria-label="Buscar na biblioteca" maxLength={80} />
      <div className="chips" role="group" aria-label="Tipo de fonte">
        <button aria-pressed={filter.tipo === "todos"} className={filter.tipo === "todos" ? "on" : ""} onClick={() => set({ tipo: "todos" })}>Todos</button>
        {TIPOS.map((t) => (
          <button key={t.id} aria-pressed={filter.tipo === t.id} className={filter.tipo === t.id ? "on" : ""} onClick={() => set({ tipo: t.id })}>
            {t.nome}
          </button>
        ))}
      </div>
      <div className="filters">
        <label className="field">
          <span>Modo</span>
          <select value={filter.modo} onChange={(e) => set({ modo: e.target.value as ModeId | "todos" })}>
            <option value="todos">Todos os modos</option>
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>{m.nome}</option>
            ))}
          </select>
        </label>
        <label className="check-inline">
          <input type="checkbox" checked={filter.soFavoritos} onChange={(e) => set({ soFavoritos: e.target.checked })} />
          Só favoritos ({favoritos.length})
        </label>
      </div>

      <p className="count" role="status" aria-live="polite">{items.length} {items.length === 1 ? "resultado" : "resultados"}</p>
      {items.length === 0 ? (
        <p className="empty">Nada encontrado. Tente outra palavra ou limpe os filtros.</p>
      ) : (
        <ul className="books">
          {items.map((i) => (
            <Card key={i.id} item={i} fav={favoritos.includes(i.id)} onFav={() => onFav(i.id)} onAsk={onAsk} open={openId === i.id} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Card({ item: i, fav, onFav, onAsk, open }: { item: Item; fav: boolean; onFav: () => void; onAsk: Props["onAsk"]; open: boolean }) {
  return (
    <li className="book">
      <details open={open || undefined}>
        <summary>
          <span className={`tipo ${i.tipo === "método" ? "metodo" : i.tipo === "clássico" ? "classico" : i.tipo}`}>{i.tipo}</span>
          <strong>{i.titulo}</strong>
          <small>{i.autor} · {i.ano}</small>
        </summary>
        <p>{i.resumo}</p>
        <ul className="ideas">
          {i.ideias.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="apply"><b>Como aplicar:</b> {i.aplicar}</p>
        <p className="tags">{i.modos.map((m) => MODE_MAP[m].nome).join(" · ")}</p>
        <div className="row">
          <button className="ask" onClick={() => onAsk(i.modos[0], `Me explique "${i.titulo}" (${i.autor}, ${i.ano}) e como aplicar isso na minha vida. Seja honesto sobre os limites da evidência.`)}>
            Perguntar ao MAXIMUS
          </button>
          <button className={`star ${fav ? "on" : ""}`} aria-pressed={fav} onClick={onFav} aria-label={fav ? `Remover dos favoritos: ${i.titulo}` : `Favoritar: ${i.titulo}`}>
            {fav ? "★ Favorito" : "☆ Favoritar"}
          </button>
        </div>
      </details>
    </li>
  );
}
