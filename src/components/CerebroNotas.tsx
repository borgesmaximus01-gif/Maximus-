"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { analisar, apagar, backlinks, buscarHibrido, carregar, criar, editar, grafo, layout, naoResolvidos, salvar, type Nota } from "@/lib/notasCerebro";
import { listarDocs, type Doc } from "@/lib/docs";

/** Cérebro conectado: notas com [[links]], #tags e propriedades, backlinks, grafo clicável e busca híbrida com os documentos da Biblioteca. */
export default function CerebroNotas() {
  const [notas, setNotas] = useState<Nota[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [titulo, setTitulo] = useState("");
  const [q, setQ] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    setNotas(carregar(localStorage));
    void listarDocs().then(setDocs).catch(() => setDocs([]));
  }, []);
  const gravar = useCallback((ns: Nota[]) => { setNotas(ns); try { salvar(localStorage, ns); } catch { setErro("Não consegui gravar: o armazenamento do navegador está cheio ou bloqueado."); } }, []);

  const atual = notas.find((n) => n.id === sel) ?? null;
  const g = useMemo(() => grafo(notas, docs), [notas, docs]);
  const pos = useMemo(() => layout(g), [g]);
  const resultados = useMemo(() => (q.trim().length >= 2 ? buscarHibrido(notas, docs, q) : []), [notas, docs, q]);
  const faltam = useMemo(() => naoResolvidos(notas), [notas]);
  const voltas = atual ? backlinks(notas, atual.id) : [];
  const a = atual ? analisar(atual) : null;

  return (
    <section className="classicos" aria-label="Cérebro conectado">
      <p className="lead">Notas ligadas por [[links]], #tags e propriedades, como no Obsidian. Os documentos da Biblioteca entram no grafo quando uma nota cita o nome deles. Tudo fica só neste navegador.</p>
      <form
        className="add"
        onSubmit={(e) => {
          e.preventDefault();
          const r = criar(notas, titulo, "");
          if (r.erro) return setErro(r.erro);
          setErro("");
          gravar(r.notas);
          setSel(r.nota!.id);
          setTitulo("");
        }}
      >
        <input aria-label="Título da nova nota" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} placeholder="Título da nova nota" />
        <button type="submit">Criar nota</button>
      </form>
      {erro && <p className="note erro" role="alert">{erro}</p>}
      <input type="search" className="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} placeholder="Buscar nas notas e documentos" aria-label="Buscar no cérebro" />
      {resultados.length > 0 && (
        <ul className="lista" aria-label="Resultados da busca">
          {resultados.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => r.origem === "nota" && setSel(r.id)} disabled={r.origem === "doc"}>
                <strong>{r.titulo}</strong> <small>({r.origem === "doc" ? "documento" : "nota"}; {r.motivos.join(", ")})</small>
              </button>
              <p>{r.trecho}</p>
            </li>
          ))}
        </ul>
      )}
      {q.trim().length >= 2 && resultados.length === 0 && <p className="note" role="status">Nada encontrado para essa busca.</p>}

      {notas.length === 0 ? (
        <p className="note">Nenhuma nota ainda. Crie a primeira e use [[Nome de outra nota]] para ligá-las.</p>
      ) : (
        <>
          <svg className="grafo-cerebro" viewBox="0 0 640 420" role="img" aria-label={`Grafo com ${g.nos.length} itens e ${g.arestas.length} ligações`}>
            {g.arestas.map((e, i) => {
              const p = pos.get(e.de), r = pos.get(e.para);
              return p && r ? <line key={i} x1={p[0]} y1={p[1]} x2={r[0]} y2={r[1]} className={`aresta ${e.tipo}`} /> : null;
            })}
            {g.nos.map((n) => {
              const p = pos.get(n.id)!;
              const id = n.tipo === "nota" ? n.id : null;
              return (
                <g key={n.id} transform={`translate(${p[0]} ${p[1]})`} className={`no ${n.tipo}${sel === n.id ? " sel" : ""}`} onClick={() => id && setSel(id)}>
                  <circle r={6 + Math.min(8, n.grau * 1.5)} />
                  <text y={-12} textAnchor="middle">{n.rotulo.slice(0, 22)}</text>
                </g>
              );
            })}
          </svg>
          <ul className="lista" aria-label="Notas">
            {notas.map((n) => (
              <li key={n.id}>
                <button type="button" aria-pressed={sel === n.id} onClick={() => setSel(n.id)}>{n.titulo}</button>
              </li>
            ))}
          </ul>
        </>
      )}

      {atual && a && (
        <article className="card" aria-label={`Nota ${atual.titulo}`}>
          <h3>{atual.titulo}</h3>
          <textarea aria-label="Texto da nota" rows={8} maxLength={40000} value={atual.corpo} onChange={(e) => gravar(editar(notas, atual.id, e.target.value))} placeholder={"---\nstatus: ideia\ntags: [estudo]\n---\nEscreva e ligue com [[outra nota]] ou #tag"} />
          <p className="count">{a.links.length} link(s), {a.tags.length} tag(s){Object.keys(a.props).length ? `, propriedades: ${Object.entries(a.props).map(([k, v]) => `${k}=${v}`).join("; ")}` : ""}</p>
          <p><strong>Backlinks:</strong> {voltas.length ? voltas.map((n) => (<button key={n.id} type="button" className="link" onClick={() => setSel(n.id)}>{n.titulo}</button>)) : "nenhum ainda"}</p>
          <button type="button" onClick={() => { gravar(apagar(notas, atual.id)); setSel(null); }}>Excluir nota</button>
        </article>
      )}
      {faltam.length > 0 && <p className="note">Links sem nota: {faltam.slice(0, 12).join(", ")}.</p>}
    </section>
  );
}
