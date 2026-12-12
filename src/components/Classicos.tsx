"use client";

import { useEffect, useRef, useState } from "react";
import { CATALOGO, GENEROS, anoTexto, buscaDoLivro, buscarCatalogo, type GeneroId, type Livro } from "@/lib/catalogo";
import type { Item } from "@/lib/books";
import type { ModeId } from "@/lib/security";

type Resultado = { chave: string; estado: "carregando" | "ok" | "erro"; itens: Item[]; total: number; msg?: string; pagina: number; params: { q: string; autor?: string; lang: "todas" | "pt" } };

/** Acervo de clássicos (só metadados) + busca ao vivo no Internet Archive. Os textos abrem no site do Archive. */
export default function Classicos({ onAsk, auto }: { onAsk: (mode: ModeId, text: string) => void; auto?: { q: string; n: number } }) {
  const [q, setQ] = useState("");
  const [genero, setGenero] = useState<GeneroId | "todos">("todos");
  const [livre, setLivre] = useState("");
  const [lang, setLang] = useState<"todas" | "pt">("todas");
  const [res, setRes] = useState<Resultado | null>(null);
  const seq = useRef(0);
  const lista = buscarCatalogo(q, genero);
  const ultimo = useRef(0);

  async function buscar(chave: string, params: Resultado["params"], pagina = 1) {
    const meu = ++seq.current;
    setRes({ chave, estado: "carregando", itens: [], total: 0, pagina, params });
    const sp = new URLSearchParams({ q: params.q, lang: params.lang, page: String(pagina) });
    if (params.autor) sp.set("autor", params.autor);
    try {
      const r = await fetch(`/api/books?${sp}`, { credentials: "same-origin" });
      const data = (await r.json()) as { itens?: Item[]; total?: number; error?: string };
      if (meu !== seq.current) return;
      if (!r.ok || !data.itens) throw new Error(data.error ?? "Falha na busca.");
      setRes({ chave, estado: "ok", itens: data.itens, total: data.total ?? 0, pagina, params });
    } catch (e) {
      if (meu !== seq.current) return;
      setRes({ chave, estado: "erro", itens: [], total: 0, pagina, params, msg: e instanceof Error ? e.message : "Falha na busca." });
    }
  }

  useEffect(() => {
    if (!auto?.q || auto.n === ultimo.current) return;
    ultimo.current = auto.n;
    setLivre(auto.q);
    void buscar("livre", { q: auto.q, lang: "todas" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto?.n]);

  const painel = (chave: string) =>
    res && res.chave === chave ? (
      <div className="ia" role="region" aria-label="Resultados do Internet Archive" aria-live="polite">
        {res.estado === "carregando" && <p className="note">Procurando no Internet Archive…</p>}
        {res.estado === "erro" && <p className="note erro">{res.msg} Tente de novo em instantes.</p>}
        {res.estado === "ok" && res.itens.length === 0 && <p className="note">Nada de acesso livre com esses termos. Tente só o sobrenome do autor ou outra grafia do título.</p>}
        {res.estado === "ok" && res.itens.length > 0 && (
          <>
            <p className="note">
              {res.total.toLocaleString("pt-BR")} encontrados, mais baixados primeiro. Abre no site do Internet Archive. Confira se a edição é a que você quer.
            </p>
            <ul className="ia-list">
              {res.itens.map((i) => (
                <li key={i.id}>
                  <a href={i.url} target="_blank" rel="noopener noreferrer">
                    <strong>{i.titulo}</strong>
                    <small>
                      {i.autor}
                      {i.ano ? ` · ${i.ano}` : ""}
                      {i.idioma ? ` · ${i.idioma}` : ""}
                    </small>
                  </a>
                </li>
              ))}
            </ul>
            {res.total > res.pagina * 12 && (
              <button className="ghost" onClick={() => void buscar(chave, res.params, res.pagina + 1)}>
                Mais resultados
              </button>
            )}
          </>
        )}
      </div>
    ) : null;

  return (
    <div className="classicos">
      <p className="lead">
        {CATALOGO.length} livros famosos de {GENEROS.length} áreas. Aqui ficam só título, autor e ano. Para ler, o MAXIMUS procura a obra no Internet Archive, que guarda milhões de livros de acesso livre.
      </p>

      <form
        className="add ia-search"
        onSubmit={(e) => {
          e.preventDefault();
          if (livre.trim().length >= 2) void buscar("livre", { q: livre, lang });
        }}
      >
        <input type="search" value={livre} onChange={(e) => setLivre(e.target.value)} maxLength={80} placeholder="Buscar qualquer livro ou autor no Internet Archive" aria-label="Buscar no Internet Archive" />
        <select value={lang} onChange={(e) => setLang(e.target.value as "todas" | "pt")} aria-label="Idioma">
          <option value="todas">Todos os idiomas</option>
          <option value="pt">Português</option>
        </select>
        <button type="submit" disabled={livre.trim().length < 2}>
          Procurar
        </button>
      </form>
      {painel("livre")}

      <h3 className="sec">Clássicos</h3>
      <input type="search" className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar o acervo por título ou autor" aria-label="Filtrar clássicos" maxLength={60} />
      <div className="chips" role="group" aria-label="Área">
        <button aria-pressed={genero === "todos"} className={genero === "todos" ? "on" : ""} onClick={() => setGenero("todos")}>
          Todos
        </button>
        {GENEROS.map((g) => (
          <button key={g.id} aria-pressed={genero === g.id} className={genero === g.id ? "on" : ""} onClick={() => setGenero(g.id)}>
            {g.nome}
          </button>
        ))}
      </div>
      <p className="count" role="status">
        {lista.length} {lista.length === 1 ? "livro" : "livros"}
      </p>
      <ul className="ledger">
        {lista.map((l) => (
          <li key={l.id}>
            <div className="ledger-head">
              <strong>{l.titulo}</strong>
              <small>
                {l.autor} · {anoTexto(l.ano)}
              </small>
            </div>
            <div className="ledger-act">
              <button className="ghost" onClick={() => void buscar(l.id, { ...buscaDoLivro(l), lang: "todas" })} aria-label={`Procurar ${l.titulo} no Internet Archive`}>
                Procurar para ler
              </button>
              <button className="ghost" onClick={() => onAsk(modoDe(l), `Me apresente "${l.titulo}" (${l.autor}, ${anoTexto(l.ano)}): a ideia central, o que vale tirar da leitura hoje e por onde começar. Seja honesto sobre o que é consenso e o que é interpretação.`)}>
                Perguntar
              </button>
            </div>
            {painel(l.id)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function modoDe(l: Livro): ModeId {
  switch (l.genero) {
    case "neg": return "financas";
    case "des": return "habitos";
    case "psi": return "mente";
    case "sau": return "treino";
    case "cie": case "tec": return "estudos";
    case "pol": return "carreira";
    default: return "jarvis";
  }
}
